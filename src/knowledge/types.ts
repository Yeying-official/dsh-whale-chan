/**
 * Contracts of the local knowledge-base channel.
 *
 * The channel is an MCP client: each configured server answers one `tools/call`
 * with free-form content, and the merged answer is offered to the reply prompt
 * as a separate "local knowledge" section. It is deliberately independent of web
 * research — `KnowledgeAwareResearch` joins the two at the port seam — so an
 * install without a knowledge server behaves exactly as it did before.
 *
 * Like `src/brain`, this layer owns no host API: it speaks to `../brain` and
 * `../shared` types and to Node built-ins only. The `KnowledgeGateway` is the
 * narrow surface the runtime and the management HTTP routes compose.
 */
import type { KnowledgeSearchResult, KnowledgeTestResult, KnowledgeView } from '../shared/models.ts'
import type { KnowledgeSettings } from '../shared/settings.ts'

/** One configured server row, as the frozen settings schema parses it. */
export type KnowledgeServerConfig = KnowledgeSettings['servers'][number]

/** Stable reason a merged knowledge search is degraded. */
export type KnowledgeSearchReason = 'disabled' | 'unconfigured' | 'empty' | 'timeout' | 'aborted' | 'error' | 'partial'

/**
 * One server's contribution to a merged search.
 *
 * `error` is a stable reason code, never a server message: the same value is
 * shown in the panel and written to an audit row.
 */
export interface KnowledgeServerOutcome {
  readonly id: string
  readonly ok: boolean
  readonly latencyMs: number
  readonly error?: string
}

/** Merged answer of one knowledge query; failures are reported, never thrown. */
export interface KnowledgeSearchOutcome {
  readonly facts: string[]
  readonly documents: string[]
  readonly degraded: boolean
  readonly reason?: KnowledgeSearchReason
  readonly servers: KnowledgeServerOutcome[]
}

/** Result of one `tools/list` probe. */
export interface KnowledgeProbeOutcome {
  readonly ok: boolean
  readonly tools: readonly string[]
  readonly toolFound: boolean
  readonly latencyMs: number
  /** Safe, single-line message when `ok` is false. */
  readonly error?: string
}

/** The brain-facing retrieval port of the local knowledge base. */
export interface KnowledgePort {
  search(query: string, options: { limit: number }, signal: AbortSignal): Promise<KnowledgeSearchOutcome>
  /** Configuration identity, so the reply cache cannot serve facts from another server. */
  cacheKey?(): string
}

/**
 * The runtime/HTTP gateway.
 *
 * `view`, `test` and `searchForPanel` speak the frozen wire models; `search` is
 * the reply-path port; `refresh` warms the status cache in the background.
 */
export interface KnowledgeGateway extends KnowledgePort {
  /**
   * Configuration identity of the underlying reader.
   *
   * Production always provides one so `brain/research.ts` can key its reply
   * cache on the live knowledge configuration instead of serving stale facts
   * after the owner changes the URL, tool or switch.
   */
  cacheKey(): string
  view(): KnowledgeView
  test(serverId?: string): Promise<KnowledgeTestResult>
  searchForPanel(query: string, signal?: AbortSignal): Promise<KnowledgeSearchResult>
  refresh(): Promise<void>
  invalidate(): void
  dispose(): Promise<void>
}

/** A logger seam structurally compatible with `ExecutorLogger`, without importing it. */
export interface KnowledgeLogger {
  debug?(message: string): void
  info?(message: string): void
  warn?(message: string): void
  error?(message: string): void
}

/** `knowledge/test` named a server the settings do not configure; the route answers 404. */
export class UnknownKnowledgeServerError extends Error {
  readonly code = 'unknown_server'

  constructor(readonly serverId: string) {
    super(`Unknown knowledge server: ${serverId}`)
    this.name = 'UnknownKnowledgeServerError'
  }
}
