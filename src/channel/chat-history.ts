/**
 * Read-only target-conversation history.
 *
 * The review inbox must show the target conversation's real recent readable
 * messages, not a reconstruction from the local database: one local
 * `thread_key` can cover several DWS `conversation_id`s and the local rows may
 * lag the service. Groups are read with `--group <openConversationId>`; direct
 * messages are read by their peer (`--open-dingtalk-id` or `--user`), never by
 * `--group`. The command is strictly bounded and fails closed on partial,
 * malformed or mismatched responses instead of fabricating or falling back to
 * local history. Legal non-displayable rows (media/system messages whose text
 * is null or blank) are skipped while readable strings keep their DWS order.
 */
import type { Settings } from '../shared/settings.ts'
import { ChannelError } from './errors.ts'
import { redact, truncate } from './log.ts'
import { createRunner, shortStderr } from './process.ts'
import { parsePeerAddress, withProfile } from './targets.ts'
import type { CommandResult, CommandRunner, ChatHistoryMessage, ChatHistoryTarget } from './types.ts'

/** Default number of latest readable messages returned to a caller. */
export const CHAT_HISTORY_DEFAULT_LIMIT = 5
/** Largest explicit limit accepted by the channel helper. */
export const CHAT_HISTORY_MAX_LIMIT = 50
/** Hard timeout for one read-only history command. */
export const CHAT_HISTORY_TIMEOUT_MS = 4_000

export interface ChatHistoryIo {
  readonly runner?: CommandRunner
  readonly timeoutMs?: number
}

interface ParsedHistoryMessage {
  readonly id: string
  readonly conversationId: string
  readonly senderId: string
  readonly senderName: string
  readonly text: string
  readonly at: string
  readonly atMs: number
  /** Position in the raw DWS `desc` array; larger means older within one second. */
  readonly ordinal: number
  readonly outgoing: boolean
}

interface ResolvedGroupTarget {
  readonly kind: 'group'
  readonly conversationId: string
}

interface ResolvedDmTarget {
  readonly kind: 'dm'
  readonly peer: string
  readonly address: ReturnType<typeof parsePeerAddress>
  readonly conversationId?: string
}

type ResolvedHistoryTarget = ResolvedGroupTarget | ResolvedDmTarget

const LOCAL_TIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?$/
const ZONED_TIME = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:?\d{2})$/i
const SENDER_NAME_FIELDS = ['name', 'nick', 'nickname', 'nickName', 'displayName', 'userName'] as const
const SENDER_ID_FIELDS = ['userId', 'openDingTalkId', 'staffId', 'id'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function outputError(message: string): ChannelError {
  return new ChannelError('dws-output', message)
}

function firstNonEmptyString(record: Record<string, unknown>, fields: readonly string[]): string | undefined {
  for (const field of fields) {
    const value = record[field]
    if (typeof value === 'string' && value.trim() !== '') return value
  }
  return undefined
}

/**
 * Parse a DWS `createTime`.
 *
 * Supported shapes are the observed local wall-clock string
 * (`YYYY-MM-DD HH:mm:ss`, interpreted in this host's local time), explicitly
 * zoned ISO strings, numeric epoch seconds/milliseconds, and digits-only epoch
 * strings. Calendar overflow such as `2026-02-31` is rejected in both string
 * branches, and every path returns a canonical UTC ISO instant.
 */
export function parseChatHistoryTime(value: unknown): string | undefined {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return undefined
    const millis = value < 1e11 ? value * 1_000 : value
    const date = new Date(millis)
    return Number.isFinite(date.getTime()) ? date.toISOString() : undefined
  }
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  const match = LOCAL_TIME.exec(trimmed)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    const hour = Number(match[4])
    const minute = Number(match[5])
    const second = Number(match[6])
    const millis = Number((match[7] ?? '').padEnd(3, '0') || '0')
    const date = new Date(year, month - 1, day, hour, minute, second, millis)
    if (year < 100) date.setFullYear(year)
    if (
      !Number.isFinite(date.getTime()) ||
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day ||
      date.getHours() !== hour ||
      date.getMinutes() !== minute ||
      date.getSeconds() !== second ||
      date.getMilliseconds() !== millis
    ) {
      return undefined
    }
    return date.toISOString()
  }
  const zoned = ZONED_TIME.exec(trimmed)
  if (zoned) {
    const year = Number(zoned[1])
    const month = Number(zoned[2])
    const day = Number(zoned[3])
    const hour = Number(zoned[4])
    const minute = Number(zoned[5])
    const second = Number(zoned[6])
    const millis = Number((zoned[7] ?? '').padEnd(3, '0') || '0')
    const zone = (zoned[8] ?? '').toUpperCase()
    const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second, millis))
    if (year < 100) check.setUTCFullYear(year)
    if (
      !Number.isFinite(check.getTime()) ||
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month - 1 ||
      check.getUTCDate() !== day ||
      check.getUTCHours() !== hour ||
      check.getUTCMinutes() !== minute ||
      check.getUTCSeconds() !== second ||
      check.getUTCMilliseconds() !== millis
    ) {
      return undefined
    }
    if (zone !== 'Z') {
      const offset = zone.slice(1).replace(':', '')
      if (Number(offset.slice(0, 2)) > 23 || Number(offset.slice(2, 4)) > 59) return undefined
    }
    const parsed = Date.parse(trimmed)
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : undefined
  }
  if (/^\d+$/.test(trimmed)) {
    const numeric = Number(trimmed)
    if (!Number.isFinite(numeric)) return undefined
    const millis = trimmed.length <= 10 ? numeric * 1_000 : numeric
    const date = new Date(millis)
    return Number.isFinite(date.getTime()) ? date.toISOString() : undefined
  }
  return undefined
}

function requestedLimit(limit: number | undefined): number {
  if (limit === undefined) return CHAT_HISTORY_DEFAULT_LIMIT
  if (!Number.isInteger(limit) || limit < 1 || limit > CHAT_HISTORY_MAX_LIMIT) {
    throw new ChannelError('invalid-target', `history limit must be an integer between 1 and ${CHAT_HISTORY_MAX_LIMIT}`)
  }
  return limit
}

function normalizeTarget(target: unknown): ResolvedHistoryTarget {
  if (!isRecord(target)) throw new ChannelError('invalid-target', 'history target is missing')
  if (target['kind'] === 'group') {
    const conversationId = typeof target['conversationId'] === 'string' ? target['conversationId'].trim() : ''
    if (conversationId === '') {
      throw new ChannelError('invalid-target', 'history group target has no conversation id')
    }
    if (conversationId.startsWith('-')) {
      throw new ChannelError('invalid-target', 'history group conversation id must not start with a dash')
    }
    return { kind: 'group', conversationId }
  }
  if (target['kind'] === 'dm') {
    const peer = typeof target['peer'] === 'string' ? target['peer'].trim() : ''
    if (peer === '') throw new ChannelError('invalid-target', 'history dm target has no peer')
    if (peer.startsWith('-')) throw new ChannelError('invalid-target', 'history dm peer must not start with a dash')
    const address = parsePeerAddress(peer)
    if (address.value.startsWith('-')) {
      throw new ChannelError('invalid-target', 'history dm peer must not start with a dash')
    }
    const conversationId = typeof target['conversationId'] === 'string' ? target['conversationId'].trim() : ''
    return {
      kind: 'dm',
      peer,
      address,
      ...(conversationId === '' ? {} : { conversationId }),
    }
  }
  throw new ChannelError('invalid-target', 'history target kind must be group or dm')
}

/** Build the exact read-only argv for one typed target. */
export function buildChatHistoryArgs(target: ChatHistoryTarget, limit: number, settings: Settings): string[] {
  const resolved = normalizeTarget(target)
  const wanted = requestedLimit(limit)
  // Ask for a wider desc page so legal media/system rows without readable text
  // do not starve the latest readable window; bounded to protect the 1 MiB cap.
  const fetchLimit = Math.min(100, Math.max(50, wanted * 10))
  const args = ['chat', '+chat-messages']
  if (resolved.kind === 'group') {
    args.push('--group', resolved.conversationId)
  } else {
    args.push(resolved.address.flag, resolved.address.value)
  }
  args.push('--limit', String(fetchLimit), '--order', 'desc', '--no-reactions', '--format', 'json')
  return withProfile(args, settings)
}

function parseJsonOutput(result: CommandResult): unknown {
  const text = result.stdout.trim()
  if (text === '') throw outputError('dws chat +chat-messages returned no output')
  try {
    return JSON.parse(text) as unknown
  } catch {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(text.slice(start, end + 1)) as unknown
      } catch {
        // fall through to the typed error
      }
    }
    throw outputError('dws chat +chat-messages returned output that is not JSON')
  }
}

function isOutgoingFlag(value: unknown): boolean {
  if (value === true || value === 1) return true
  if (typeof value !== 'string') return false
  const normalized = value.trim().toLowerCase()
  return normalized !== '' && normalized !== 'false' && normalized !== '0' && normalized !== 'no'
}

/**
 * Validate and decode one `chat +chat-messages` JSON payload.
 *
 * Structural damage (`messages` not an array, wrong/mixed conversation,
 * missing messageId, unparseable createTime, partial/truncated/failed flags,
 * non-string non-null text) rejects the whole response. Legal rows with null,
 * missing, empty or whitespace-only text are skipped so media/system messages
 * in an active conversation do not disable its entire readable history.
 */
export function parseChatHistoryPayload(payload: unknown, target: ChatHistoryTarget): ChatHistoryMessage[] {
  const resolved = normalizeTarget(target)
  if (!isRecord(payload)) throw outputError('history payload is not a JSON object')
  const rawMessages = payload['messages']
  if (!Array.isArray(rawMessages)) throw outputError('history payload has no messages array')
  if (payload['partial'] === true || payload['truncated'] === true) {
    throw outputError('history payload is partial or truncated')
  }
  const failedCount = payload['failedCount']
  if (failedCount !== undefined && failedCount !== null && failedCount !== 0) {
    throw outputError('history payload reports failed reads')
  }
  const failures = payload['failures']
  if (failures !== undefined && failures !== null && (!Array.isArray(failures) || failures.length > 0)) {
    throw outputError('history payload reports failures')
  }

  let responseConversationId: string | undefined
  const parsed: ParsedHistoryMessage[] = []
  for (let ordinal = 0; ordinal < rawMessages.length; ordinal += 1) {
    const item = rawMessages[ordinal] as unknown
    if (!isRecord(item)) throw outputError('history payload contains a malformed message')
    const rawConversationId = item['conversationId']
    if (typeof rawConversationId !== 'string' || rawConversationId.trim() === '') {
      throw outputError('history message has no conversationId')
    }
    if (resolved.kind === 'group') {
      if (rawConversationId !== resolved.conversationId) {
        throw outputError('history payload contains a message for another conversation')
      }
    } else {
      if (responseConversationId === undefined) responseConversationId = rawConversationId
      else if (rawConversationId !== responseConversationId) {
        throw outputError('history payload mixes messages from different direct conversations')
      }
    }
    const messageId = item['messageId']
    if (typeof messageId !== 'string' || messageId.trim() === '') {
      throw outputError('history message has no messageId')
    }
    const at = parseChatHistoryTime(item['createTime'])
    if (at === undefined) throw outputError('history message has no parseable createTime')

    // Legal rows without readable text are skipped, after the structural
    // checks above so a corrupt id/time is never hidden behind an empty body.
    const rawText = item['text']
    if (rawText === null || rawText === undefined) continue
    if (typeof rawText !== 'string') throw outputError('history message text is not a string or null')
    if (rawText.trim() === '') continue

    const outgoing = isOutgoingFlag(item['messageAiSendFlag'])
    let senderId = ''
    let senderName = ''
    const rawSender = item['sender']
    const senderRecord = isRecord(rawSender) ? rawSender : undefined
    const topSenderId =
      typeof item['senderId'] === 'string' && item['senderId'].trim() !== '' ? item['senderId'] : undefined
    const objectSenderId = senderRecord ? firstNonEmptyString(senderRecord, SENDER_ID_FIELDS) : undefined
    if (topSenderId !== undefined) senderId = topSenderId
    else if (objectSenderId !== undefined) senderId = objectSenderId
    if (typeof rawSender === 'string') {
      if (rawSender.trim() !== '') senderName = rawSender
    } else if (senderRecord !== undefined) {
      const objectName = firstNonEmptyString(senderRecord, SENDER_NAME_FIELDS)
      if (objectName !== undefined) senderName = objectName
      else if (senderId !== '') senderName = senderId
    }
    if (!outgoing && (senderId === '' || senderName.trim() === '')) {
      throw outputError('incoming history message has no sender identity')
    }
    parsed.push({
      id: messageId,
      conversationId: rawConversationId,
      senderId,
      senderName,
      text: rawText,
      at,
      atMs: Date.parse(at),
      ordinal,
      outgoing,
    })
  }

  // DWS `desc` order is authoritative within one-second timestamps: a larger
  // raw ordinal appeared later in the desc page and is therefore older. Sort
  // ascending by instant, then old→new within the same instant by raw ordinal
  // (never by message id, which would reorder same-second messages).
  parsed.sort((left, right) => {
    if (left.atMs !== right.atMs) return left.atMs - right.atMs
    return right.ordinal - left.ordinal
  })
  return parsed.map(({ atMs: _atMs, ordinal: _ordinal, ...message }) => message)
}

/**
 * Read the latest `limit` readable text messages of one target conversation,
 * oldest first. A single wider `desc` page is validated and sorted; legal rows
 * without readable text are skipped before taking the latest `limit`.
 */
export async function recentChatMessages(
  target: ChatHistoryTarget,
  limit: number | undefined,
  settings: Settings,
  io: ChatHistoryIo = {},
): Promise<ChatHistoryMessage[]> {
  const wanted = requestedLimit(limit)
  const args = buildChatHistoryArgs(target, wanted, settings)
  const runner = io.runner ?? createRunner({ command: settings.dws.binaryPath })
  let result: CommandResult
  try {
    result = await runner.run(args, { timeoutMs: io.timeoutMs ?? CHAT_HISTORY_TIMEOUT_MS })
  } catch (error) {
    throw new ChannelError(
      'dws-failed',
      truncate(
        redact(`dws chat +chat-messages failed: ${error instanceof Error ? error.message : String(error)}`),
        240,
      ),
    )
  }
  if (result.error) {
    throw new ChannelError(
      'dws-missing',
      truncate(redact(`dws could not start for chat +chat-messages: ${result.error}`), 240),
    )
  }
  if (result.timedOut) throw new ChannelError('dws-timeout', 'dws chat +chat-messages timed out')
  if (result.code !== 0) {
    throw new ChannelError(
      'dws-failed',
      truncate(redact(`dws chat +chat-messages exited ${result.code ?? 'null'}: ${shortStderr(result.stderr)}`), 240),
    )
  }
  const payload = parseJsonOutput(result)
  return parseChatHistoryPayload(payload, target).slice(-wanted)
}
