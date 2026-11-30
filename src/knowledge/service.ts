/**
 * The runtime-facing knowledge gateway: status cache, probe, panel search.
 *
 * The reply path never asks for a status; it calls `search` and gets a bounded
 * answer. The management panel asks three different questions:
 *
 * - `GET knowledge` wants the last known state of every configured server;
 * - `POST knowledge/test` wants one fresh `tools/list` probe;
 * - `POST knowledge/search` wants the merged answer plus each server's outcome.
 *
 * Probes are never part of a reply. A status cache exists so opening the panel
 * does not hit every server, and it is keyed by the configuration signature: a
 * changed URL or tool invalidates the cached "ready" instead of showing a stale
 * one. `refresh` warms the cache in the background, is single-flight, and never
 * lets a failure escape into startup.
 */
import type {
  KnowledgeSearchResult,
  KnowledgeServerState,
  KnowledgeServerStatusView,
  KnowledgeServerTestView,
  KnowledgeTestResult,
  KnowledgeView,
} from '../shared/models.ts'
import type { KnowledgeSettings } from '../shared/settings.ts'
import { KNOWLEDGE_MAX_FACTS } from '../brain/research.ts'
import { McpKnowledgeReader, isConfigured } from './reader.ts'
import type {
  KnowledgeGateway,
  KnowledgeLogger,
  KnowledgeProbeOutcome,
  KnowledgeSearchOutcome,
  KnowledgeSearchReason,
  KnowledgeServerConfig,
} from './types.ts'
import { UnknownKnowledgeServerError } from './types.ts'

/** `lastError` ceiling the panel can show without wrapping. */
export const MAX_LAST_ERROR_CHARS = 300

/** How long a probe error message may be before it is clipped. */
const MAX_PROBE_ERROR_CHARS = 300

export interface KnowledgeServiceOptions {
  readonly settings: () => KnowledgeSettings
  readonly logger?: KnowledgeLogger
  /** Injected clock; every `checkedAt` value comes from it. */
  readonly now?: () => Date
  readonly fetchImpl?: typeof fetch
}

interface StatusEntry {
  readonly signature: string
  readonly state: Extract<KnowledgeServerState, 'ready' | 'error'>
  readonly tools?: readonly string[]
  readonly latencyMs: number
  readonly checkedAt: string
  readonly lastError?: string
}

/** Stable signature of the fields that decide whether a cached probe still applies. */
function statusSignature(server: KnowledgeServerConfig): string {
  return JSON.stringify({
    url: server.url.trim(),
    auth: server.auth,
    authHeader: server.authHeader,
    tool: server.tool.trim(),
    queryArgument: server.queryArgument.trim(),
    extraArguments: server.extraArguments,
    timeoutMs: server.timeoutMs,
  })
}

/** Collapse one error message into a single clipped line. */
function singleLine(text: string, limit = MAX_LAST_ERROR_CHARS): string {
  const flat = text.replace(/\s+/gu, ' ').trim()
  const points = [...flat]
  return points.length <= limit ? flat : `${points.slice(0, limit - 1).join('')}…`
}

function probeFailure(server: KnowledgeServerConfig, reason: string): KnowledgeProbeOutcome {
  return {
    ok: false,
    tools: [],
    toolFound: false,
    latencyMs: 0,
    error: reason,
  }
}

export class KnowledgeService implements KnowledgeGateway {
  private readonly reader: McpKnowledgeReader
  private readonly statuses = new Map<string, StatusEntry>()
  private readonly searches = new Set<Promise<unknown>>()
  private readonly lifetime = new AbortController()
  private refreshController: AbortController | undefined
  private refreshPromise: Promise<void> | undefined
  private disposePromise: Promise<void> | undefined
  private disposed = false

  constructor(private readonly options: KnowledgeServiceOptions) {
    this.reader = new McpKnowledgeReader({
      settings: options.settings,
      ...(options.logger === undefined ? {} : { logger: options.logger }),
      ...(options.now === undefined ? {} : { now: options.now }),
      ...(options.fetchImpl === undefined ? {} : { fetchImpl: options.fetchImpl }),
    })
  }

  /**
   * Identity of the live knowledge configuration.
   *
   * Delegated to the reader so the reply cache keys on exactly the fields the
   * retrieval policy reads (servers, URL, tool, arguments, per-server fact cap)
   * and never on the secret or the timeout.
   */
  cacheKey(): string {
    return this.reader.cacheKey()
  }

  /** Last known state of every configured server; never includes an API key. */
  view(): KnowledgeView {
    const settings = this.options.settings()
    let checkedAt: string | null = null
    const servers: KnowledgeServerStatusView[] = settings.servers.map((server) => {
      const base = {
        id: server.id,
        name: server.name,
        enabled: server.enabled,
        url: server.url.trim(),
        auth: server.auth,
        tool: server.tool.trim(),
        state: 'unknown' as KnowledgeServerState,
      }
      if (!settings.enabled || !server.enabled) return { ...base, state: 'disabled' }
      if (!isConfigured(server)) return { ...base, state: 'unconfigured' }
      const entry = this.statuses.get(server.id)
      if (entry === undefined || entry.signature !== statusSignature(server)) return base
      if (checkedAt === null || entry.checkedAt > checkedAt) checkedAt = entry.checkedAt
      return {
        ...base,
        state: entry.state,
        latencyMs: entry.latencyMs,
        checkedAt: entry.checkedAt,
        ...(entry.tools === undefined ? {} : { tools: [...entry.tools] }),
        ...(entry.lastError === undefined ? {} : { lastError: entry.lastError }),
      }
    })
    return { enabled: settings.enabled, servers, checkedAt }
  }

  /**
   * Probe one server or every enabled server.
   *
   * An explicit `serverId` is probed even while disabled: the owner is testing a
   * configuration before turning it on. An unknown id is a typed 404, because
   * the route has to distinguish "no such server" against a server that is down.
   */
  async test(serverId?: string): Promise<KnowledgeTestResult> {
    const settings = this.options.settings()
    if (serverId !== undefined) {
      const server = settings.servers.find((item) => item.id === serverId)
      if (server === undefined) throw new UnknownKnowledgeServerError(serverId)
      return { results: [await this.runTest(server)] }
    }
    if (!settings.enabled) return { results: [] }
    const targets = settings.servers.filter((server) => server.enabled && isConfigured(server))
    const results = await Promise.all(targets.map((server) => this.runTest(server)))
    return { results }
  }

  /** Merged answer for the panel, including every server's outcome. */
  async searchForPanel(query: string, signal?: AbortSignal): Promise<KnowledgeSearchResult> {
    const text = typeof query === 'string' ? query.trim() : ''
    const outcome = await this.search(text, { limit: KNOWLEDGE_MAX_FACTS }, signal ?? new AbortController().signal)
    return {
      query: text,
      degraded: outcome.degraded,
      ...(outcome.reason === undefined ? {} : { reason: outcome.reason }),
      facts: [...outcome.facts],
      documents: [...outcome.documents],
      servers: outcome.servers.map((server) => ({
        id: server.id,
        ok: server.ok,
        latencyMs: server.latencyMs,
        ...(server.error === undefined ? {} : { error: server.error }),
      })),
    }
  }

  /** The reply-path port; a disposed service answers as cancelled instead of throwing. */
  async search(query: string, options: { limit: number }, signal: AbortSignal): Promise<KnowledgeSearchOutcome> {
    if (this.disposed) {
      return { facts: [], documents: [], degraded: true, reason: 'aborted', servers: [] }
    }
    const controller = new AbortController()
    const onExternalAbort = (): void => controller.abort()
    const onLifetimeAbort = (): void => controller.abort()
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onExternalAbort, { once: true })
    this.lifetime.signal.addEventListener('abort', onLifetimeAbort, { once: true })
    const pending = this.reader.search(query, options, controller.signal)
    this.searches.add(pending)
    try {
      return await pending
    } catch {
      const reason: KnowledgeSearchReason = controller.signal.aborted ? 'aborted' : 'error'
      return { facts: [], documents: [], degraded: true, reason, servers: [] }
    } finally {
      this.searches.delete(pending)
      signal.removeEventListener('abort', onExternalAbort)
      this.lifetime.signal.removeEventListener('abort', onLifetimeAbort)
    }
  }

  /**
   * Warm the status cache for every enabled, configured server.
   *
   * Concurrent callers share one pass; `invalidate` aborts it so a settings
   * change is not raced by the probes of the previous configuration. A probe
   * failure is recorded, never thrown.
   */
  refresh(): Promise<void> {
    if (this.disposed) return Promise.resolve()
    const settings = this.options.settings()
    const targets = settings.enabled ? settings.servers.filter((server) => server.enabled && isConfigured(server)) : []
    if (targets.length === 0) return Promise.resolve()
    if (this.refreshPromise !== undefined) return this.refreshPromise
    const controller = new AbortController()
    this.refreshController = controller
    const run = (async () => {
      await Promise.all(
        targets.map(async (server) => {
          const signature = statusSignature(server)
          try {
            const probe = await this.reader.probe(server, controller.signal)
            if (controller.signal.aborted || this.disposed) return
            this.record(server, signature, probe)
          } catch {
            // The reader already contains a probe failure; this is a last resort.
          }
        }),
      )
    })()
    this.refreshPromise = run
    const clear = (): void => {
      if (this.refreshPromise === run) this.refreshPromise = undefined
      if (this.refreshController === controller) this.refreshController = undefined
    }
    run.then(clear, clear)
    return run
  }

  /** Drop the status cache and abort the pass that was warming it. */
  invalidate(): void {
    this.statuses.clear()
    this.refreshController?.abort()
    this.refreshController = undefined
    this.refreshPromise = undefined
  }

  /** Abort every in-flight request; idempotent. */
  dispose(): Promise<void> {
    this.disposePromise ??= this.disposeNow()
    return this.disposePromise
  }

  private async disposeNow(): Promise<void> {
    this.disposed = true
    this.lifetime.abort()
    this.refreshController?.abort()
    this.refreshController = undefined
    const pending = this.refreshPromise
    this.refreshPromise = undefined
    if (pending !== undefined) await pending.catch(() => undefined)
    if (this.searches.size > 0) await Promise.allSettled([...this.searches])
    this.statuses.clear()
  }

  /** Probe one server and record the outcome for its current configuration. */
  private async runTest(server: KnowledgeServerConfig): Promise<KnowledgeServerTestView> {
    const checkedAt = this.now().toISOString()
    if (this.disposed) {
      const failure = probeFailure(server, 'aborted')
      return this.testView(server, failure, checkedAt)
    }
    let probe: KnowledgeProbeOutcome
    try {
      probe = await this.reader.probe(server, this.lifetime.signal)
    } catch {
      probe = probeFailure(server, 'error')
    }
    this.record(server, statusSignature(server), probe)
    return this.testView(server, probe, checkedAt)
  }

  private testView(
    server: KnowledgeServerConfig,
    probe: KnowledgeProbeOutcome,
    checkedAt: string,
  ): KnowledgeServerTestView {
    return {
      id: server.id,
      ok: probe.ok,
      latencyMs: probe.latencyMs,
      tools: [...probe.tools],
      toolFound: probe.toolFound,
      checkedAt,
      ...(probe.ok || probe.error === undefined ? {} : { error: singleLine(probe.error, MAX_PROBE_ERROR_CHARS) }),
    }
  }

  private record(server: KnowledgeServerConfig, signature: string, probe: KnowledgeProbeOutcome): void {
    this.statuses.set(server.id, {
      signature,
      state: probe.ok ? 'ready' : 'error',
      latencyMs: probe.latencyMs,
      checkedAt: this.now().toISOString(),
      ...(probe.ok
        ? { tools: [...probe.tools] }
        : { lastError: singleLine(probe.error ?? 'The knowledge server probe failed') }),
    })
  }

  private now(): Date {
    return this.options.now?.() ?? new Date()
  }
}
