import { afterEach, describe, expect, it } from 'vitest'
import { McpKnowledgeReader, isConfigured, parseExtraArguments } from '../src/knowledge/reader.ts'
import type { KnowledgeSettings } from '../src/shared/settings.ts'
import { fakeMcpServer, type FakeMcpServer } from './fixtures/mcp-server.ts'
import { knowledgeRow, knowledgeServer, knowledgeSettings } from './fixtures/knowledge.ts'

const servers: FakeMcpServer[] = []
const signal = (): AbortSignal => new AbortController().signal

async function start(overrides: Parameters<typeof fakeMcpServer>[0] = {}): Promise<FakeMcpServer> {
  const server = await fakeMcpServer(overrides)
  servers.push(server)
  return server
}

afterEach(async () => {
  while (servers.length > 0) await servers.pop()?.close()
})

/** Build settings bypassing the schema when a test needs an out-of-range value. */
function settingsOf(serversInput: readonly Record<string, unknown>[], enabled = true): KnowledgeSettings {
  return { enabled, servers: serversInput } as unknown as KnowledgeSettings
}

function readerFor(
  settings: () => KnowledgeSettings,
  now = () => new Date('2026-11-30T00:00:00.000Z'),
): McpKnowledgeReader {
  return new McpKnowledgeReader({ settings, now })
}

describe('McpKnowledgeReader gating', () => {
  it('answers disabled without touching the network when the block is off', async () => {
    const server = await start()
    const reader = readerFor(() => settingsOf([knowledgeServer({ url: server.url })], false))
    const outcome = await reader.search('报销', { limit: 8 }, signal())
    expect(outcome).toMatchObject({ facts: [], documents: [], degraded: true, reason: 'disabled', servers: [] })
    expect(server.requests).toHaveLength(0)
  })

  it('distinguishes no servers, all servers disabled and unconfigured rows', async () => {
    const empty = await readerFor(() => knowledgeSettings({ servers: [] })).search('q', { limit: 8 }, signal())
    expect(empty).toMatchObject({ degraded: true, reason: 'unconfigured', servers: [] })

    const disabled = await readerFor(() =>
      knowledgeSettings({ servers: [knowledgeServer({ enabled: false })] }),
    ).search('q', { limit: 8 }, signal())
    expect(disabled).toMatchObject({ degraded: true, reason: 'disabled', servers: [] })

    const unconfigured = await readerFor(() => knowledgeSettings({ servers: [{ id: 'kb-main' }] })).search(
      'q',
      { limit: 8 },
      signal(),
    )
    expect(unconfigured).toMatchObject({ degraded: true, reason: 'unconfigured' })
    expect(unconfigured.servers).toEqual([])
  })

  it('ignores an empty query and an already-aborted signal', async () => {
    const server = await start()
    const reader = readerFor(() => settingsOf([knowledgeServer({ url: server.url })]))
    expect(await reader.search('   ', { limit: 8 }, signal())).toMatchObject({ reason: 'empty' })

    const controller = new AbortController()
    controller.abort()
    const aborted = await reader.search('报销', { limit: 8 }, controller.signal)
    expect(aborted.reason).toBe('aborted')
    expect(server.requests).toHaveLength(0)
  })
})

describe('McpKnowledgeReader search', () => {
  it('merges one server answer into bounded facts and document names', async () => {
    const server = await start({
      toolText: JSON.stringify({
        answer: '报销要提前三天提交。',
        facts: ['[1] 先提交发票', '报销要提前三天提交。'],
        documents: [{ title: '报销手册' }, { title: ' 报销手册 ' }],
      }),
    })
    const reader = readerFor(() => settingsOf([knowledgeServer({ url: server.url, maxFacts: 4 })]))
    const outcome = await reader.search('报销', { limit: 8 }, signal())

    expect(outcome).toMatchObject({ degraded: false, documents: ['报销手册'] })
    expect(outcome.facts).toEqual(['报销要提前三天提交。', '先提交发票'])
    expect(outcome.reason).toBeUndefined()
    expect(outcome.servers).toEqual([{ id: 'kb-main', ok: true, latencyMs: 0 }])
    expect(server.requests[0]?.body?.['params']).toMatchObject({
      name: 'query_knowledge',
      arguments: { query: '报销' },
    })
  })

  it('lets the query argument win over an extra argument of the same name', async () => {
    const server = await start()
    const reader = readerFor(() =>
      settingsOf([knowledgeServer({ url: server.url, extraArguments: '{"query":"其他","limit":3,"filter":"docs"}' })]),
    )
    await reader.search('报销', { limit: 8 }, signal())
    expect(server.requests[0]?.body?.['params']).toMatchObject({
      arguments: { query: '报销', limit: 3, filter: 'docs' },
    })
    expect(parseExtraArguments('')).toEqual({ ok: true, args: {} })
    expect(parseExtraArguments('[]')).toEqual({ ok: false })
  })

  it('reports partial results when one of two servers fails', async () => {
    const good = await start({ toolText: JSON.stringify({ facts: ['服务器 A 的事实'], documents: ['A 手册'] }) })
    const bad = await start({ httpStatus: 500 })
    const reader = readerFor(() =>
      settingsOf([knowledgeServer({ id: 'kb-a', url: good.url }), knowledgeServer({ id: 'kb-b', url: bad.url })]),
    )
    const outcome = await reader.search('问题', { limit: 8 }, signal())
    expect(outcome.degraded).toBe(true)
    expect(outcome.reason).toBe('partial')
    expect(outcome.facts).toEqual(['服务器 A 的事实'])
    expect(outcome.servers).toEqual([
      { id: 'kb-a', ok: true, latencyMs: 0 },
      { id: 'kb-b', ok: false, latencyMs: 0, error: 'http_error' },
    ])
  })

  it('reports the first failure reason when every server fails', async () => {
    const timed = await start({ delayMs: 500 })
    const broken = await start({ httpStatus: 500 })
    const reader = readerFor(() =>
      settingsOf([
        knowledgeServer({ id: 'kb-timeout', url: timed.url, timeoutMs: 40 }),
        knowledgeServer({ id: 'kb-broken', url: broken.url }),
      ]),
    )
    const outcome = await reader.search('问题', { limit: 8 }, signal())
    expect(outcome).toMatchObject({ degraded: true, reason: 'timeout', facts: [], documents: [] })
    expect(outcome.servers.map((server) => server.error)).toEqual(['timeout', 'http_error'])
  })

  it('reports invalid configuration per server without throwing', async () => {
    const reader = readerFor(() =>
      settingsOf([
        knowledgeServer({ id: 'kb-ftp', url: 'ftp://kb.example.com/mcp' }),
        knowledgeServer({ id: 'kb-args', url: 'http://127.0.0.1:1/mcp', extraArguments: '[]' }),
      ]),
    )
    const outcome = await reader.search('问题', { limit: 8 }, signal())
    expect(outcome.degraded).toBe(true)
    expect(outcome.servers).toEqual([
      { id: 'kb-ftp', ok: false, latencyMs: 0, error: 'unconfigured' },
      { id: 'kb-args', ok: false, latencyMs: 0, error: 'invalid_arguments' },
    ])
  })

  it('deduplicates across servers and applies the global fact and document caps', async () => {
    const facts = Array.from({ length: 10 }, (_, index) => `事实 ${index}`)
    const documents = Array.from({ length: 8 }, (_, index) => ({ title: `文档 ${index}` }))
    const first = await start({ toolText: JSON.stringify({ facts, documents }) })
    const second = await start({
      toolText: JSON.stringify({ facts: ['事实 1', '事实 9'], documents: [{ title: '文档 1' }] }),
    })
    const reader = readerFor(() =>
      settingsOf([
        knowledgeServer({ id: 'kb-a', url: first.url, maxFacts: 8 }),
        knowledgeServer({ id: 'kb-b', url: second.url, maxFacts: 8 }),
      ]),
    )
    const outcome = await reader.search('问题', { limit: 8 }, signal())
    expect(outcome.facts).toHaveLength(8)
    expect(outcome.documents).toHaveLength(5)
    expect(new Set(outcome.facts).size).toBe(8)
    expect(new Set(outcome.documents).size).toBe(5)
  })

  it('uses the configured auth header and bearer token', async () => {
    const header = await start({ auth: { header: 'x-api-key', value: 'key-a' } })
    const bearer = await start({ auth: { header: 'authorization', value: 'Bearer token-b' } })
    const reader = readerFor(() =>
      settingsOf([
        knowledgeServer({ id: 'kb-header', url: header.url, auth: 'header', apiKey: 'key-a' }),
        knowledgeServer({ id: 'kb-bearer', url: bearer.url, auth: 'bearer', apiKey: 'token-b' }),
      ]),
    )
    const outcome = await reader.search('问题', { limit: 8 }, signal())
    expect(outcome.servers.every((server) => server.ok)).toBe(true)
    expect(outcome.degraded).toBe(false)
    expect(outcome.reason).toBeUndefined()
  })

  it('reports a successful server that produced nothing useful as empty', async () => {
    const server = await start({ toolText: '{}' })
    const reader = readerFor(() => settingsOf([knowledgeServer({ url: server.url })]))
    const outcome = await reader.search('问题', { limit: 8 }, signal())
    expect(outcome).toMatchObject({
      degraded: true,
      reason: 'empty',
      facts: [],
      documents: [],
    })
    expect(outcome.servers).toEqual([{ id: 'kb-main', ok: true, latencyMs: 0 }])
  })

  it('derives latency from the injected clock', async () => {
    const server = await start()
    let tick = 0
    const reader = new McpKnowledgeReader({
      settings: () => settingsOf([knowledgeServer({ url: server.url })]),
      now: () => new Date(1_000 + (tick += 5)),
    })
    const outcome = await reader.search('问题', { limit: 8 }, signal())
    expect(outcome.servers[0]?.latencyMs).toBe(5)
  })
})

describe('McpKnowledgeReader cache identity', () => {
  function keyFor(overrides: Record<string, unknown> = {}, enabled = true): string {
    return new McpKnowledgeReader({
      settings: () => settingsOf([knowledgeServer({ url: 'http://127.0.0.1:9/mcp', ...overrides })], enabled),
    }).cacheKey()
  }

  it('changes when the URL, tool, arguments or fact budget change', () => {
    const base = keyFor()
    expect(keyFor({ url: 'http://127.0.0.1:10/mcp' })).not.toBe(base)
    expect(keyFor({ tool: 'another_tool' })).not.toBe(base)
    expect(keyFor({ extraArguments: '{"limit":2}' })).not.toBe(base)
    expect(keyFor({ maxFacts: 2 })).not.toBe(base)
    expect(keyFor({ auth: 'bearer' })).not.toBe(base)
    expect(keyFor({ authHeader: 'X-Other-Key' })).not.toBe(base)
  })

  it('ignores the API key and the timeout', () => {
    const base = keyFor()
    expect(keyFor({ apiKey: 'a-secret' })).toBe(base)
    expect(keyFor({ timeoutMs: 2000 })).toBe(base)
  })

  it('is kb:off while disabled or without a usable server, so turning it on changes the key', () => {
    expect(keyFor({}, false)).toBe('kb:off')
    expect(keyFor({ enabled: false })).toBe('kb:off')
    expect(keyFor({ url: '' })).toBe('kb:off')
    expect(new McpKnowledgeReader({ settings: () => knowledgeSettings({ servers: [] }) }).cacheKey()).toBe('kb:off')
    expect(isConfigured(knowledgeRow())).toBe(true)
  })
})

describe('McpKnowledgeReader probe', () => {
  it('reports the tool list and whether the configured tool exists', async () => {
    const server = await start()
    const reader = readerFor(() => settingsOf([knowledgeServer({ url: server.url })]))
    const probe = await reader.probe(knowledgeRow({ url: server.url }), signal())
    expect(probe).toMatchObject({ ok: true, tools: ['query_knowledge', 'other_tool'], toolFound: true, latencyMs: 0 })
  })

  it('bounds the tool list and reports a missing tool', async () => {
    const tools = Array.from({ length: 60 }, (_, index) => ({ name: `tool_${index}` }))
    const server = await start({ tools })
    const reader = readerFor(() => settingsOf([knowledgeServer({ url: server.url })]))
    const probe = await reader.probe(knowledgeRow({ url: server.url }), signal())
    expect(probe.ok).toBe(true)
    expect(probe.tools).toHaveLength(50)
    expect(probe.toolFound).toBe(false)
  })

  it('never throws and never leaks the API key in the message', async () => {
    const failing = await start({ listError: { code: -32000, message: 'rejected key super-secret' } })
    const reader = readerFor(() => settingsOf([knowledgeServer({ url: failing.url, apiKey: 'super-secret' })]))
    const first = await reader.probe(knowledgeRow({ url: failing.url, apiKey: 'super-secret' }), signal())
    expect(first.ok).toBe(false)
    expect(first.error).not.toContain('super-secret')

    const unconfigured = await reader.probe(knowledgeRow({ url: '', apiKey: 'super-secret' }), signal())
    expect(unconfigured).toMatchObject({ ok: false, error: 'unconfigured' })

    // An unreachable server is a network failure, still a safe message.
    const unreachable = await reader.probe(
      knowledgeRow({ url: 'http://127.0.0.1:1/mcp', apiKey: 'super-secret' }),
      signal(),
    )
    expect(unreachable.ok).toBe(false)
    expect(unreachable.error ?? '').not.toContain('super-secret')
  })
})
