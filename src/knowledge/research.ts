/**
 * Runs web research and the local knowledge base side by side.
 *
 * The brain calls one `ResearchPort`; this adapter fans that call out to two
 * independent sources and joins the answers. The two are deliberately isolated:
 * a knowledge timeout never discards web facts, and a web outage never discards a
 * local answer. When no knowledge server is configured the port reports
 * `unconfigured`, the adapter omits the `knowledge` field entirely, and the
 * prompt stays byte-for-byte what it was before this channel existed.
 */
import { withDeadline } from '../brain/deadline.ts'
import { KNOWLEDGE_MAX_FACTS } from '../brain/research.ts'
import type { KnowledgeHit, ResearchHit, ResearchPort, ResearchSearchOptions } from '../brain/types.ts'
import type { KnowledgePort, KnowledgeSearchOutcome } from './types.ts'

/**
 * Share of the retrieval budget one knowledge call may spend.
 *
 * The global deadline still bounds the whole retrieval step. This softer budget
 * leaves the remaining 20% for web results to settle and for the caller to use
 * them, so a hanging knowledge server cannot discard completed web facts.
 */
export const KNOWLEDGE_SOFT_BUDGET_RATIO = 0.8

/** Smallest soft budget, so a tiny caller budget still permits one short call. */
export const KNOWLEDGE_SOFT_BUDGET_MIN_MS = 100

/** The bounded budget a local knowledge call is raced against. */
export function knowledgeSoftBudgetMs(timeoutMs: number): number {
  if (timeoutMs === Number.POSITIVE_INFINITY) return Number.POSITIVE_INFINITY
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return KNOWLEDGE_SOFT_BUDGET_MIN_MS
  return Math.max(KNOWLEDGE_SOFT_BUDGET_MIN_MS, Math.floor(timeoutMs * KNOWLEDGE_SOFT_BUDGET_RATIO))
}

export interface KnowledgeAwareResearchOptions {
  /** Web retrieval; omitted when no host capability is attached. */
  readonly web?: ResearchPort
  readonly knowledge: KnowledgePort
}

function emptyHit(): ResearchHit {
  return { facts: [], sources: [] }
}

/**
 * Whether one merged knowledge answer is worth showing the prompt.
 *
 * Empty results are omitted for the two normal "off" states, so an install
 * without a configured server is unchanged. A timeout, a cancellation, an empty
 * configured answer or a partial merge is kept: the prompt section has rules for
 * uncertainty, and the draft row records that retrieval was incomplete.
 */
function knowledgeHitOf(outcome: KnowledgeSearchOutcome | undefined): KnowledgeHit | undefined {
  if (outcome === undefined) return undefined
  const facts = outcome.facts.filter((fact) => typeof fact === 'string' && fact.trim().length > 0)
  const documents = outcome.documents.filter((title) => typeof title === 'string' && title.trim().length > 0)
  const meaningful = facts.length > 0 || documents.length > 0
  const suppressed = outcome.reason === 'disabled' || outcome.reason === 'unconfigured'
  if (!meaningful && (suppressed || outcome.reason === undefined)) return undefined
  return {
    facts,
    documents,
    ...(outcome.degraded ? { degraded: true } : {}),
    ...(outcome.reason === undefined ? {} : { reason: outcome.reason }),
  }
}

export class KnowledgeAwareResearch implements ResearchPort {
  constructor(private readonly options: KnowledgeAwareResearchOptions) {}

  async search(query: string, options: ResearchSearchOptions, signal: AbortSignal): Promise<ResearchHit> {
    // `allSettled` is the whole point: neither port can take the other down,
    // including one that throws synchronously before returning a promise.
    const [web, knowledge] = await Promise.allSettled([
      this.searchWeb(query, options, signal),
      this.searchKnowledge(query, options.timeoutMs, signal),
    ])
    const webHit = web.status === 'fulfilled' ? web.value : emptyHit()
    const hit: ResearchHit = { facts: [...webHit.facts], sources: [...webHit.sources] }
    const knowledgeHit = knowledgeHitOf(knowledge.status === 'fulfilled' ? knowledge.value : undefined)
    if (knowledgeHit !== undefined) hit.knowledge = knowledgeHit
    return hit
  }

  /** The reply cache must not serve facts from another knowledge configuration. */
  cacheKey(): string {
    return this.options.knowledge.cacheKey?.() ?? ''
  }

  private async searchWeb(query: string, options: ResearchSearchOptions, signal: AbortSignal): Promise<ResearchHit> {
    if (this.options.web === undefined) return emptyHit()
    return await this.options.web.search(query, options, signal)
  }

  /**
   * Query the knowledge port inside its own soft budget.
   *
   * A timeout or a caller cancellation returns an explicitly degraded outcome so
   * the reply prompt can say the local answer is incomplete while the web answer
   * already collected above is still used. A thrown port failure is omitted, as
   * before, so a broken server contributes no prompt section at all.
   */
  private async searchKnowledge(
    query: string,
    timeoutMs: number,
    signal: AbortSignal,
  ): Promise<KnowledgeSearchOutcome | undefined> {
    const outcome = await withDeadline(
      (inner) => this.options.knowledge.search(query, { limit: KNOWLEDGE_MAX_FACTS }, inner),
      signal,
      knowledgeSoftBudgetMs(timeoutMs),
    )
    if (outcome.ok) return outcome.value
    if (outcome.reason === 'error') return undefined
    return { facts: [], documents: [], degraded: true, reason: outcome.reason, servers: [] }
  }
}
