import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_PROTOCOL_VERSION,
  McpError,
  McpHttpClient,
  parseSseDataFrames,
  type McpHttpClientOptions,
} from '../src/knowledge/mcp-client.ts'
import { fakeMcpServer, type FakeMcpServer } from './fixtures/mcp-server.ts'

const servers: FakeMcpServer[] = []
const signal = (): AbortSignal => new AbortController().signal

async function start(overrides: Parameters<typeof fakeMcpServer>[0] = {}): Promise<FakeMcpServer> {
  const server = await fakeMcpServer(overrides)
  servers.push(server)
  return server
}

function clientFor(server: FakeMcpServer, overrides: Partial<McpHttpClientOptions> = {}): McpHttpClient {
  return new McpHttpClient({
    url: server.url,
    headers: {},
    timeoutMs: 1000,
    clientVersion: '0.0.0-test',
    ...overrides,
  })
}

afterEach(async () => {
  while (servers.length > 0) await servers.pop()?.close()
})

describe('McpHttpClient request/response', () => {
  it('calls a tool directly without an initialize round trip', async () => {
    const server = await start()
    const result = await clientFor(server).callTool('query_knowledge', { query: '报销' }, signal())

    expect(result).toEqual({ texts: ['{"answer":"本地知识库的回答"}'], isError: false })
    expect(server.requests).toHaveLength(1)
    expect(server.requests[0]?.body).toMatchObject({
      jsonrpc: '2.0',
      method: 'tools/call',
      params: { name: 'query_knowledge', arguments: { query: '报销' } },
    })
  })

  it('lists tools and reports the server identity from the handshake', async () => {
    const server = await start({ requireInitialize: true })
    const listed = await clientFor(server).listTools(signal())
    expect(listed.tools.map((tool) => tool.name)).toEqual(['query_knowledge', 'other_tool'])
    expect(listed.serverInfo).toEqual({ name: 'fake-knowledge', version: '1.0.0' })
  })

  it('recognizes a batch response and matches the request id', async () => {
    let captured = ''
    const fetchImpl = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      captured = String(init?.body ?? '')
      return new Response(
        JSON.stringify([
          { jsonrpc: '2.0', id: 9, result: { tools: [{ name: 'wrong' }] } },
          { jsonrpc: '2.0', id: 1, result: { tools: [{ name: 'right' }] } },
        ]),
        { headers: { 'content-type': 'application/json' } },
      )
    }) as typeof fetch
    const listed = await clientFor(await start(), { fetchImpl }).listTools(signal())
    expect(listed.tools.map((tool) => tool.name)).toEqual(['right'])
    expect(JSON.parse(captured)).toMatchObject({ method: 'tools/list' })
  })

  it('parses streamed `data:` frames and ignores priming events', async () => {
    const server = await start({ transport: 'sse', ssePrimingFrames: 2 })
    const result = await clientFor(server).callTool('query_knowledge', { query: 'x' }, signal())
    expect(result.texts[0]).toContain('本地知识库的回答')
    expect(parseSseDataFrames('event: message\ndata: {"a":1}\n\ndata: {"b":2}\n\n')).toEqual(['{"a":1}', '{"b":2}'])
  })
})

describe('McpHttpClient handshake fallback', () => {
  it('initializes once, sends the notification and forwards the session header', async () => {
    const server = await start({ requireInitialize: true, initializeRejection: 'rpc-error' })
    const result = await clientFor(server).callTool('query_knowledge', { query: '报销' }, signal())

    expect(result.isError).toBe(false)
    expect(server.requests.map((request) => request.body?.['method'])).toEqual([
      'tools/call',
      'initialize',
      'notifications/initialized',
      'tools/call',
    ])
    expect(server.requests[1]?.body?.['params']).toMatchObject({
      protocolVersion: DEFAULT_PROTOCOL_VERSION,
      capabilities: {},
      clientInfo: { name: 'dsh-whale-chan-assistant', version: '0.0.0-test' },
    })
    expect(server.requests[3]?.headers['mcp-session-id']).toBe('session-1')
  })

  it('initializes when the server answers HTTP 400 mentioning the session', async () => {
    const server = await start({ requireInitialize: true, initializeRejection: 'http-400' })
    const result = await clientFor(server).callTool('query_knowledge', { query: 'x' }, signal())
    expect(result.isError).toBe(false)
    expect(server.requests.some((request) => request.body?.['method'] === 'initialize')).toBe(true)
    expect(server.requests).toHaveLength(4)
  })

  it('does not handshake or retry a generic -32600 invalid request', async () => {
    const server = await start({ rpcError: { code: -32600, message: 'Invalid Request' } })
    await expect(clientFor(server).callTool('query_knowledge', {}, signal())).rejects.toMatchObject({
      reason: 'rpc_error',
      rpcCode: -32600,
    })
    expect(server.requests.map((request) => request.body?.['method'])).toEqual(['tools/call'])
  })

  it('does not retry an unauthorized request and keeps the secret out of the message', async () => {
    const server = await start({ auth: { header: 'x-api-key', value: 'the-right-key' } })
    const client = clientFor(server, { headers: { 'x-api-key': 'the-wrong-key' }, secrets: ['the-wrong-key'] })
    await expect(client.callTool('query_knowledge', {}, signal())).rejects.toMatchObject({
      reason: 'unauthorized',
      status: 401,
    })
    expect(server.requests).toHaveLength(1)
    try {
      await client.callTool('query_knowledge', {}, signal())
    } catch (error) {
      expect((error as McpError).message).not.toContain('the-wrong-key')
    }
  })

  it('sends configured header and bearer credentials', async () => {
    const header = await start({ auth: { header: 'x-api-key', value: 'secret-a' } })
    const first = await clientFor(header, { headers: { 'x-api-key': 'secret-a' } }).listTools(signal())
    expect(first.tools.length).toBeGreaterThan(0)

    const bearer = await start({ auth: { header: 'authorization', value: 'Bearer token-b' } })
    const second = await clientFor(bearer, { headers: { authorization: 'Bearer token-b' } }).listTools(signal())
    expect(second.tools.length).toBeGreaterThan(0)
  })
})

describe('McpHttpClient failures', () => {
  it('reports a timeout without a retry', async () => {
    const server = await start({ delayMs: 200 })
    await expect(clientFor(server, { timeoutMs: 30 }).callTool('query_knowledge', {}, signal())).rejects.toMatchObject({
      reason: 'timeout',
    })
    expect(server.requests).toHaveLength(1)
  })

  it('distinguishes caller cancellation from a timeout', async () => {
    const server = await start({ delayMs: 300 })
    const controller = new AbortController()
    const pending = clientFor(server, { timeoutMs: 5000 }).callTool('query_knowledge', {}, controller.signal)
    setTimeout(() => controller.abort(), 20)
    await expect(pending).rejects.toMatchObject({ reason: 'aborted' })
  })

  it('reports malformed JSON, an HTTP error and an oversized body', async () => {
    const invalid = await start({ invalidJson: true })
    await expect(clientFor(invalid).listTools(signal())).rejects.toMatchObject({ reason: 'invalid_response' })

    const broken = await start({ httpStatus: 500 })
    await expect(clientFor(broken).listTools(signal())).rejects.toMatchObject({ reason: 'http_error', status: 500 })

    const huge = await start({ oversized: true })
    await expect(
      clientFor(huge, { maxResponseBytes: 1024 }).callTool('query_knowledge', {}, signal()),
    ).rejects.toMatchObject({ reason: 'too_large' })
    expect(huge.requests).toHaveLength(1)
  })

  it('refuses a redirect instead of forwarding credentials to the target', async () => {
    const sink = await start()
    const source = await start({ redirectTo: sink.url })
    const client = clientFor(source, { headers: { 'x-api-key': 'secret-key' }, secrets: ['secret-key'] })
    try {
      await client.listTools(signal())
      throw new Error('expected the redirect to be refused')
    } catch (error) {
      expect(error).toBeInstanceOf(McpError)
      const failure = error as McpError
      expect(failure.reason).toBe('http_error')
      expect(failure.status).toBe(302)
      expect(failure.message).not.toContain(sink.url)
      expect(failure.message).not.toContain('secret-key')
    }
    expect(sink.requests).toHaveLength(0)
    expect(source.requests).toHaveLength(1)
  })

  it('reports an RPC error, redacting every configured secret', async () => {
    const server = await start({ rpcError: { code: -32000, message: 'bad key super-secret-value' } })
    try {
      await clientFor(server, { secrets: ['super-secret-value'] }).callTool('query_knowledge', {}, signal())
      throw new Error('expected the RPC error to be reported')
    } catch (error) {
      expect(error).toBeInstanceOf(McpError)
      const failure = error as McpError
      expect(failure.reason).toBe('rpc_error')
      expect(failure.rpcCode).toBe(-32000)
      expect(failure.message).toContain('[redacted]')
      expect(failure.message).not.toContain('super-secret-value')
    }
    expect(server.requests).toHaveLength(1)
  })

  it('returns a tool-level error instead of throwing or retrying', async () => {
    const server = await start({ toolIsError: true, requireInitialize: true })
    const result = await clientFor(server).callTool('query_knowledge', {}, signal())
    expect(result.isError).toBe(true)
    // The initialize requirement is the only retry this call may spend.
    expect(server.requests.filter((request) => request.body?.['method'] === 'tools/call')).toHaveLength(2)
  })

  it('extracts structured content when the server provides it', async () => {
    const server = await start({ structured: { answer: '结构化回答' } })
    const result = await clientFor(server).callTool('query_knowledge', {}, signal())
    expect(result.structured).toEqual({ answer: '结构化回答' })
  })
})
