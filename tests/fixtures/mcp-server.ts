/**
 * A local fake MCP server for the knowledge tests.
 *
 * It is a real `node:http` server on a loopback port, so the client exercises its
 * actual fetch, streaming, timeout and handshake paths. Every request is
 * recorded, and each behaviour the client must survive (SSE, an initialize
 * requirement, authentication, a delay, an RPC error, an oversized response) is
 * switchable while the test runs.
 */
import { createServer, type IncomingHttpHeaders, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

export interface RecordedMcpRequest {
  readonly method: string
  readonly headers: IncomingHttpHeaders
  readonly body: Record<string, unknown> | undefined
  readonly raw: string
}

export interface FakeMcpServerOptions {
  /** `json` answers one JSON document; `sse` streams one `data:` frame (plus priming frames). */
  transport: 'json' | 'sse'
  /** Refuse every request except `initialize` until the session header is seen. */
  requireInitialize: boolean
  /** How the refusal is shaped. */
  initializeRejection: 'rpc-error' | 'http-400'
  /** Required auth header, checked on every request. */
  auth: { header: string; value: string } | undefined
  /** Delay before answering, in milliseconds. */
  delayMs: number
  /** JSON-RPC error for `tools/call`. */
  rpcError: { code: number; message: string } | undefined
  /** JSON-RPC error for `tools/list`. */
  listError: { code: number; message: string } | undefined
  /** Return an HTTP status instead of a JSON-RPC message. */
  httpStatus: number | undefined
  /** Answer every request with a 302 to this URL, recording that it was reached. */
  redirectTo: string | undefined
  /** Return bytes that are not JSON at all. */
  invalidJson: boolean
  /** Return a tool result whose text is far larger than a small client budget. */
  oversized: boolean
  /** Text content of a successful `tools/call`. */
  toolText: string
  /** `structuredContent` of a successful `tools/call`. */
  structured: unknown
  /** Whether `tools/call` reports `isError: true`. */
  toolIsError: boolean
  /** Tool inventory reported by `tools/list`. */
  tools: readonly { name: string; description?: string }[]
  /** Session id the server returns from `initialize` and expects afterwards. */
  sessionId: string
  /** Number of leading SSE frames carrying an unrelated request id. */
  ssePrimingFrames: number
}

export interface FakeMcpServer {
  readonly url: string
  readonly requests: RecordedMcpRequest[]
  /** Mutable behaviour; a test may change it between calls. */
  readonly options: FakeMcpServerOptions
  close(): Promise<void>
}

const DEFAULTS: FakeMcpServerOptions = {
  transport: 'json',
  requireInitialize: false,
  initializeRejection: 'rpc-error',
  auth: undefined,
  delayMs: 0,
  rpcError: undefined,
  listError: undefined,
  httpStatus: undefined,
  redirectTo: undefined,
  invalidJson: false,
  oversized: false,
  toolText: '{"answer":"本地知识库的回答"}',
  structured: undefined,
  toolIsError: false,
  tools: [{ name: 'query_knowledge', description: 'Query the local corpus' }, { name: 'other_tool' }],
  sessionId: 'session-1',
  ssePrimingFrames: 0,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function rpcError(id: unknown, code: number, message: string): Record<string, unknown> {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } }
}

function rpcResult(id: unknown, result: unknown): Record<string, unknown> {
  return { jsonrpc: '2.0', id: id ?? null, result }
}

/** Start one fake server; the caller must `close()` it. */
export async function fakeMcpServer(overrides: Partial<FakeMcpServerOptions> = {}): Promise<FakeMcpServer> {
  const options: FakeMcpServerOptions = { ...DEFAULTS, ...overrides }
  const requests: RecordedMcpRequest[] = []
  const timers = new Set<ReturnType<typeof setTimeout>>()
  let closed = false
  let server: Server | undefined

  const sleep = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      if (ms <= 0) {
        resolve()
        return
      }
      const timer = setTimeout(() => {
        timers.delete(timer)
        resolve()
      }, ms)
      timers.add(timer)
    })

  const send = (
    response: ServerResponse,
    message: Record<string, unknown> | undefined,
    extraHeaders: Record<string, string> = {},
  ): void => {
    if (closed || response.writableEnded) return
    if (message === undefined) {
      response.writeHead(202, extraHeaders)
      response.end()
      return
    }
    const payload = JSON.stringify(message)
    if (options.transport === 'sse') {
      response.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', ...extraHeaders })
      for (let index = 0; index < options.ssePrimingFrames; index += 1) {
        response.write(`event: message\ndata: ${JSON.stringify(rpcResult(9000 + index, { priming: true }))}\n\n`)
      }
      response.end(`event: message\ndata: ${payload}\n\n`)
      return
    }
    const body = options.oversized
      ? JSON.stringify(rpcResult(message['id'], { content: [{ type: 'text', text: 'x'.repeat(600 * 1024) }] }))
      : payload
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', ...extraHeaders })
    response.end(body)
  }

  const handler = async (request: import('node:http').IncomingMessage, response: ServerResponse): Promise<void> => {
    let size = 0
    const chunks: Buffer[] = []
    for await (const chunk of request) {
      const bytes = Buffer.from(chunk)
      size += bytes.length
      if (size > 2 * 1024 * 1024) break
      chunks.push(bytes)
    }
    const raw = Buffer.concat(chunks).toString('utf8')
    let body: Record<string, unknown> | undefined
    try {
      const parsed: unknown = JSON.parse(raw)
      if (isRecord(parsed)) body = parsed
    } catch {
      body = undefined
    }
    requests.push({ method: request.method ?? '', headers: request.headers, body, raw })

    await sleep(options.delayMs)
    if (closed) return

    if (options.redirectTo !== undefined) {
      response.writeHead(302, { location: options.redirectTo, 'content-type': 'text/plain' })
      response.end('redirect')
      return
    }

    if (options.auth !== undefined) {
      const seen = request.headers[options.auth.header.toLowerCase()]
      if (seen !== options.auth.value) {
        response.writeHead(401, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ error: 'unauthorized' }))
        return
      }
    }

    if (options.invalidJson) {
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end('this is not json')
      return
    }

    if (options.httpStatus !== undefined) {
      response.writeHead(options.httpStatus, { 'content-type': 'application/json' })
      response.end(
        JSON.stringify(rpcError(body?.['id'], -32000, 'Initialize required: missing session for this request')),
      )
      return
    }

    const id = body?.['id']
    const method = typeof body?.['method'] === 'string' ? body['method'] : ''
    const initialized = request.headers['mcp-session-id'] === options.sessionId

    if (method === 'initialize') {
      send(
        response,
        rpcResult(id, {
          protocolVersion: '2025-06-18',
          capabilities: {},
          serverInfo: { name: 'fake-knowledge', version: '1.0.0' },
        }),
        { 'Mcp-Session-Id': options.sessionId },
      )
      return
    }

    if (method === 'notifications/initialized') {
      send(response, undefined)
      return
    }

    if (options.requireInitialize && !initialized && method !== 'notifications/initialized') {
      if (options.initializeRejection === 'http-400') {
        response.writeHead(400, { 'content-type': 'application/json' })
        response.end(JSON.stringify(rpcError(id, -32000, 'Bad Request: initialize the session first')))
        return
      }
      send(response, rpcError(id, -32002, 'Initialize required'))
      return
    }

    if (method === 'tools/list') {
      if (options.listError !== undefined) {
        send(response, rpcError(id, options.listError.code, options.listError.message))
        return
      }
      send(response, rpcResult(id, { tools: options.tools }))
      return
    }

    if (method === 'tools/call') {
      if (options.rpcError !== undefined) {
        send(response, rpcError(id, options.rpcError.code, options.rpcError.message))
        return
      }
      send(
        response,
        rpcResult(id, {
          content: [{ type: 'text', text: options.toolText }],
          ...(options.structured === undefined ? {} : { structuredContent: options.structured }),
          ...(options.toolIsError ? { isError: true } : {}),
        }),
      )
      return
    }

    send(response, rpcError(id, -32601, `Unknown method ${method}`))
  }

  server = createServer((request, response) => {
    void handler(request, response).catch(() => {
      if (!response.writableEnded) {
        response.writeHead(500, { 'content-type': 'application/json' })
        response.end('{"error":"fake server failure"}')
      }
    })
  })
  await new Promise<void>((resolveListen, reject) => {
    server?.once('error', reject)
    server?.listen(0, '127.0.0.1', () => {
      server?.off('error', reject)
      resolveListen()
    })
  })
  const port = (server.address() as AddressInfo).port
  return {
    url: `http://127.0.0.1:${port}/mcp`,
    requests,
    options,
    async close() {
      if (closed) return
      closed = true
      for (const timer of timers) clearTimeout(timer)
      timers.clear()
      server?.closeAllConnections()
      await new Promise<void>((resolveClose) => server?.close(() => resolveClose()))
    },
  }
}
