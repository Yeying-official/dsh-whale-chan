/**
 * Read-only projection of the human review inbox.
 *
 * Everything here is derived from durable domain rows: the drafted decisions
 * and the persisted inbound messages/threads that prove a target. History is
 * read from the target conversation's real DWS messages through an injected
 * asynchronous reader, never from local messages/outbound rows. Nothing in
 * this module writes, enqueues or mutates a row, so loading a page (or
 * refreshing it) can never send or approve anything.
 *
 * The projection is deliberately batched: one keyset query selects the page of
 * decisions, then a constant number of `IN (...)` queries load the target
 * context. History is read from each target conversation through an injected
 * asynchronous reader, deduplicated per conversation and bounded by a small
 * concurrency limit; local messages/outbound rows never stand in for it.
 */
import { createHash, timingSafeEqual } from 'node:crypto'
import type { Decision, Draft, InboundMessage, IsoTime, Thread } from '../core/index.ts'
import type { ReviewHistoryItem, ReviewItem, ReviewPage, ReviewTarget } from '../shared/models.ts'
import type { ChannelHistoryMessage, ChannelHistoryTarget } from './channel-port.ts'
import { decisionFromRow, messageFromRow, threadFromRow, type Row } from './store-read.ts'
import type { Store } from './store.ts'
import { threadTarget } from './thread-state.ts'

/** Default number of review cards per page. */
export const REVIEW_PAGE_DEFAULT_LIMIT = 20
/** Largest page a caller may request. */
export const REVIEW_PAGE_MAX_LIMIT = 100
/** Most recent readable messages shown per target conversation. */
export const REVIEW_HISTORY_LIMIT = 5
/** Stable local author marker for the assistant's own sent history. */
export const REVIEW_ASSISTANT_AUTHOR = 'assistant' as const
/** Maximum concurrent target-conversation history reads for one page. */
export const REVIEW_HISTORY_CONCURRENCY = 8
/** Per-conversation ceiling for one history read. */
export const REVIEW_HISTORY_TIMEOUT_MS = 4_000
/** Whole-page budget for history reads; unresolved conversations degrade. */
export const REVIEW_HISTORY_DEADLINE_MS = 12_000

const CURSOR_VERSION = 1
const CURSOR_SORT = 'updatedAt:desc,id:desc'

/** A list query that cannot be decoded or is outside the review contract. */
export class ReviewQueryError extends Error {
  readonly code = 'invalid_query' as const

  constructor(message: string) {
    super(message)
    this.name = 'ReviewQueryError'
  }
}

export interface ReviewListOptions {
  /** Opaque keyset cursor returned as `nextCursor` by the previous page. */
  readonly cursor?: string
  /** Page size in 1..100; omitted means 20. */
  readonly limit?: number
}

interface CursorPosition {
  readonly updatedAt: IsoTime
  readonly id: string
}

function invalidCursor(): ReviewQueryError {
  return new ReviewQueryError('The cursor query parameter is not a valid review cursor')
}

function cursorDigest(body: string): string {
  return createHash('sha256').update(`whale-chan.review-cursor.v${CURSOR_VERSION}:${body}`).digest('base64url')
}

/**
 * Whether a value is an exact canonical UTC ISO instant (`toISOString()` shape).
 *
 * Ordered keyset comparisons rely on canonical UTC strings sorting
 * lexicographically by time; an offset or a non-canonical spelling (missing
 * milliseconds, space separator, lowercase `z`, …) is refused as a cursor.
 */
function isCanonicalUtcIso(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 64) return false
  const ms = Date.parse(value)
  return Number.isFinite(ms) && new Date(ms).toISOString() === value
}

/** Encode the last item of a page as an opaque keyset cursor. */
export function encodeReviewCursor(position: CursorPosition): string {
  const body = Buffer.from(
    JSON.stringify({ v: CURSOR_VERSION, s: CURSOR_SORT, u: position.updatedAt, i: position.id }),
    'utf8',
  ).toString('base64url')
  return `${body}.${cursorDigest(body)}`
}

/**
 * Decode and validate a cursor. A malformed, tampered or externally invented
 * token is refused rather than guessed around: callers must pass back a token
 * this module produced, unmodified.
 */
export function decodeReviewCursor(cursor: string): CursorPosition {
  if (typeof cursor !== 'string' || cursor.length === 0 || cursor.length > 2048) throw invalidCursor()
  const parts = cursor.split('.')
  if (parts.length !== 2) throw invalidCursor()
  const body = parts[0] as string
  const tag = parts[1] as string
  if (!/^[A-Za-z0-9_-]+$/.test(body) || !/^[A-Za-z0-9_-]+$/.test(tag)) throw invalidCursor()
  const expected = cursorDigest(body)
  const given = Buffer.from(tag, 'utf8')
  const wanted = Buffer.from(expected, 'utf8')
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) throw invalidCursor()
  // Reject non-canonical encodings of the same bytes.
  const decoded = Buffer.from(body, 'base64url')
  if (decoded.toString('base64url') !== body) throw invalidCursor()
  let parsed: unknown
  try {
    parsed = JSON.parse(decoded.toString('utf8')) as unknown
  } catch {
    throw invalidCursor()
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw invalidCursor()
  const record = parsed as Record<string, unknown>
  const keys = Object.keys(record)
  if (keys.length !== 4 || !['v', 's', 'u', 'i'].every((key) => keys.includes(key))) throw invalidCursor()
  if (record['v'] !== CURSOR_VERSION || record['s'] !== CURSOR_SORT) throw invalidCursor()
  const updatedAt = record['u']
  const id = record['i']
  if (!isCanonicalUtcIso(updatedAt)) throw invalidCursor()
  if (typeof id !== 'string' || id.length === 0 || id.length > 512) throw invalidCursor()
  return { updatedAt, id }
}

function pageLimit(limit: number | undefined): number {
  if (limit === undefined) return REVIEW_PAGE_DEFAULT_LIMIT
  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > REVIEW_PAGE_MAX_LIMIT) {
    throw new ReviewQueryError(`The limit query parameter must be an integer between 1 and ${REVIEW_PAGE_MAX_LIMIT}`)
  }
  return limit
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

/**
 * The one definition of a readable persisted draft, shared by the inbox
 * projection and the approval command.
 *
 * Returns a defensive copy of `{ text, researched, sources }` only when every
 * field has its exact wire type; a missing field, wrong primitive type, a
 * non-array or non-string `sources` element, or a non-object value is null.
 */
export function readableDraft(value: unknown): Draft | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
  const text = (value as { text?: unknown }).text
  const researched = (value as { researched?: unknown }).researched
  const sources = (value as { sources?: unknown }).sources
  if (typeof text !== 'string' || typeof researched !== 'boolean' || !Array.isArray(sources)) return null
  if (!sources.every((source) => typeof source === 'string')) return null
  return { text, researched, sources: [...(sources as string[])] }
}

interface PageContext {
  readonly messages: ReadonlyMap<string, InboundMessage>
  readonly threads: ReadonlyMap<string, Thread>
}

/** Batch-load every message and thread the page's decisions refer to. */
function loadContexts(store: Store, decisions: readonly Decision[]): PageContext {
  const messageIds = [...new Set(decisions.map((decision) => decision.messageId))]
  const threadKeys = [...new Set(decisions.map((decision) => decision.threadKey))]
  const messages = new Map<string, InboundMessage>()
  const threads = new Map<string, Thread>()
  const db = store.db

  if (messageIds.length > 0) {
    const rows = db
      .prepare(`SELECT * FROM messages WHERE id IN (${messageIds.map(() => '?').join(', ')})`)
      .all(...messageIds) as unknown as Row[]
    for (const row of rows) {
      try {
        const message = messageFromRow(row)
        messages.set(message.id, message)
      } catch {
        // A corrupt or unreadable message row is missing context for its card,
        // not a reason to fail the whole page.
      }
    }
  }
  if (threadKeys.length > 0) {
    const rows = db
      .prepare(`SELECT * FROM threads WHERE key IN (${threadKeys.map(() => '?').join(', ')})`)
      .all(...threadKeys) as unknown as Row[]
    for (const row of rows) {
      try {
        const thread = threadFromRow(row)
        threads.set(thread.key, thread)
      } catch {
        // Same degradation as a missing thread.
      }
    }
  }
  return { messages, threads }
}

/**
 * Project the read-only target from the persisted original message and thread.
 *
 * Both rows must belong to the decision's thread; `threadTarget` then derives
 * the send address exactly as the reply path does (later deliveries on one
 * conversation may carry a different source target id, so that id is not an
 * ownership test). Anything missing or inconsistent yields null, never a guess.
 */
function reviewTargetOf(decision: Decision, context: PageContext): ReviewTarget | null {
  const message = context.messages.get(decision.messageId)
  const thread = context.threads.get(decision.threadKey)
  if (!message || !thread) return null
  if (message.threadKey !== decision.threadKey || thread.key !== decision.threadKey) return null
  const target = threadTarget(thread, message)
  if (!target) return null
  const peer = target.kind === 'dm' ? nonEmptyString(target.peerUserId) : null
  return {
    title: thread.title,
    conversationType: thread.kind === 'dm' ? 'dm' : 'group',
    threadKey: thread.key,
    targetId: thread.targetId,
    conversationId: target.conversationId,
    ...(peer === null ? {} : { peer }),
  }
}

/** Async source of one target conversation's real recent history. */
export interface ReviewHistoryReader {
  recentMessages(target: ChannelHistoryTarget, limit?: number): Promise<readonly ChannelHistoryMessage[]>
}

/** Optional seams for the read-only inbox projection. */
export interface ReviewReadIo {
  /** Target-conversation history reader; absent means every card is unavailable. */
  readonly history?: ReviewHistoryReader
  /** Maximum concurrent history reads; defaults to 8. */
  readonly historyConcurrency?: number
  /** Per-conversation read timeout; defaults to 4 s. */
  readonly historyTimeoutMs?: number
  /** Whole-page history budget; defaults to 12 s. */
  readonly historyDeadlineMs?: number
}

function positiveInt(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 ? Math.floor(value) : fallback
}

function compareHistoryItems(
  left: { readonly atMs: number; readonly ordinal: number },
  right: { readonly atMs: number; readonly ordinal: number },
): number {
  if (left.atMs !== right.atMs) return left.atMs - right.atMs
  return left.ordinal - right.ordinal
}

/** Stable dedupe key: groups by conversation id, DMs by peer address. */
function historyKey(target: ChannelHistoryTarget): string {
  return target.kind === 'dm' ? `dm:${target.peer}` : `group:${target.conversationId}`
}

/**
 * Derive the read-only history target from the already proven ReviewTarget.
 *
 * `reviewTargetOf` uses the same persisted message/thread and `threadTarget`
 * as approval/sending. A missing thread, missing/mismatched message or a DM
 * whose peer cannot be proven has no history target, so its card degrades to
 * unavailable instead of guessing from a stored conversation id.
 */
function historyTargetOf(target: ReviewTarget | null): ChannelHistoryTarget | undefined {
  if (target === null) return undefined
  if (target.conversationType === 'dm') {
    const peer = (target.peer ?? '').trim()
    if (peer === '' || peer.startsWith('-')) return undefined
    if (peer.startsWith('open:') && peer.slice('open:'.length).trim() === '') return undefined
    const conversationId = target.conversationId.trim()
    return { kind: 'dm', peer, ...(conversationId === '' ? {} : { conversationId }) }
  }
  const conversationId = target.conversationId.trim()
  if (conversationId === '' || conversationId.startsWith('-')) return undefined
  return { kind: 'group', conversationId }
}

/**
 * Map one target conversation's reader result onto the wire history shape.
 *
 * The whole list is refused when any row is unusable or belongs to another
 * conversation: a group requires every row's conversationId to equal the
 * target; a DM accepts any single non-empty returned conversationId (the
 * stored id may be the peer id) but rejects mixed/missing ids. The result is
 * ordered oldest → newest, cut to the latest five and never deduplicated by
 * text. Equal instants keep the reader's input order (stable ordinal tie,
 * never an id sort). Outgoing assistant messages use the stable `assistant`
 * author the UI already localizes; incoming messages keep the service's
 * sender identity.
 */
function normalizeHistory(messages: unknown, target: ChannelHistoryTarget): ReviewHistoryItem[] | null {
  if (!Array.isArray(messages)) return null
  let responseConversationId: string | undefined
  const entries: {
    readonly atMs: number
    readonly ordinal: number
    readonly item: ReviewHistoryItem
  }[] = []
  for (let ordinal = 0; ordinal < messages.length; ordinal += 1) {
    const raw = messages[ordinal] as unknown
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
    const record = raw as Record<string, unknown>
    const id = record['id']
    const sourceConversationId = record['conversationId']
    const outgoing = record['outgoing']
    const text = record['text']
    const at = record['at']
    if (typeof id !== 'string' || id.trim() === '') return null
    if (typeof sourceConversationId !== 'string' || sourceConversationId.trim() === '') return null
    if (target.kind === 'group') {
      if (sourceConversationId !== target.conversationId) return null
    } else {
      if (responseConversationId === undefined) responseConversationId = sourceConversationId
      else if (sourceConversationId !== responseConversationId) return null
    }
    if (typeof outgoing !== 'boolean') return null
    if (typeof text !== 'string' || text.trim() === '') return null
    if (typeof at !== 'string') return null
    const atMs = Date.parse(at)
    if (!Number.isFinite(atMs)) return null
    let authorId: string
    let authorName: string
    if (outgoing) {
      authorId = REVIEW_ASSISTANT_AUTHOR
      authorName = REVIEW_ASSISTANT_AUTHOR
    } else {
      const senderId = record['senderId']
      const senderName = record['senderName']
      if (typeof senderId !== 'string' || senderId.trim() === '') return null
      if (typeof senderName !== 'string' || senderName.trim() === '') return null
      authorId = senderId
      authorName = senderName
    }
    entries.push({
      atMs,
      ordinal,
      item: {
        id,
        direction: outgoing ? 'outgoing' : 'incoming',
        authorId,
        authorName,
        text,
        at: new Date(atMs).toISOString(),
      },
    })
  }
  entries.sort(compareHistoryItems)
  return entries.slice(-REVIEW_HISTORY_LIMIT).map((entry) => ({ ...entry.item }))
}

/**
 * Read each distinct target's history once, bounded by the
 * configured concurrency, per-read timeout and page deadline. A failed,
 * malformed, timed-out or missing reader affects only that target's cards;
 * successful targets already observed keep their results.
 */
async function loadHistories(
  targets: readonly ChannelHistoryTarget[],
  io: ReviewReadIo,
): Promise<Map<string, ReviewHistoryItem[] | null>> {
  const unique = new Map<string, ChannelHistoryTarget>()
  for (const target of targets) {
    const key = historyKey(target)
    if (!unique.has(key)) unique.set(key, target)
  }
  const result = new Map<string, ReviewHistoryItem[] | null>()
  if (unique.size === 0) return result
  const reader = io.history
  if (reader === undefined || typeof reader.recentMessages !== 'function') {
    for (const key of unique.keys()) result.set(key, null)
    return result
  }
  const concurrency = positiveInt(io.historyConcurrency, REVIEW_HISTORY_CONCURRENCY)
  const timeoutMs = positiveInt(io.historyTimeoutMs, REVIEW_HISTORY_TIMEOUT_MS)
  const deadlineMs = positiveInt(io.historyDeadlineMs, REVIEW_HISTORY_DEADLINE_MS)
  const deadlineAt = Date.now() + deadlineMs

  const entries = [...unique.entries()]
  const readOne = (target: ChannelHistoryTarget): Promise<ReviewHistoryItem[] | null> =>
    new Promise((resolve) => {
      let settled = false
      let timer: ReturnType<typeof setTimeout> | undefined
      const finish = (value: ReviewHistoryItem[] | null): void => {
        if (settled) return
        settled = true
        if (timer !== undefined) clearTimeout(timer)
        resolve(value)
      }
      const remaining = deadlineAt - Date.now()
      if (remaining <= 0) {
        finish(null)
        return
      }
      timer = setTimeout(() => finish(null), Math.min(timeoutMs, remaining))
      let pending: Promise<readonly ChannelHistoryMessage[]> | readonly ChannelHistoryMessage[]
      try {
        pending = reader.recentMessages(target, REVIEW_HISTORY_LIMIT)
      } catch {
        finish(null)
        return
      }
      Promise.resolve(pending).then(
        (messages) => {
          try {
            finish(normalizeHistory(messages, target))
          } catch {
            finish(null)
          }
        },
        () => finish(null),
      )
    })

  let next = 0
  const worker = async (): Promise<void> => {
    for (;;) {
      const index = next
      next += 1
      if (index >= entries.length) return
      const [key, target] = entries[index] as [string, ChannelHistoryTarget]
      result.set(key, await readOne(target))
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, () => worker()))
  return result
}

/**
 * One keyset page of the review inbox.
 *
 * Selection is `status='drafted'` ordered by `updated_at DESC, id DESC`, using
 * the exclusive `(updated_at, id)` position carried by the opaque cursor. A
 * `drafted` decision without a readable draft object is not a reviewable draft
 * and is not listed.
 */
export async function readReviewPage(
  store: Store,
  options: ReviewListOptions = {},
  io: ReviewReadIo = {},
): Promise<ReviewPage> {
  const limit = pageLimit(options.limit)
  let position = options.cursor === undefined ? undefined : decodeReviewCursor(options.cursor)
  // Scan in bounded batches. Only readable drafts count toward the page and
  // advance its cursor; malformed rows are skipped without consuming the page
  // window. Normal data needs exactly one decision query per page.
  const batchSize = Math.max(limit + 1, 32)
  const reviewable: { decision: Decision; draft: Draft }[] = []
  let exhausted = false

  while (reviewable.length <= limit && !exhausted) {
    const select = "SELECT * FROM decisions WHERE status = 'drafted'"
    const rows = (position === undefined
      ? store.db.prepare(`${select} ORDER BY updated_at DESC, id DESC LIMIT ?`).all(batchSize)
      : store.db
          .prepare(
            `${select} AND (updated_at < ? OR (updated_at = ? AND id < ?)) ORDER BY updated_at DESC, id DESC LIMIT ?`,
          )
          .all(position.updatedAt, position.updatedAt, position.id, batchSize)) as unknown as Row[]
    if (rows.length === 0) {
      exhausted = true
      break
    }
    const lastRow = rows[rows.length - 1] as Row
    // The scan position moves past every scanned row, including skipped ones.
    position = { updatedAt: String(lastRow['updated_at']), id: String(lastRow['id']) }
    for (const row of rows) {
      let decision: Decision
      try {
        decision = decisionFromRow(row)
      } catch {
        // A drafted row whose draft_json is not even decodable JSON cannot be a
        // readable draft; skip it like any other malformed draft object.
        continue
      }
      if (decision.status !== 'drafted') continue
      const draft = readableDraft(decision.draft)
      if (draft === null) continue
      reviewable.push({ decision, draft })
      if (reviewable.length > limit) break
    }
    if (rows.length < batchSize) exhausted = true
  }

  const page = reviewable.slice(0, limit)

  const context = loadContexts(
    store,
    page.map((entry) => entry.decision),
  )
  const cards = page.map(({ decision, draft }) => {
    const target = reviewTargetOf(decision, context)
    return { decision, draft, target, historyTarget: historyTargetOf(target) }
  })
  const historyTargets: ChannelHistoryTarget[] = []
  for (const { historyTarget } of cards) {
    if (historyTarget !== undefined) historyTargets.push(historyTarget)
  }
  const histories = await loadHistories(historyTargets, io)

  const items: ReviewItem[] = cards.map(({ decision, draft, target, historyTarget }) => {
    const historyItems = historyTarget === undefined ? null : (histories.get(historyKey(historyTarget)) ?? null)
    return {
      id: decision.id,
      draft: { text: draft.text, researched: draft.researched, sources: [...draft.sources] },
      target,
      history:
        historyItems === null
          ? { status: 'unavailable' as const, items: [] }
          : { status: 'ok' as const, items: historyItems.map((item) => ({ ...item })) },
      createdAt: decision.at,
      updatedAt: decision.updatedAt,
    }
  })

  const last = page.at(-1)
  // The cursor names the last returned readable item and exists only when a
  // further readable draft beyond this page was actually observed. An
  // unorderable stored timestamp cannot be turned into a valid keyset
  // position, so no cursor is offered rather than a bad one.
  const nextCursor =
    reviewable.length > limit && last !== undefined && isCanonicalUtcIso(last.decision.updatedAt)
      ? encodeReviewCursor({ updatedAt: last.decision.updatedAt, id: last.decision.id })
      : null
  return { items, nextCursor }
}
