import { describe, expect, it } from 'vitest'
import {
  KNOWLEDGE_SOFT_BUDGET_MIN_MS,
  KNOWLEDGE_SOFT_BUDGET_RATIO,
  KnowledgeAwareResearch,
  knowledgeSoftBudgetMs,
} from '../src/knowledge/research.ts'
import type { KnowledgePort, KnowledgeSearchOutcome } from '../src/knowledge/types.ts'
import type { ResearchHit } from '../src/brain/index.ts'
import { KNOWLEDGE_MAX_FACTS } from '../src/brain/research.ts'
import { stubResearch } from './fixtures/brain.ts'
import { stubKnowledgePort } from './fixtures/knowledge.ts'

const signal = (): AbortSignal => new AbortController().signal

function webHit(overrides: Partial<ResearchHit> = {}): ResearchHit {
  return {
    facts: ['这是检索到的事实。'],
    sources: [{ title: '资料', url: 'https://example.com/doc' }],
    ...overrides,
  }
}

describe('KnowledgeAwareResearch merge', () => {
  it('keeps both the web answer and the local knowledge answer', async () => {
    const web = stubResearch(webHit())
    const knowledge = stubKnowledgePort({
      outcome: {
        facts: ['报销要提前三天提交。'],
        documents: ['报销手册'],
        degraded: false,
        servers: [{ id: 'kb-main', ok: true, latencyMs: 1 }],
      },
    })
    const research = new KnowledgeAwareResearch({ web, knowledge })
    const hit = await research.search('报销流程', { limit: 5, timeoutMs: 30_000 }, signal())

    expect(hit.facts).toEqual(['这是检索到的事实。'])
    expect(hit.sources).toEqual([{ title: '资料', url: 'https://example.com/doc' }])
    expect(hit.knowledge).toEqual({ facts: ['报销要提前三天提交。'], documents: ['报销手册'] })
    expect(web.calls).toEqual([{ query: '报销流程', options: { limit: 5, timeoutMs: 30_000 } }])
    expect(knowledge.calls).toEqual([{ query: '报销流程', limit: KNOWLEDGE_MAX_FACTS }])
  })

  it('keeps knowledge when web retrieval fails', async () => {
    const web = stubResearch(async () => {
      throw new Error('provider down')
    })
    const knowledge = stubKnowledgePort({
      outcome: { facts: ['本地事实'], documents: [], degraded: false, servers: [] },
    })
    const hit = await new KnowledgeAwareResearch({ web, knowledge }).search(
      '问题',
      { limit: 5, timeoutMs: 30_000 },
      signal(),
    )
    expect(hit.facts).toEqual([])
    expect(hit.sources).toEqual([])
    expect(hit.knowledge).toEqual({ facts: ['本地事实'], documents: [] })
  })

  it('keeps the web answer when the knowledge port fails', async () => {
    const knowledge = stubKnowledgePort({ error: new Error('kb down') })
    const hit = await new KnowledgeAwareResearch({ web: stubResearch(webHit()), knowledge }).search(
      '问题',
      { limit: 5, timeoutMs: 30_000 },
      signal(),
    )
    expect(hit.facts).toEqual(['这是检索到的事实。'])
    expect(hit.sources).toHaveLength(1)
    expect('knowledge' in hit).toBe(false)
  })

  it('stays byte-equivalent to plain web research when no knowledge is configured', async () => {
    for (const reason of ['disabled', 'unconfigured'] as const) {
      const knowledge = stubKnowledgePort({
        outcome: { facts: [], documents: [], degraded: true, reason, servers: [] },
      })
      const hit = await new KnowledgeAwareResearch({ web: stubResearch(webHit()), knowledge }).search(
        '问题',
        { limit: 5, timeoutMs: 30_000 },
        signal(),
      )
      expect(hit).toEqual(webHit())
      expect(Object.keys(hit).sort()).toEqual(['facts', 'sources'])
    }
  })

  it('keeps a degraded knowledge answer so the prompt can say it is incomplete', async () => {
    for (const reason of ['timeout', 'error', 'partial', 'empty', 'aborted'] as const) {
      const knowledge = stubKnowledgePort({
        outcome: { facts: [], documents: [], degraded: true, reason, servers: [] },
      })
      const hit = await new KnowledgeAwareResearch({ web: undefined, knowledge }).search(
        '问题',
        { limit: 5, timeoutMs: 30_000 },
        signal(),
      )
      expect(hit.facts).toEqual([])
      expect(hit.knowledge).toEqual({ facts: [], documents: [], degraded: true, reason })
    }
  })

  it('works without a web port and never throws when both sources fail', async () => {
    const knowledge = stubKnowledgePort({ error: new Error('kb down') })
    const hit = await new KnowledgeAwareResearch({ knowledge }).search(
      '问题',
      { limit: 5, timeoutMs: 30_000 },
      signal(),
    )
    expect(hit).toEqual({ facts: [], sources: [] })

    const local = stubKnowledgePort({
      outcome: { facts: ['只有本地'], documents: [], degraded: false, servers: [] },
    })
    const onlyLocal = await new KnowledgeAwareResearch({ knowledge: local }).search(
      '问题',
      { limit: 5, timeoutMs: 30_000 },
      signal(),
    )
    expect(onlyLocal.knowledge).toEqual({ facts: ['只有本地'], documents: [] })
  })

  it('delegates the cache key to the knowledge port', () => {
    const knowledge = stubKnowledgePort({ cache: () => 'kb:server-a' })
    const research = new KnowledgeAwareResearch({ knowledge })
    expect(research.cacheKey()).toBe('kb:server-a')
    expect(knowledge.cacheKeyCalls).toBe(1)

    const withoutKey = stubKnowledgePort()
    withoutKey.cacheKey = undefined
    expect(new KnowledgeAwareResearch({ knowledge: withoutKey }).cacheKey()).toBe('')
  })
})

describe('KnowledgeAwareResearch soft budget', () => {
  /** A knowledge port that ignores its signal and never settles. */
  function hangingKnowledge(): KnowledgePort {
    return { search: () => new Promise<KnowledgeSearchOutcome>(() => {}) }
  }

  it('computes 80% of the retrieval budget with a 100 ms floor', () => {
    expect(KNOWLEDGE_SOFT_BUDGET_RATIO).toBe(0.8)
    expect(knowledgeSoftBudgetMs(30_000)).toBe(24_000)
    expect(knowledgeSoftBudgetMs(500)).toBe(400)
    expect(knowledgeSoftBudgetMs(50)).toBe(KNOWLEDGE_SOFT_BUDGET_MIN_MS)
    expect(knowledgeSoftBudgetMs(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY)
    expect(knowledgeSoftBudgetMs(Number.NaN)).toBe(KNOWLEDGE_SOFT_BUDGET_MIN_MS)
  })

  it('keeps completed web facts when the knowledge base exceeds the soft budget', async () => {
    const web = stubResearch({ facts: ['网页事实'], sources: [{ title: '资料', url: 'https://example.com/doc' }] })
    const research = new KnowledgeAwareResearch({ web, knowledge: hangingKnowledge() })
    const startedAt = Date.now()
    const hit = await research.search('问题', { limit: 5, timeoutMs: 200 }, signal())

    expect(hit.facts).toEqual(['网页事实'])
    expect(hit.sources).toHaveLength(1)
    expect(hit.knowledge).toEqual({ facts: [], documents: [], degraded: true, reason: 'timeout' })
    // The soft budget is 160 ms; the global 200 ms budget must not be the one
    // that decides this call.
    expect(Date.now() - startedAt).toBeLessThan(1_000)
  })

  it('observes a late knowledge rejection instead of leaving it unhandled', async () => {
    const knowledge: KnowledgePort = {
      search: () =>
        new Promise<KnowledgeSearchOutcome>((_resolve, reject) => {
          setTimeout(() => reject(new Error('late failure')), 300)
        }),
    }
    const web = stubResearch({ facts: ['网页事实'], sources: [] })
    const hit = await new KnowledgeAwareResearch({ web, knowledge }).search(
      '问题',
      { limit: 5, timeoutMs: 200 },
      signal(),
    )
    expect(hit.knowledge).toEqual({ facts: [], documents: [], degraded: true, reason: 'timeout' })
    // Vitest fails on an unhandled rejection; give the late one time to surface.
    await new Promise((resolve) => setTimeout(resolve, 350))
  })

  it('keeps a fast knowledge answer unchanged', async () => {
    const knowledge = stubKnowledgePort({
      outcome: { facts: ['本地事实'], documents: ['本地手册'], degraded: false, servers: [] },
    })
    const hit = await new KnowledgeAwareResearch({ web: stubResearch(webHit()), knowledge }).search(
      '问题',
      { limit: 5, timeoutMs: 30_000 },
      signal(),
    )
    expect(hit.knowledge).toEqual({ facts: ['本地事实'], documents: ['本地手册'] })
    expect(hit.facts).toEqual(['这是检索到的事实。'])
  })
})
