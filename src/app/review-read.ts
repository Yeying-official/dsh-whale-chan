/**
 * Read-only projection of the human review inbox.
 *
 * Everything here is derived from durable domain rows: the drafted decisions,
 * the persisted inbound messages/threads that prove a target, and the persisted
 * conversation history. Nothing in this module writes, enqueues or mutates a
 * row, so loading a page (or refreshing it) can never send or approve anything.
 *
 * The projection is deliberately batched: one keyset query selects the page of
 * decisions, then a constant number of `IN (...)` queries load the target
 * context and the history of every thread on the page. Grouping and the
 * per-thread "latest 5" cut happen in memory, never as one query per card.
 */
import { createHash, timingSafeEqual } from 'node:crypto'
import type { Decision, Draft, InboundMessage, IsoTime, Thread } from '../core/index.ts'
import type { ReviewHistoryItem, ReviewItem, ReviewPage, ReviewTarget } from '../shared/models.ts'
import { decisionFromRow, messageFromRow, threadFromRow, type Row } from './store-read.ts'
import type { Store } from './store.ts'
import { threadTarget } from './thread-state.ts'

/** Default number of review cards per page. */
export const REVIEW_PAGE_DEFAULT_LIMIT = 20
/** Largest page a caller may request. */
export const REVIEW_PAGE_MAX_LIMIT = 100
/** Most recent messages shown per thread. */
export const REVIEW_HISTORY_LIMIT = 5
/** Stable local author marker for the assistant's own sent history. */
export const REVIEW_ASSISTANT_AUTHOR = 'assistant' as const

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

interface HistoryItemInternal {
  readonly item: ReviewHistoryItem
  readonly atMs: number
  readonly rank: number
  readonly id: string
}

function directionRank(direction: ReviewHistoryItem['direction']): number {
  return direction === 'incoming' ? 0 : 1
}

/** Ascending order: time, then incoming before outgoing, then id. */
function compareHistory(left: HistoryItemInternal, right: HistoryItemInternal): number {
  if (left.atMs !== right.atMs) return left.atMs - right.atMs
  if (left.rank !== right.rank) return left.rank - right.rank
  if (left.id < right.id) return -1
  if (left.id > right.id) return 1
  return 0
}

interface GroupedHistory {
  readonly items: Map<string, ReviewHistoryItem[]>
  readonly unavailable: Set<string>
}

function groupHistory(incoming: readonly Row[], outgoing: readonly Row[], keys: ReadonlySet<string>): GroupedHistory {
  const grouped = new Map<string, HistoryItemInternal[]>()
  const unavailable = new Set<string>()
  const push = (
    key: string,
    direction: ReviewHistoryItem['direction'],
    id: string,
    authorId: string,
    authorName: string,
    text: string,
    at: string,
    atMs: number,
  ) => {
    if (!keys.has(key)) return
    const list = grouped.get(key) ?? []
    list.push({
      item: { id, direction, authorId, authorName, text, at },
      atMs,
      rank: directionRank(direction),
      id,
    })
    grouped.set(key, list)
  }

  for (const row of incoming) {
    const key = nonEmptyString(row['thread_key'])
    // The window query computes malformed counts across the whole eligible
    // partition before truncating, so a bad row beyond the top five still
    // degrades this thread exactly as a full scan used to.
    if (key !== null && keys.has(key) && Number(row['malformed_count'] ?? 0) > 0) unavailable.add(key)
    const id = nonEmptyString(row['id'])
    const authorId = nonEmptyString(row['sender_id'])
    const authorName = typeof row['sender_nick'] === 'string' ? (row['sender_nick'] as string) : null
    const text = typeof row['text'] === 'string' ? (row['text'] as string) : null
    const at = typeof row['at'] === 'string' ? (row['at'] as string) : null
    const atMs = at === null ? Number.NaN : Date.parse(at)
    if (
      key === null ||
      id === null ||
      authorId === null ||
      authorName === null ||
      text === null ||
      at === null ||
      !Number.isFinite(atMs)
    ) {
      if (key !== null && keys.has(key)) unavailable.add(key)
      continue
    }
    push(key, 'incoming', id, authorId, authorName, text, at, atMs)
  }

  for (const row of outgoing) {
    const key = nonEmptyString(row['thread_key'])
    if (key !== null && keys.has(key) && Number(row['malformed_count'] ?? 0) > 0) unavailable.add(key)
    const id = nonEmptyString(row['id'])
    const text = typeof row['text'] === 'string' ? (row['text'] as string) : null
    const at = typeof row['sent_at'] === 'string' ? (row['sent_at'] as string) : null
    const atMs = at === null ? Number.NaN : Date.parse(at)
    if (key === null || id === null || text === null || at === null || !Number.isFinite(atMs)) {
      if (key !== null && keys.has(key)) unavailable.add(key)
      continue
    }
    push(key, 'outgoing', id, REVIEW_ASSISTANT_AUTHOR, REVIEW_ASSISTANT_AUTHOR, text, at, atMs)
  }

  const items = new Map<string, ReviewHistoryItem[]>()
  for (const key of keys) {
    if (unavailable.has(key)) continue
    const list = (grouped.get(key) ?? []).sort(compareHistory)
    // Latest five of this thread, returned oldest → newest for reading.
    items.set(
      key,
      list.slice(-REVIEW_HISTORY_LIMIT).map((entry) => entry.item),
    )
  }
  return { items, unavailable }
}

/**
 * Per-thread bounded history reads.
 *
 * Each direction ranks its eligible rows inside SQLite and materializes at
 * most `REVIEW_HISTORY_LIMIT` rows per thread (`ORDER BY at DESC, id DESC`).
 * `malformed_count` is computed over the whole eligible partition before that
 * top-N cut, so a malformed or unreadable row anywhere in the thread still
 * marks that thread's history unavailable without shipping every row to JS.
 * The caller merges the ≤5 + ≤5 rows per thread, sorts ascending and keeps the
 * latest five — exactly the global latest five because each direction only
 * needs its own latest five to compete for that union.
 */
const INCOMING_HISTORY_SQL = (placeholders: string): string =>
  `WITH eligible AS (
     SELECT m.id AS id, m.thread_key AS thread_key, m.sender_id AS sender_id, m.sender_nick AS sender_nick,
            m.text AS text, m.at AS at,
            CASE
              WHEN typeof(m.id) = 'text' AND length(m.id) > 0
               AND typeof(m.thread_key) = 'text' AND length(m.thread_key) > 0
               AND typeof(m.sender_id) = 'text' AND length(m.sender_id) > 0
               AND typeof(m.sender_nick) = 'text'
               AND typeof(m.text) = 'text'
               AND typeof(m.at) = 'text' AND julianday(m.at) IS NOT NULL
              THEN 0 ELSE 1
            END AS malformed
     FROM messages m
     WHERE m.thread_key IN (${placeholders})
       AND NOT EXISTS (
         SELECT 1 FROM decisions d
         WHERE d.message_id = m.id AND d.status = 'deferred' AND d.reason = 'echo'
       )
   ),
   marked AS (
     SELECT *, SUM(malformed) OVER (PARTITION BY thread_key) AS malformed_count FROM eligible
   ),
   ranked AS (
     SELECT *, ROW_NUMBER() OVER (PARTITION BY thread_key ORDER BY at DESC, id DESC) AS rn FROM marked
   )
   SELECT id, thread_key, sender_id, sender_nick, text, at, malformed_count
   FROM ranked
   WHERE rn <= ${REVIEW_HISTORY_LIMIT}`

const OUTGOING_HISTORY_SQL = (placeholders: string): string =>
  `WITH eligible AS (
     SELECT o.id AS id, o.thread_key AS thread_key, o.text AS text, o.sent_at AS sent_at,
            CASE
              WHEN typeof(o.id) = 'text' AND length(o.id) > 0
               AND typeof(o.thread_key) = 'text' AND length(o.thread_key) > 0
               AND typeof(o.text) = 'text'
               AND typeof(o.sent_at) = 'text' AND julianday(o.sent_at) IS NOT NULL
              THEN 0 ELSE 1
            END AS malformed
     FROM outbound o
     WHERE o.thread_key IN (${placeholders}) AND o.status = 'sent' AND o.sent_at IS NOT NULL
   ),
   marked AS (
     SELECT *, SUM(malformed) OVER (PARTITION BY thread_key) AS malformed_count FROM eligible
   ),
   ranked AS (
     SELECT *, ROW_NUMBER() OVER (PARTITION BY thread_key ORDER BY sent_at DESC, id DESC) AS rn FROM marked
   )
   SELECT id, thread_key, text, sent_at, malformed_count
   FROM ranked
   WHERE rn <= ${REVIEW_HISTORY_LIMIT}`

function readGrouped(store: Store, keys: readonly string[]): GroupedHistory {
  const placeholders = keys.map(() => '?').join(', ')
  const incoming = store.db.prepare(INCOMING_HISTORY_SQL(placeholders)).all(...keys) as unknown as Row[]
  const outgoing = store.db.prepare(OUTGOING_HISTORY_SQL(placeholders)).all(...keys) as unknown as Row[]
  return groupHistory(incoming, outgoing, new Set(keys))
}

/**
 * Load history for every thread on the page with two batched queries. If a
 * batch query fails, each thread is retried alone so one unreadable thread
 * degrades only its own card; a failure of the per-thread read marks that
 * thread unavailable instead of failing the page.
 */
function loadHistories(store: Store, threadKeys: readonly string[]): Map<string, ReviewHistoryItem[] | null> {
  const result = new Map<string, ReviewHistoryItem[] | null>()
  const keys = [...new Set(threadKeys)]
  const valid = keys.filter((key) => key.length > 0)
  for (const key of keys) if (key.length === 0) result.set(key, null)
  if (valid.length === 0) return result

  let grouped: GroupedHistory
  try {
    grouped = readGrouped(store, valid)
  } catch {
    grouped = { items: new Map(), unavailable: new Set() }
    for (const key of valid) {
      try {
        const one = readGrouped(store, [key])
        if (one.unavailable.has(key)) grouped.unavailable.add(key)
        else grouped.items.set(key, one.items.get(key) ?? [])
      } catch {
        grouped.unavailable.add(key)
      }
    }
  }
  for (const key of valid) {
    if (grouped.unavailable.has(key)) result.set(key, null)
    else result.set(key, grouped.items.get(key) ?? [])
  }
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
export function readReviewPage(store: Store, options: ReviewListOptions = {}): ReviewPage {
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
  const histories = loadHistories(
    store,
    page.map((entry) => entry.decision.threadKey),
  )

  const items: ReviewItem[] = page.map(({ decision, draft }) => {
    const historyItems = histories.get(decision.threadKey)
    return {
      id: decision.id,
      draft: { text: draft.text, researched: draft.researched, sources: [...draft.sources] },
      target: reviewTargetOf(decision, context),
      history:
        historyItems === undefined || historyItems === null
          ? { status: 'unavailable' as const, items: [] }
          : { status: 'ok' as const, items: historyItems },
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
