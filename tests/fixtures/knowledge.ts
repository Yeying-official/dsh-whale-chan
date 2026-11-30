/**
 * Knowledge test doubles.
 *
 * The wire-level tests use a real loopback MCP server; these helpers exist for
 * the composition tests, which only care that the runtime composed the right
 * gateway and that a failure in one retrieval source never takes the other down.
 */
import { SettingsSchema, type KnowledgeSettings } from '../../src/shared/settings.ts'
import type {
  KnowledgeGateway,
  KnowledgePort,
  KnowledgeSearchOutcome,
  KnowledgeServerConfig,
} from '../../src/knowledge/index.ts'
import type { KnowledgeSearchResult, KnowledgeTestResult, KnowledgeView } from '../../src/shared/models.ts'

/** One complete server row; every field can be overridden. */
export function knowledgeServer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'kb-main',
    name: '产品手册',
    enabled: true,
    url: 'http://127.0.0.1:1/mcp',
    auth: 'none',
    authHeader: 'X-API-Key',
    apiKey: '',
    tool: 'query_knowledge',
    queryArgument: 'query',
    extraArguments: '{}',
    timeoutMs: 1000,
    maxFacts: 5,
    ...overrides,
  }
}

/** Parse a knowledge block through the frozen schema, so defaults match production. */
export function knowledgeSettings(overrides: Record<string, unknown> = {}): KnowledgeSettings {
  return SettingsSchema.parse({ knowledge: overrides }).knowledge
}

/** One parsed server row. */
export function knowledgeRow(overrides: Record<string, unknown> = {}): KnowledgeServerConfig {
  return knowledgeSettings({ servers: [knowledgeServer(overrides)] }).servers[0] as KnowledgeServerConfig
}

export type KnowledgeOutcomeFactory =
  | KnowledgeSearchOutcome
  | ((query: string, options: { limit: number }) => Promise<KnowledgeSearchOutcome> | KnowledgeSearchOutcome)

/** A `KnowledgePort` double that records its calls. */
export interface StubKnowledgePort extends KnowledgePort {
  readonly calls: { query: string; limit: number }[]
  outcome: KnowledgeOutcomeFactory
  error: Error | undefined
  readonly cache: () => string
  cacheKeyCalls: number
}

export function stubKnowledgePort(iv: Partial<StubKnowledgePort> = {}): StubKnowledgePort {
  const calls: { query: string; limit: number }[] = []
  const port: StubKnowledgePort = {
    calls,
    outcome: { facts: [], documents: [], degraded: true, reason: 'unconfigured', servers: [] },
    error: undefined,
    cache: () => 'kb:test',
    cacheKeyCalls: 0,
    async search(query, options, signal) {
      calls.push({ query, limit: options.limit })
      if (port.error !== undefined) throw port.error
      if (signal.aborted) throw new Error('aborted')
      return typeof port.outcome === 'function' ? await port.outcome(query, options) : port.outcome
    },
    cacheKey() {
      port.cacheKeyCalls += 1
      return port.cache()
    },
    ...iv,
  }
  return port
}

/** A `KnowledgeGateway` double for the runtime and HTTP route tests. */
export interface StubKnowledgeGateway extends KnowledgeGateway {
  readonly searchCalls: { query: string; limit: number }[]
  readonly testCalls: (string | undefined)[]
  readonly panelCalls: string[]
  refreshCalls: number
  invalidateCalls: number
  disposeCalls: number
  viewResult: KnowledgeView
  testResult: KnowledgeTestResult | Error
  panelResult: KnowledgeSearchResult
  searchResult: KnowledgeSearchOutcome
  cacheKeyResult: string
}

export function stubKnowledgeGateway(iv: Partial<StubKnowledgeGateway> = {}): StubKnowledgeGateway {
  const searchCalls: { query: string; limit: number }[] = []
  const testCalls: (string | undefined)[] = []
  const panelCalls: string[] = []
  const gateway: StubKnowledgeGateway = {
    searchCalls,
    testCalls,
    panelCalls,
    refreshCalls: 0,
    invalidateCalls: 0,
    disposeCalls: 0,
    viewResult: { enabled: true, servers: [], checkedAt: null },
    testResult: { results: [] },
    panelResult: { query: '', degraded: true, reason: 'unconfigured', facts: [], documents: [], servers: [] },
    searchResult: { facts: [], documents: [], degraded: true, reason: 'unconfigured', servers: [] },
    cacheKeyResult: 'kb:stub',
    cacheKey() {
      return gateway.cacheKeyResult
    },
    view() {
      return gateway.viewResult
    },
    async test(serverId?: string) {
      gateway.testCalls.push(serverId)
      if (gateway.testResult instanceof Error) throw gateway.testResult
      return gateway.testResult
    },
    async searchForPanel(query) {
      gateway.panelCalls.push(query)
      return { ...gateway.panelResult, query }
    },
    async search(query, options) {
      gateway.searchCalls.push({ query, limit: options.limit })
      return gateway.searchResult
    },
    async refresh() {
      gateway.refreshCalls += 1
    },
    invalidate() {
      gateway.invalidateCalls += 1
    },
    async dispose() {
      gateway.disposeCalls += 1
    },
    ...iv,
  }
  return gateway
}
