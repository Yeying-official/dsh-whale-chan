/**
 * A minimal MCP client over HTTP JSON-RPC 2.0.
 *
 * One instance serves one query or one probe of one configured server, so there
 * is no connection pool, no background task and no logging. The client only
 * does what the reply path needs: `tools/list` for a health probe and
 * `tools/call` for a knowledge query.
 *
 * Two behaviours make it safe to call from a reply:
 *
 * - **It never retries a possibly executed tool call.** The only second attempt
 *   is the MCP handshake: when a server answers that the session is not
 *   initialized, the client runs `initialize` once, best-effort sends
 *   `notifications/initialized`, forwards the returned `Mcp-Session-Id` and
 *   retries the original request exactly once. A timeout, a 401/403, an
 *   invalid response and a tool-level error are never retried.
 * - **It never leaks what it saw.** The response body is bounded, a configured
 *   secret is replaced with `[redacted]`, and a `McpError` message never
 *   contains request or response bodies, headers or the configured URL.
 */
import { PLUGIN_NAME, PLUGIN_VERSION } from '../shared/limits.ts'

/** Default protocol revision this client announces. */
export const DEFAULT_PROTOCOL_VERSION = '2025-06-18' as const

/** Default ceiling for one response body. */
export const DEFAULT_MAX_RESPONSE_BYTES = 512 * 1024

/** Default client identity this client announces. */
export const DEFAULT_CLIENT_NAME = PLUGIN_NAME

/** Stable failure families; callers map them to their own wire vocabulary. */
export type McpErrorReason =
  | 'timeout'
  | 'aborted'
  | 'unauthorized'
  | 'http_error'
  | 'invalid_response'
  | 'rpc_error'
  | 'tool_error'
  | 'too_large'
  | 'network'

/** A typed MCP failure. `message` is safe to show a person. */
export class McpError extends Error {
  readonly reason: McpErrorReason
  readonly status?: number
  readonly rpcCode?: number
  /**
   * Lowercased server-provided hint used only to decide whether the initialize
   * fallback applies. It is never shown to a caller.
   */
  readonly hint?: string

  constructor(
    reason: McpErrorReason,
    message: string,
    options: {
      readonly status?: number
      readonly rpcCode?: number
      readonly hint?: string
      readonly cause?: unknown
    } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause })
    this.name = 'McpError'
    this.reason = reason
    if (options.status !== undefined) this.status = options.status
    if (options.rpcCode !== undefined) this.rpcCode = options.rpcCode
    if (options.hint !== undefined) this.hint = options.hint
  }
}

/** One tool a server lists; only the fields the probe reports are kept. */
export interface McpToolInfo {
  readonly name: string
  readonly description?: string
}

export interface McpListToolsResult {
  readonly tools: readonly McpToolInfo[]
  readonly serverInfo?: unknown
}

export interface McpToolCallResult {
  readonly texts: readonly string[]
  readonly structured?: unknown
  readonly isError: boolean
}

export interface McpHttpClientOptions {
  /** Absolute http(s) URL of the MCP endpoint. */
  readonly url: string
  /** Configured auth headers, copied as-is. */
  readonly headers: Record<string, string>
  /** Wall-clock budget for one request, including the response body. */
  readonly timeoutMs: number
  readonly clientVersion: string
  readonly fetchImpl?: typeof fetch
  readonly maxResponseBytes?: number
  readonly protocolVersion?: string
  readonly clientName?: string
  /** Values replaced with `[redacted]` in every message this client raises. */
  readonly secrets?: readonly string[]
}

interface LinkedSignal {
  readonly signal: AbortSignal
  timedOut(): boolean
  cleanup(): void
}

interface ExchangeResult {
  readonly result: unknown
  readonly sessionId?: string
}

/** One JSON-RPC request as it is sent and matched on the way back. */
interface RpcRequest {
  readonly id: number
  readonly method: string
  readonly params?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Collapse one message to a single clipped line; diagnostics only. */
function clipMessage(text: string, limit = 200): string {
  const flat = text.replace(/\s+/gu, ' ').trim()
  const points = [...flat]
  return points.length <= limit ? flat : `${points.slice(0, limit - 1).join('')}…`
}

/** Replace every configured secret; an empty secret is ignored. */
function redact(text: string, secrets: readonly string[] | undefined): string {
  let value = text
  for (const secret of secrets ?? []) {
    if (secret.length === 0) continue
    value = value.split(secret).join('[redacted]')
  }
  return value
}

/**
 * Split a `text/event-stream` body into its `data:` payloads.
 *
 * A frame may carry several `data:` lines, which are joined with a newline as
 * the SSE specification requires. Comment lines and blank keep-alives are
 * dropped. The client parses each payload as JSON-RPC and matches the request
 * id, so an endpoint that sends priming events first still works.
 */
export function parseSseDataFrames(body: string): string[] {
  const frames: string[] = []
  let data: string[] = []
  const flush = (): void => {
    if (data.length > 0) {
      frames.push(data.join('\n'))
      data = []
    }
  }
  for (const line of body.split(/\r?\n/u)) {
    if (line === '') {
      flush()
      continue
    }
    if (line.startsWith(':')) continue
    const match = /^data:\s?(.*)$/u.exec(line)
    if (match) data.push(match[1] ?? '')
  }
  flush()
  return frames
}

/** Whether an error means "run the initialize handshake and try once more". */
export function needsInitialize(error: McpError): boolean {
  // Only the explicit "session is not initialized" answer may trigger the
  // handshake. A generic invalid request (-32600) is a real protocol error: a
  // tools/call retried under it could execute the tool a second time.
  if (error.rpcCode === -32002) return true
  if (error.status === 400 || error.status === 404 || error.status === 405) {
    return /initialize|session/u.test(error.hint ?? '')
  }
  return false
}

export class McpHttpClient {
  private readonly url: string
  private readonly headers: Record<string, string>
  private readonly timeoutMs: number
  private readonly fetchImpl: typeof fetch
  private readonly maxResponseBytes: number
  private readonly protocolVersion: string
  private readonly clientName: string
  private readonly clientVersion: string
  private readonly secrets: readonly string[]
  private nextRequestId = 1
  private sessionId: string | undefined
  private initialized = false
  private serverInfo: unknown

  constructor(options: McpHttpClientOptions) {
    this.url = options.url
    this.headers = options.headers
    this.timeoutMs = options.timeoutMs
    this.fetchImpl = options.fetchImpl ?? fetch
    this.maxResponseBytes = options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES
    this.protocolVersion = options.protocolVersion ?? DEFAULT_PROTOCOL_VERSION
    this.clientName = options.clientName ?? DEFAULT_CLIENT_NAME
    this.clientVersion = options.clientVersion
    this.secrets = options.secrets ?? []
    if (!Number.isFinite(this.timeoutMs) || this.timeoutMs <= 0) {
      throw new Error('McpHttpClient needs a positive timeout')
    }
  }

  /** Ask the server for its tool inventory. */
  async listTools(signal: AbortSignal): Promise<McpListToolsResult> {
    const { result } = await this.callWithHandshake('tools/list', {}, signal)
    if (!isRecord(result) || !Array.isArray(result['tools'])) {
      throw new McpError('invalid_response', 'The MCP server did not return a tool list')
    }
    const tools: McpToolInfo[] = []
    for (const item of result['tools']) {
      if (!isRecord(item) || typeof item['name'] !== 'string' || item['name'].trim().length === 0) continue
      tools.push({
        name: item['name'],
        ...(typeof item['description'] === 'string' ? { description: item['description'] } : {}),
      })
    }
    const serverInfo = isRecord(result['serverInfo']) ? result['serverInfo'] : this.serverInfo
    return { tools, ...(serverInfo === undefined ? {} : { serverInfo }) }
  }

  /** Call one tool once (plus at most one handshake retry) and extract its text. */
  async callTool(name: string, args: Record<string, unknown>, signal: AbortSignal): Promise<McpToolCallResult> {
    if (name.trim().length === 0) throw new McpError('tool_error', 'A tool name is required')
    const { result } = await this.callWithHandshake('tools/call', { name, arguments: args }, signal)
    if (!isRecord(result)) throw new McpError('invalid_response', 'The MCP server did not return a tool result')
    const texts: string[] = []
    const content = result['content']
    if (Array.isArray(content)) {
      for (const item of content) {
        if (isRecord(item) && item['type'] === 'text' && typeof item['text'] === 'string') texts.push(item['text'])
      }
    }
    return {
      texts,
      ...(result['structuredContent'] === undefined ? {} : { structured: result['structuredContent'] }),
      isError: result['isError'] === true,
    }
  }

  /**
   * Send one request, falling back to the MCP handshake exactly once.
   *
   * A direct call is the normal path: most servers accept `tools/call` against
   * a stateless endpoint. Only the two protocol-level "not initialized" shapes
   * trigger the fallback, and the retried request is forwarded with the session
   * header the server returned.
   */
  private async callWithHandshake(method: string, params: unknown, signal: AbortSignal): Promise<ExchangeResult> {
    try {
      return await this.exchange({ id: this.nextRequestId++, method, params }, signal)
    } catch (error) {
      if (!(error instanceof McpError) || this.initialized || !needsInitialize(error)) throw error
      await this.initialize(signal)
      if (signal.aborted) throw new McpError('aborted', 'The MCP request was cancelled')
      return await this.exchange({ id: this.nextRequestId++, method, params }, signal)
    }
  }

  /** Run `initialize` once, remember the session id and send the notification. */
  private async initialize(signal: AbortSignal): Promise<void> {
    const outcome = await this.exchange(
      {
        id: this.nextRequestId++,
        method: 'initialize',
        params: {
          protocolVersion: this.protocolVersion,
          capabilities: {},
          clientInfo: { name: this.clientName, version: this.clientVersion },
        },
      },
      signal,
    )
    this.initialized = true
    if (outcome.sessionId !== undefined) this.sessionId = outcome.sessionId
    this.serverInfo = isRecord(outcome.result) ? outcome.result['serverInfo'] : undefined
    await this.sendNotification('notifications/initialized', signal)
  }

  /** Best-effort notification: a failure here never fails the request that follows. */
  private async sendNotification(method: string, signal: AbortSignal): Promise<void> {
    const linked = this.link(signal)
    try {
      const response = await this.dispatch({ jsonrpc: '2.0', method }, linked)
      // Drain the body so the socket can be reused; the content is irrelevant.
      try {
        await response.arrayBuffer()
      } catch {
        // Ignored: the notification has no meaningful answer.
      }
    } catch {
      // A notification is advisory; the retried request decides the outcome.
    } finally {
      linked.cleanup()
    }
  }

  /** One JSON-RPC request/response round trip under the shared deadline. */
  private async exchange(request: RpcRequest, signal: AbortSignal): Promise<ExchangeResult> {
    const linked = this.link(signal)
    try {
      const response = await this.dispatch(
        {
          jsonrpc: '2.0',
          id: request.id,
          method: request.method,
          ...(request.params === undefined ? {} : { params: request.params }),
        },
        linked,
      )
      const sessionId = response.headers.get('mcp-session-id') ?? undefined
      if (response.status >= 300 && response.status < 400) {
        // A redirect is refused rather than followed: the configured auth header
        // is not safe to forward to a target the owner did not configure.
        await this.discard(response)
        throw new McpError('http_error', 'The MCP server answered with a redirect; redirects are not followed', {
          status: response.status,
        })
      }
      if (response.status === 401 || response.status === 403) {
        await this.discard(response)
        throw new McpError('unauthorized', 'The MCP server rejected the configured credentials', {
          status: response.status,
        })
      }
      if (!response.ok) {
        const hint = await this.readHint(response, linked)
        throw new McpError('http_error', `The MCP server answered HTTP ${response.status}`, {
          status: response.status,
          ...(hint === undefined ? {} : { hint }),
        })
      }
      const body = await this.readBody(response, linked)
      const message = this.findMessage(body, response.headers.get('content-type') ?? '', request.id)
      return { ...this.decodeMessage(message), ...(sessionId === undefined ? {} : { sessionId }) }
    } finally {
      linked.cleanup()
    }
  }

  /** POST one JSON-RPC envelope and map a transport failure to `McpError`. */
  private async dispatch(payload: unknown, linked: LinkedSignal): Promise<Response> {
    try {
      return await this.fetchImpl(this.url, {
        method: 'POST',
        headers: this.requestHeaders(),
        body: JSON.stringify(payload),
        // Never follow a redirect: the configured auth header would otherwise be
        // forwarded to the redirect target, which may be another origin.
        redirect: 'manual',
        signal: linked.signal,
      })
    } catch (error) {
      if (linked.signal.aborted) {
        throw linked.timedOut()
          ? new McpError('timeout', 'The MCP request timed out', { cause: error })
          : new McpError('aborted', 'The MCP request was cancelled', { cause: error })
      }
      throw new McpError('network', 'The MCP server could not be reached', { cause: error })
    }
  }

  /** Headers every request carries; the session header wins over a configured one. */
  private requestHeaders(): Record<string, string> {
    return {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...this.headers,
      ...(this.sessionId === undefined ? {} : { 'Mcp-Session-Id': this.sessionId }),
    }
  }

  /**
   * Link the caller signal with a private deadline.
   *
   * The private controller is what aborts the fetch, so a timeout and a caller
   * cancellation stay distinguishable; cleanup always clears the timer and the
   * external listener.
   */
  private link(signal: AbortSignal): LinkedSignal {
    const controller = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, this.timeoutMs)
    timer.unref?.()
    const onAbort = (): void => {
      controller.abort()
    }
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onAbort, { once: true })
    return {
      signal: controller.signal,
      timedOut: () => timedOut,
      cleanup: () => {
        clearTimeout(timer)
        signal.removeEventListener('abort', onAbort)
      },
    }
  }

  /** Release a response whose body is deliberately not read. */
  private async discard(response: Response): Promise<void> {
    try {
      await response.body?.cancel()
    } catch {
      // The body is already closed or was never exposed.
    }
  }

  /** Read the response body under `maxResponseBytes`, never past the ceiling. */
  private async readBody(response: Response, linked: LinkedSignal): Promise<string> {
    const body = response.body
    if (body === null || typeof body.getReader !== 'function') {
      const text = await response.text().catch(() => {
        throw this.readFailure(linked)
      })
      if (Buffer.byteLength(text, 'utf8') > this.maxResponseBytes) {
        throw new McpError('too_large', 'The MCP response is larger than the configured limit')
      }
      return text
    }
    const reader = body.getReader()
    const chunks: Uint8Array[] = []
    let total = 0
    try {
      for (;;) {
        const next = await reader.read()
        if (next.done) break
        const chunk = next.value
        if (chunk === undefined) continue
        total += chunk.byteLength
        if (total > this.maxResponseBytes) {
          try {
            await reader.cancel()
          } catch {
            // The response is already being discarded.
          }
          throw new McpError('too_large', 'The MCP response is larger than the configured limit')
        }
        chunks.push(chunk)
      }
    } catch (error) {
      if (error instanceof McpError) throw error
      throw this.readFailure(linked, error)
    } finally {
      reader.releaseLock()
    }
    return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString('utf8')
  }

  /** Read at most one bounded diagnostics chunk of an error response. */
  private async readHint(response: Response, linked: LinkedSignal): Promise<string | undefined> {
    try {
      const text = await this.readBody(response, linked)
      return redact(clipMessage(text, 500), this.secrets).toLowerCase()
    } catch {
      return undefined
    }
  }

  private readFailure(linked: LinkedSignal, cause?: unknown): McpError {
    if (linked.signal.aborted) {
      return linked.timedOut()
        ? new McpError('timeout', 'The MCP request timed out', { cause })
        : new McpError('aborted', 'The MCP request was cancelled', { cause })
    }
    return new McpError('invalid_response', 'The MCP response could not be read', { cause })
  }

  /**
   * Decode a response body into JSON-RPC messages.
   *
   * A batch response is an array; a streamed response is one `data:` frame per
   * message, and a leading priming frame is tolerated because only the message
   * carrying the request id is used.
   */
  private findMessage(body: string, contentType: string, id: number): Record<string, unknown> {
    const trimmed = body.trim()
    if (trimmed.length === 0) throw new McpError('invalid_response', 'The MCP server returned an empty response')
    const streamed = contentType.toLowerCase().includes('text/event-stream') || /(?:^|\n)data:/u.test(trimmed)
    let messages: unknown[]
    if (streamed) {
      messages = parseSseDataFrames(trimmed).map((frame) => {
        try {
          return JSON.parse(frame) as unknown
        } catch {
          return undefined
        }
      })
    } else {
      let parsed: unknown
      try {
        parsed = JSON.parse(trimmed) as unknown
      } catch {
        throw new McpError('invalid_response', 'The MCP server returned malformed JSON')
      }
      messages = Array.isArray(parsed) ? parsed : [parsed]
    }
    for (const message of messages) {
      if (!isRecord(message)) continue
      if (String(message['id']) !== String(id)) continue
      return message
    }
    throw new McpError('invalid_response', 'The MCP response did not match the request')
  }

  /** Turn one matched JSON-RPC message into a result or a typed RPC failure. */
  private decodeMessage(message: Record<string, unknown>): ExchangeResult {
    const error = message['error']
    if (isRecord(error)) {
      const messageText = redact(typeof error['message'] === 'string' ? error['message'] : '', this.secrets)
      const suffix = messageText.length > 0 ? `: ${clipMessage(messageText)}` : ''
      throw new McpError('rpc_error', `The MCP server returned an error${suffix}`, {
        ...(typeof error['code'] === 'number' ? { rpcCode: error['code'] } : {}),
        ...(messageText.length > 0 ? { hint: messageText.toLowerCase() } : {}),
      })
    }
    if (!Object.hasOwn(message, 'result')) {
      throw new McpError('invalid_response', 'The MCP server returned an unexpected message')
    }
    return { result: message['result'] }
  }
}
