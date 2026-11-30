import { afterEach, describe, expect, it } from 'vitest'
import { KnowledgeService, MAX_LAST_ERROR_CHARS } from '../src/knowledge/service.ts'
import { McpKnowledgeReader } from '../src/knowledge/reader.ts'
import { KnowledgeAwareResearch } from '../src/knowledge/research.ts'
import { UnknownKnowledgeServerError } from '../src/knowledge/types.ts'
import type { KnowledgeSettings } from '../src/shared/settings.ts'
import { ResearchCache, research as runResearch } from '../src/brain/research.ts'
import { fakeMcpServer, type FakeMcpServer } from './fixtures/mcp-server.ts'
import { knowledgeServer, knowledgeSettings } from './fixtures/knowledge.ts'
import { makeSettings } from './fixtures/brain.ts'

const servers: FakeMcpServer[] = []
const FIXED_NOW = new Date('2026-11-30T00:00:00.000Z')

async function start(overrides: Parameters<typeof fakeMcpServer>[0] = {}): Promise<FakeMcpServer> {
  const server = await fakeMcpServer(overrides)
  servers.push(server)
  return server
}

afterEach(async () => {
  while (servers.length > 0) await servers.pop()?.close()
})

function serviceFor(settings: () => KnowledgeSettings): KnowledgeService {
  return new KnowledgeService({ settings, now: () => FIXED_NOW })
}

describe('KnowledgeService status view', () => {
  it('maps disabled, unconfigured and unknown servers without any probe', async () => {
    const server = await start()
    const settings = () =>
      knowledgeSettings({
        servers: [
          knowledgeServer({ id: 'kb-main', url: server.url, apiKey: 'super-secret-key' }),
          knowledgeServer({ id: 'kb-off', url: server.url, enabled: false }),
          { id: 'kb-empty' },
        ],
      })
    const service = serviceFor(settings)
    const view = service.view()

    expect(view.enabled).toBe(true)
    expect(view.checkedAt).toBeNull()
    expect(view.servers.map((item) => [item.id, item.state])).toEqual([
      ['kb-main', 'unknown'],
      ['kb-off', 'disabled'],
      ['kb-empty', 'unconfigured'],
    ])
    expect(JSON.stringify(view)).not.toContain('super-secret-key')
    expect(server.requests).toHaveLength(0)
  })

  it('reports a successful probe as ready with tools and a checkedAt instant', async () => {
    const server = await start()
    const service = serviceFor(() => knowledgeSettings({ servers: [knowledgeServer({ url: server.url })] }))
    await service.refresh()

    const view = service.view()
    expect(view.checkedAt).toBe(FIXED_NOW.toISOString())
    expect(view.servers[0]).toMatchObject({
      id: 'kb-main',
      state: 'ready',
      tools: ['query_knowledge', 'other_tool'],
      latencyMs: 0,
      checkedAt: FIXED_NOW.toISOString(),
    })
    expect(view.servers[0]?.lastError).toBeUndefined()
  })

  it('records one clipped, single-line error for a failed probe', async () => {
    const server = await start({ listError: { code: -32000, message: `boom ${'x'.repeat(500)}` } })
    const service = serviceFor(() => knowledgeSettings({ servers: [knowledgeServer({ url: server.url })] }))
    await service.refresh()

    const view = service.view()
    expect(view.servers[0]?.state).toBe('error')
    expect(view.servers[0]?.checkedAt).toBe(FIXED_NOW.toISOString())
    const lastError = view.servers[0]?.lastError ?? ''
    expect([...lastError].length).toBeLessThanOrEqual(MAX_LAST_ERROR_CHARS)
    expect(lastError).not.toContain('\n')
  })

  it('forgets a ready state when the configuration signature changes', async () => {
    const server = await start()
    let current = knowledgeSettings({ servers: [knowledgeServer({ id: 'kb-main', url: server.url })] })
    const service = serviceFor(() => current)
    await service.refresh()
    expect(service.view().servers[0]?.state).toBe('ready')

    current = knowledgeSettings({ servers: [knowledgeServer({ id: 'kb-main', url: `${server.url}?v=2` })] })
    const view = service.view()
    expect(view.servers[0]?.state).toBe('unknown')
    expect(view.checkedAt).toBeNull()
  })

  it('shows every server as disabled while the block is off', async () => {
    const server = await start()
    const service = serviceFor(() =>
      knowledgeSettings({ enabled: false, servers: [knowledgeServer({ url: server.url })] }),
    )
    await service.refresh()
    expect(service.view()).toEqual({
      enabled: false,
      checkedAt: null,
      servers: [expect.objectContaining({ id: 'kb-main', state: 'disabled' })],
    })
    expect(server.requests).toHaveLength(0)
  })
})

describe('KnowledgeService probing', () => {
  it('probes an explicit disabled server and updates its cached state', async () => {
    const server = await start()
    const service = serviceFor(() =>
      knowledgeSettings({ servers: [knowledgeServer({ id: 'kb-off', url: server.url, enabled: false })] }),
    )
    const result = await service.test('kb-off')
    expect(result.results).toEqual([
      expect.objectContaining({ id: 'kb-off', ok: true, toolFound: true, tools: ['query_knowledge', 'other_tool'] }),
    ])
    expect(server.requests[0]?.body?.['method']).toBe('tools/list')
  })

  it('returns ok false for an explicitly probed unconfigured server', async () => {
    const service = serviceFor(() => knowledgeSettings({ servers: [{ id: 'kb-empty' }] }))
    const result = await service.test('kb-empty')
    expect(result.results[0]).toMatchObject({ id: 'kb-empty', ok: false, tools: [], toolFound: false })
    expect(result.results[0]?.error).toBe('unconfigured')
  })

  it('probes every enabled configured server when no id is given', async () => {
    const first = await start()
    const second = await start()
    const service = serviceFor(() =>
      knowledgeSettings({
        servers: [
          knowledgeServer({ id: 'kb-a', url: first.url }),
          knowledgeServer({ id: 'kb-b', url: second.url, enabled: false }),
          { id: 'kb-empty' },
        ],
      }),
    )
    const result = await service.test()
    expect(result.results.map((item) => item.id)).toEqual(['kb-a'])
    expect(second.requests).toHaveLength(0)
  })

  it('updates the cached status after an explicit test', async () => {
    const server = await start()
    const service = serviceFor(() =>
      knowledgeSettings({ servers: [knowledgeServer({ id: 'kb-main', url: server.url })] }),
    )
    expect(service.view().servers[0]?.state).toBe('unknown')
    const result = await service.test('kb-main')
    expect(result.results[0]?.ok).toBe(true)
    expect(service.view().servers[0]?.state).toBe('ready')
    expect(service.view().checkedAt).toBe(FIXED_NOW.toISOString())
  })

  it('throws a typed error for an unknown server id', async () => {
    const service = serviceFor(() => knowledgeSettings({ servers: [] }))
    await expect(service.test('missing')).rejects.toBeInstanceOf(UnknownKnowledgeServerError)
  })
})

describe('KnowledgeService panel search', () => {
  it('answers disabled and unconfigured without network access', async () => {
    const server = await start()
    const disabled = serviceFor(() =>
      knowledgeSettings({ enabled: false, servers: [knowledgeServer({ url: server.url })] }),
    )
    expect(await disabled.searchForPanel('报销')).toMatchObject({
      query: '报销',
      degraded: true,
      reason: 'disabled',
      facts: [],
      documents: [],
      servers: [],
    })

    const unconfigured = serviceFor(() => knowledgeSettings({ servers: [] }))
    expect(await unconfigured.searchForPanel('报销')).toMatchObject({ degraded: true, reason: 'unconfigured' })
    expect(server.requests).toHaveLength(0)
  })

  it('maps a merged answer onto the frozen wire shape', async () => {
    const server = await start({
      toolText: JSON.stringify({ facts: ['报销要提前三天提交。'], documents: [{ title: '报销手册' }] }),
    })
    const service = serviceFor(() =>
      knowledgeSettings({ servers: [knowledgeServer({ id: 'kb-main', url: server.url })] }),
    )
    const result = await service.searchForPanel('  报销  ')
    expect(result).toEqual({
      query: '报销',
      degraded: false,
      facts: ['报销要提前三天提交。'],
      documents: ['报销手册'],
      servers: [{ id: 'kb-main', ok: true, latencyMs: 0 }],
    })
  })

  it('serves the reply path through the same merge', async () => {
    const server = await start({
      toolText: JSON.stringify({ facts: ['本地事实'], documents: [{ title: '本地手册' }] }),
    })
    const service = serviceFor(() => knowledgeSettings({ servers: [knowledgeServer({ url: server.url })] }))
    const outcome = await service.search('问题', { limit: 8 }, new AbortController().signal)
    expect(outcome).toMatchObject({ degraded: false, facts: ['本地事实'], documents: ['本地手册'] })
  })
})

describe('KnowledgeService cache identity', () => {
  it('exposes the reader identity and changes it with the live configuration', async () => {
    const server = await start()
    let current = knowledgeSettings({
      servers: [knowledgeServer({ id: 'kb-main', url: server.url })],
    })
    const service = new KnowledgeService({ settings: () => current, now: () => FIXED_NOW })
    const reader = new McpKnowledgeReader({ settings: () => current, now: () => FIXED_NOW })
    const composition = new KnowledgeAwareResearch({ knowledge: service })

    // The production composition must carry a real key, not the empty fallback.
    expect(service.cacheKey()).toBe(reader.cacheKey())
    expect(composition.cacheKey()).toBe(service.cacheKey())
    const base = composition.cacheKey()
    expect(base).not.toBe('')

    current = knowledgeSettings({ servers: [knowledgeServer({ id: 'kb-main', url: `${server.url}?v=2` })] })
    expect(composition.cacheKey()).not.toBe(base)

    current = knowledgeSettings({ servers: [knowledgeServer({ id: 'kb-main', url: server.url, tool: 'other_tool' })] })
    expect(composition.cacheKey()).not.toBe(base)

    current = knowledgeSettings({ servers: [knowledgeServer({ id: 'kb-main', url: server.url, maxFacts: 3 })] })
    expect(composition.cacheKey()).not.toBe(base)

    current = knowledgeSettings({ servers: [knowledgeServer({ id: 'kb-main', url: server.url, enabled: false })] })
    expect(composition.cacheKey()).toBe('kb:off')

    current = knowledgeSettings({
      enabled: false,
      servers: [knowledgeServer({ id: 'kb-main', url: server.url })],
    })
    expect(composition.cacheKey()).toBe('kb:off')

    await service.dispose()
  })

  it('forces a fresh knowledge query after a configuration change instead of serving the old hit', async () => {
    const server = await start({ toolText: JSON.stringify({ facts: ['本地事实'] }) })
    let current = knowledgeSettings({
      servers: [knowledgeServer({ id: 'kb-main', url: server.url, maxFacts: 5 })],
    })
    const service = new KnowledgeService({ settings: () => current, now: () => FIXED_NOW })
    const composition = new KnowledgeAwareResearch({ knowledge: service })
    const cache = new ResearchCache()
    const researchSettings = makeSettings({ research: { cacheMinutes: 30 } }).research
    const signal = () => new AbortController().signal
    try {
      const first = await runResearch('问题', researchSettings, composition, signal(), { cache, now: () => 0 })
      expect(first).toMatchObject({ cached: false, degraded: false })
      expect(first.knowledge?.facts).toEqual(['本地事实'])
      expect(server.requests).toHaveLength(1)

      const second = await runResearch('问题', researchSettings, composition, signal(), { cache, now: () => 0 })
      expect(second).toMatchObject({ cached: true, degraded: false })
      expect(second.knowledge?.facts).toEqual(['本地事实'])
      expect(server.requests).toHaveLength(1)

      // The same URL and tool with a different fact budget is a different
      // retrieval configuration, so the cached answer must not be reused.
      current = knowledgeSettings({
        servers: [knowledgeServer({ id: 'kb-main', url: server.url, maxFacts: 3 })],
      })
      const third = await runResearch('问题', researchSettings, composition, signal(), { cache, now: () => 0 })
      expect(third.cached).toBe(false)
      expect(server.requests).toHaveLength(2)
    } finally {
      await service.dispose()
    }
  })
})

describe('KnowledgeService lifecycle', () => {
  it('shares one refresh pass between concurrent callers', async () => {
    const server = await start({ delayMs: 40 })
    const service = serviceFor(() => knowledgeSettings({ servers: [knowledgeServer({ url: server.url })] }))
    const first = service.refresh()
    const second = service.refresh()
    expect(second).toBe(first)
    await first
    expect(server.requests).toHaveLength(1)
  })

  it('drops cached statuses on invalidate and can warm them again', async () => {
    const server = await start()
    const service = serviceFor(() => knowledgeSettings({ servers: [knowledgeServer({ url: server.url })] }))
    await service.refresh()
    expect(service.view().servers[0]?.state).toBe('ready')

    service.invalidate()
    expect(service.view().servers[0]?.state).toBe('unknown')

    await service.refresh()
    expect(service.view().servers[0]?.state).toBe('ready')
    expect(server.requests).toHaveLength(2)
  })

  it('aborts in-flight searches and is idempotent on dispose', async () => {
    const server = await start({ delayMs: 300 })
    const service = serviceFor(() => knowledgeSettings({ servers: [knowledgeServer({ url: server.url })] }))
    const pending = service.searchForPanel('慢查询')
    const disposing = service.dispose()
    expect(service.dispose()).toBe(disposing)
    await disposing
    const result = await pending
    expect(result.degraded).toBe(true)
    expect(result.reason).toBe('aborted')

    // A disposed service answers as cancelled instead of throwing.
    expect(await service.search('q', { limit: 8 }, new AbortController().signal)).toMatchObject({
      degraded: true,
      reason: 'aborted',
    })
  })
})
