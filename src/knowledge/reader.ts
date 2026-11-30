/**
 * Queries every configured local knowledge-base MCP server for one question.
 *
 * The reader is the policy layer of the channel: it decides which servers are
 * usable, resolves their URL and auth header, bounds each call by its own
 * timeout and fact budget, merges the surviving answers and reports a machine
 * readable degradation instead of throwing. A reply path may therefore call it
 * unconditionally.
 *
 * One `McpHttpClient` is created per server per call. There is no persistent
 * connection and no background task: a server that is down costs exactly its own
 * timeout and never blocks another server's answer.
 */
import { PLUGIN_VERSION } from '../shared/limits.ts'
import type { KnowledgeSettings } from '../shared/settings.ts'
import { McpError, McpHttpClient } from './mcp-client.ts'
import { normalizeToolResult } from './normalize.ts'
import { KNOWLEDGE_MAX_DOCUMENTS, KNOWLEDGE_MAX_FACTS } from '../brain/research.ts'
import type {
  KnowledgeLogger,
  KnowledgeProbeOutcome,
  KnowledgeSearchOutcome,
  KnowledgeSearchReason,
  KnowledgeServerConfig,
  KnowledgeServerOutcome,
} from './types.ts'

/** Maximum number of tool names a probe reports. */
export const MAX_PROBE_TOOLS = 50

export interface McpKnowledgeReaderOptions {
  readonly settings: () => KnowledgeSettings
  readonly fetchImpl?: typeof fetch
  readonly logger?: KnowledgeLogger
  /** Injected clock; latency is derived from it, never from the wall clock in tests. */
  readonly now?: () => Date
  /** Version announced during the MCP handshake; defaults to the plugin version. */
  readonly clientVersion?: string
}

/** One server's completed run, before the merged outcome is decided. */
interface ServerRun {
  readonly id: string
  readonly ok: boolean
  readonly latencyMs: number
  readonly error?: string
  readonly facts: string[]
  readonly documents: string[]
}

/** Whether a server row is filled in enough to attempt a call. */
export function isConfigured(server: KnowledgeServerConfig): boolean {
  return server.url.trim().length > 0 && server.tool.trim().length > 0 && server.queryArgument.trim().length > 0
}

/** Resolve and validate one server's endpoint; never throws. */
export function resolveServerUrl(
  server: KnowledgeServerConfig,
): { readonly ok: true; readonly url: string } | { readonly ok: false } {
  const raw = server.url.trim()
  if (raw.length === 0 || server.tool.trim().length === 0 || server.queryArgument.trim().length === 0) {
    return { ok: false }
  }
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { ok: false }
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false }
  if (url.username.length > 0 || url.password.length > 0) return { ok: false }
  if (url.hostname.length === 0) return { ok: false }
  return { ok: true, url: url.toString() }
}

/** Auth headers one server's mode asks for; an empty key sends nothing. */
export function authHeaders(server: KnowledgeServerConfig): Record<string, string> {
  if (server.auth === 'none' || server.apiKey.length === 0) return {}
  if (server.auth === 'bearer') return { authorization: `Bearer ${server.apiKey}` }
  return { [server.authHeader]: server.apiKey }
}

/** Parse `extraArguments`; an empty string means `{}`, anything else must be an object. */
export function parseExtraArguments(
  value: string,
): { readonly ok: true; readonly args: Record<string, unknown> } | { readonly ok: false } {
  if (value.trim() === '') return { ok: true, args: {} }
  try {
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { ok: false }
    return { ok: true, args: parsed as Record<string, unknown> }
  } catch {
    return { ok: false }
  }
}

function emptyOutcome(reason: KnowledgeSearchReason, servers: KnowledgeServerOutcome[] = []): KnowledgeSearchOutcome {
  return { facts: [], documents: [], degraded: true, reason, servers }
}

/** Deduplicate normalized strings while keeping the first spelling and order. */
function dedupe(values: readonly string[], limit: number): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(value)
    if (result.length >= limit) break
  }
  return result
}

/** Map one per-server failure code onto the merged reason vocabulary. */
function failureReason(error: string | undefined): KnowledgeSearchReason {
  if (error === 'timeout') return 'timeout'
  if (error === 'aborted') return 'aborted'
  if (error === 'unconfigured') return 'unconfigured'
  return 'error'
}

/** Merge completed server runs into one bounded outcome. */
function mergeRuns(runs: readonly ServerRun[], limit: number): KnowledgeSearchOutcome {
  const servers: KnowledgeServerOutcome[] = runs.map((run) => ({
    id: run.id,
    ok: run.ok,
    latencyMs: run.latencyMs,
    ...(run.ok || run.error === undefined ? {} : { error: run.error }),
  }))
  const facts = dedupe(
    runs.flatMap((run) => (run.ok ? run.facts : [])),
    Math.min(limit, KNOWLEDGE_MAX_FACTS),
  )
  const documents = dedupe(
    runs.flatMap((run) => (run.ok ? run.documents : [])),
    KNOWLEDGE_MAX_DOCUMENTS,
  )
  const failed = runs.filter((run) => !run.ok)
  const succeeded = runs.filter((run) => run.ok)
  const useful = facts.length > 0 || documents.length > 0

  if (failed.length === runs.length) {
    const first = failed[0]
    return { facts, documents, degraded: true, reason: failureReason(first?.error), servers }
  }
  if (failed.length > 0 && succeeded.length > 0) {
    if (useful) return { facts, documents, degraded: true, reason: 'partial', servers }
    return { facts, documents, degraded: true, reason: 'empty', servers }
  }
  if (!useful) return { facts, documents, degraded: true, reason: 'empty', servers }
  return { facts, documents, degraded: false, servers }
}

export class McpKnowledgeReader {
  constructor(private readonly options: McpKnowledgeReaderOptions) {}

  /** Query every enabled, configured server concurrently and merge the answers. */
  async search(query: string, options: { limit: number }, signal: AbortSignal): Promise<KnowledgeSearchOutcome> {
    const text = typeof query === 'string' ? query.trim() : ''
    const settings = this.options.settings()
    if (!settings.enabled) return emptyOutcome('disabled')
    if (settings.servers.length === 0) return emptyOutcome('unconfigured')
    const enabled = settings.servers.filter((server) => server.enabled)
    if (enabled.length === 0) return emptyOutcome('disabled')
    // An empty URL or tool is "not configured yet"; a non-empty but malformed
    // URL is a configuration error that the per-server row must report.
    const active = enabled.filter((server) => isConfigured(server))
    if (active.length === 0) return emptyOutcome('unconfigured')
    if (signal.aborted)
      return {
        ...emptyOutcome('aborted'),
        servers: active.map((server) => ({ id: server.id, ok: false, latencyMs: 0, error: 'aborted' })),
      }
    if (text.length === 0) return emptyOutcome('empty')

    const limit = Number.isFinite(options.limit) && options.limit > 0 ? Math.trunc(options.limit) : KNOWLEDGE_MAX_FACTS
    const runs = await Promise.all(active.map((server) => this.queryServer(server, text, limit, signal)))
    const merged = mergeRuns(runs, limit)
    if (signal.aborted) return { ...merged, degraded: true, reason: 'aborted' }
    return merged
  }

  /** One `tools/list`, bounded and never throwing. */
  async probe(server: KnowledgeServerConfig, signal: AbortSignal): Promise<KnowledgeProbeOutcome> {
    const started = this.now()
    const resolved = resolveServerUrl(server)
    if (!resolved.ok) {
      return { ok: false, tools: [], toolFound: false, latencyMs: 0, error: 'unconfigured' }
    }
    const client = this.clientFor(server, resolved.url)
    try {
      const listed = await client.listTools(signal)
      const tools = listed.tools
        .map((tool) => tool.name)
        .filter((name) => name.length > 0)
        .slice(0, MAX_PROBE_TOOLS)
      return {
        ok: true,
        tools,
        toolFound: tools.includes(server.tool.trim()),
        latencyMs: this.elapsed(started),
      }
    } catch (error) {
      this.logFailure(server, error)
      return {
        ok: false,
        tools: [],
        toolFound: false,
        latencyMs: this.elapsed(started),
        error: this.describe(error),
      }
    }
  }

  /**
   * Stable identity of the configuration that affects retrieval.
   *
   * The API key and the timeout are deliberately absent: changing the secret is
   * not a different corpus, and a timeout change must not invalidate the reply
   * cache. The global switch and the absence of a usable server both collapse to
   * `kb:off`, so enabling a server later always changes the key.
   */
  cacheKey(): string {
    const settings = this.options.settings()
    if (!settings.enabled) return 'kb:off'
    const active = settings.servers.filter((server) => server.enabled && isConfigured(server))
    if (active.length === 0) return 'kb:off'
    return JSON.stringify({
      enabled: true,
      servers: active.map((server) => ({
        id: server.id,
        url: server.url.trim(),
        auth: server.auth,
        authHeader: server.authHeader.trim(),
        tool: server.tool.trim(),
        queryArgument: server.queryArgument.trim(),
        extraArguments: server.extraArguments,
        maxFacts: server.maxFacts,
      })),
    })
  }

  /** Run one server under its own timeout and fact budget. */
  private async queryServer(
    server: KnowledgeServerConfig,
    query: string,
    limit: number,
    signal: AbortSignal,
  ): Promise<ServerRun> {
    const started = this.now()
    const resolved = resolveServerUrl(server)
    if (!resolved.ok) {
      return { id: server.id, ok: false, latencyMs: 0, error: 'unconfigured', facts: [], documents: [] }
    }
    const extra = parseExtraArguments(server.extraArguments)
    if (!extra.ok) {
      return { id: server.id, ok: false, latencyMs: 0, error: 'invalid_arguments', facts: [], documents: [] }
    }
    const queryArgument = server.queryArgument.trim()
    const args = { ...extra.args, [queryArgument]: query }
    const maxFacts = Math.min(limit, Math.max(1, server.maxFacts))
    const client = this.clientFor(server, resolved.url)
    try {
      const result = await client.callTool(server.tool.trim(), args, signal)
      const latencyMs = this.elapsed(started)
      if (result.isError) {
        return { id: server.id, ok: false, latencyMs, error: 'tool_error', facts: [], documents: [] }
      }
      const normalized = normalizeToolResult(result, maxFacts)
      return { id: server.id, ok: true, latencyMs, facts: normalized.facts, documents: normalized.documents }
    } catch (error) {
      this.logFailure(server, error)
      return {
        id: server.id,
        ok: false,
        latencyMs: this.elapsed(started),
        error: this.reasonOf(error),
        facts: [],
        documents: [],
      }
    }
  }

  private clientFor(server: KnowledgeServerConfig, url: string): McpHttpClient {
    return new McpHttpClient({
      url,
      headers: authHeaders(server),
      timeoutMs: server.timeoutMs,
      clientVersion: this.options.clientVersion ?? PLUGIN_VERSION,
      ...(this.options.fetchImpl === undefined ? {} : { fetchImpl: this.options.fetchImpl }),
      secrets: [server.apiKey],
    })
  }

  private now(): number {
    return (this.options.now?.() ?? new Date()).getTime()
  }

  private elapsed(started: number): number {
    return Math.max(0, this.now() - started)
  }

  private reasonOf(error: unknown): string {
    return error instanceof McpError ? error.reason : 'error'
  }

  private describe(error: unknown): string {
    if (error instanceof McpError) return error.message
    return 'The knowledge server probe failed'
  }

  /** One line per failed server; the stable code only, never a secret or a body. */
  private logFailure(server: KnowledgeServerConfig, error: unknown): void {
    this.options.logger?.warn?.(`dsh-whale-chan: knowledge server ${server.id} failed: ${this.reasonOf(error)}`)
  }
}
