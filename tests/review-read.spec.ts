import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Decision, InboundMessage, Outbound } from '../src/core/index.ts'
import { Engine } from '../src/core/index.ts'
import type { ChannelHistoryMessage, ChannelHistoryTarget } from '../src/app/channel-port.ts'
import {
  REVIEW_HISTORY_LIMIT,
  ReviewQueryError,
  decodeReviewCursor,
  encodeReviewCursor,
  readReviewPage,
  type ReviewHistoryReader,
} from '../src/app/review-read.ts'
import { Store } from '../src/app/store.ts'
import { createClock, createIds, inboundMessage } from './fixtures/domain.ts'

let root = ''
let stores: Store[] = []

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'whale-chan-review-read-'))
  stores = []
})

afterEach(async () => {
  for (const store of stores) {
    try {
      store.close()
    } catch {
      // Already closed by the test.
    }
  }
  await rm(root, { recursive: true, force: true })
})

function open(dir = 'state'): Store {
  const store = Store.open(join(root, dir))
  stores.push(store)
  return store
}

function harness(store: Store) {
  const clock = createClock()
  const ids = createIds()
  const engine = new Engine({ repos: store, ids, clock })
  return { engine, clock, ids }
}

function seedDecision(store: Store, id: string, updatedAt: string, overrides: Partial<Decision> = {}): Decision {
  const decision: Decision = {
    id,
    messageId: `message-${id}`,
    threadKey: 'group:seed-thread',
    intent: 'chat',
    status: 'drafted',
    draft: { text: `草稿 ${id}`, researched: false, sources: [] },
    outboundId: null,
    taskId: null,
    reason: null,
    confidence: 0.9,
    attempts: 0,
    at: updatedAt,
    updatedAt,
    ...overrides,
  }
  store.decisions.save(decision)
  return decision
}

function putOutbound(
  store: Store,
  input: {
    id: string
    threadKey?: string
    status?: Outbound['status']
    sentAt?: string | null
    text?: string
    target?: Outbound['target']
    key?: string
    kind?: Outbound['kind']
  },
): void {
  const outbound: Outbound = {
    id: input.id,
    idempotencyKey: input.key ?? `key-${input.id}`,
    kind: input.kind ?? 'reply',
    ...(input.threadKey === undefined ? {} : { threadKey: input.threadKey }),
    target: input.target ?? { kind: 'at-me', conversationId: 'conv-1' },
    text: input.text ?? `出站 ${input.id}`,
    status: input.status ?? 'sent',
    attempts: 0,
    lastError: null,
    sentAt: input.sentAt === undefined ? '2026-11-02T12:00:00.000Z' : input.sentAt,
    receipt: null,
  }
  store.outbound.save(outbound)
}

/** Draft one reply on its own new thread and return the persisted decision. */
function draftOn(
  engine: Engine,
  overrides: Partial<InboundMessage> = {},
  text = '好的',
  meta: { researched?: boolean; sources?: readonly string[] } = {},
): Decision {
  const { decision } = engine.receive(inboundMessage(overrides))
  engine.classify(decision.id, { intent: 'chat' })
  const drafted = engine.draft(decision.id, {
    text,
    researched: meta.researched ?? false,
    sources: [...(meta.sources ?? [])],
  })
  return drafted
}

function historyMessage(
  conversationId: string,
  id: string,
  at: string,
  text: string,
  overrides: Partial<ChannelHistoryMessage> = {},
): ChannelHistoryMessage {
  return {
    id,
    conversationId,
    senderId: `sender-${id}`,
    senderName: `Sender ${id}`,
    text,
    at,
    outgoing: false,
    ...overrides,
  }
}

function targetKey(target: ChannelHistoryTarget): string {
  return target.kind === 'dm' ? `dm:${target.peer}` : target.conversationId
}

function historyReader(script: Readonly<Record<string, readonly ChannelHistoryMessage[] | Error>> = {}): {
  reader: ReviewHistoryReader
  calls: { target: ChannelHistoryTarget; limit?: number }[]
} {
  const calls: { target: ChannelHistoryTarget; limit?: number }[] = []
  const reader: ReviewHistoryReader = {
    async recentMessages(target, limit) {
      calls.push(limit === undefined ? { target } : { target, limit })
      const entry = script[targetKey(target)]
      if (entry === undefined) return []
      if (entry instanceof Error) throw entry
      return entry
    },
  }
  return { reader, calls }
}

describe('review page selection and keyset cursor', () => {
  it('lists only drafted decisions ordered by updatedAt DESC then id DESC', async () => {
    const store = open()
    seedDecision(store, 'd-a', '2026-11-02T09:03:00.000Z')
    seedDecision(store, 'd-b', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-c', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-d', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-e', '2026-11-02T09:01:00.000Z')
    for (const status of [
      'queued',
      'classified',
      'sending',
      'sent',
      'send_unknown',
      'send_failed',
      'rejected',
      'deferred',
      'ignored',
      'task_created',
    ] as const) {
      seedDecision(store, `d-off-${status}`, '2026-11-02T09:09:00.000Z', { status })
    }

    const page = await readReviewPage(store, { limit: 100 })
    expect(page.items.map((item) => item.id)).toEqual(['d-a', 'd-d', 'd-c', 'd-b', 'd-e'])
    expect(page.nextCursor).toBeNull()
    expect(page.items[0]).toMatchObject({
      id: 'd-a',
      createdAt: '2026-11-02T09:03:00.000Z',
      updatedAt: '2026-11-02T09:03:00.000Z',
    })
    expect(Object.keys(page.items[0] ?? {}).sort()).toEqual([
      'createdAt',
      'draft',
      'history',
      'id',
      'target',
      'updatedAt',
    ])
  })

  it('walks pages with an opaque keyset cursor and no repeats or gaps across ties', async () => {
    const store = open()
    seedDecision(store, 'd-a', '2026-11-02T09:03:00.000Z')
    seedDecision(store, 'd-b', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-c', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-d', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-e', '2026-11-02T09:01:00.000Z')

    const first = await readReviewPage(store, { limit: 2 })
    expect(first.items.map((item) => item.id)).toEqual(['d-a', 'd-d'])
    expect(first.nextCursor).toEqual(expect.any(String))
    expect(first.nextCursor).not.toContain('d-d')
    expect(decodeReviewCursor(first.nextCursor as string)).toEqual({
      updatedAt: '2026-11-02T09:02:00.000Z',
      id: 'd-d',
    })

    // A new item inserted above the cursor must not shift the already-seen page
    // or duplicate an item later in the walk.
    seedDecision(store, 'd-new', '2026-11-02T09:04:00.000Z')
    const second = await readReviewPage(store, { limit: 2, cursor: first.nextCursor as string })
    expect(second.items.map((item) => item.id)).toEqual(['d-c', 'd-b'])
    const third = await readReviewPage(store, { limit: 2, cursor: second.nextCursor as string })
    expect(third.items.map((item) => item.id)).toEqual(['d-e'])
    expect(third.nextCursor).toBeNull()

    const seen = [...first.items, ...second.items, ...third.items].map((item) => item.id)
    expect(new Set(seen).size).toBe(seen.length)
  })

  it('defaults to 20 per page, accepts the 1..100 boundary and ends exactly on a full page', async () => {
    const store = open()
    for (let index = 0; index < 21; index += 1) {
      seedDecision(
        store,
        `d-${String(index).padStart(2, '0')}`,
        `2026-11-02T09:${String(index).padStart(2, '0')}:00.000Z`,
      )
    }
    const first = await readReviewPage(store)
    expect(first.items).toHaveLength(20)
    expect(first.nextCursor).not.toBeNull()
    const rest = await readReviewPage(store, { cursor: first.nextCursor as string })
    expect(rest.items.map((item) => item.id)).toEqual(['d-00'])
    expect(rest.nextCursor).toBeNull()

    const one = await readReviewPage(store, { limit: 1 })
    expect(one.items).toHaveLength(1)
    const hundred = await readReviewPage(store, { limit: 100 })
    expect(hundred.items).toHaveLength(21)
    expect(hundred.nextCursor).toBeNull()
  })

  it('rejects invalid limits strictly instead of falling back to a default', async () => {
    const store = open()
    for (const limit of [0, -1, 101, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      await expect(readReviewPage(store, { limit }), String(limit)).rejects.toThrowError(ReviewQueryError)
      await expect(readReviewPage(store, { limit }), String(limit)).rejects.toMatchObject({
        code: 'invalid_query',
      })
    }
  })

  it('rejects malformed, tampered and sort-mismatched cursors', async () => {
    const store = open()
    const valid = encodeReviewCursor({ updatedAt: '2026-11-02T09:02:00.000Z', id: 'd-d' })
    const [body, tag] = valid.split('.') as [string, string]
    const tamperedBody = `${body.slice(0, -1)}${body.endsWith('A') ? 'B' : 'A'}`
    const forged = (payload: unknown): string => {
      const forgedBody = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
      const forgedTag = createHash('sha256').update(`whale-chan.review-cursor.v1:${forgedBody}`).digest('base64url')
      return `${forgedBody}.${forgedTag}`
    }
    const badCursors = [
      '',
      'not-a-cursor',
      `${body}.${tag}.extra`,
      `${tamperedBody}.${tag}`,
      `${body}.${tag.slice(0, -1)}x`,
      `${body}.AAAA`,
      '!!!!.!!!!',
      forged({ v: 2, s: 'updatedAt:desc,id:desc', u: '2026-11-02T09:02:00.000Z', i: 'd-d' }),
      forged({ v: 1, s: 'updatedAt:asc,id:asc', u: '2026-11-02T09:02:00.000Z', i: 'd-d' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: 'not-a-date', i: 'd-d' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02T09:02:00Z', i: 'd-d' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02T17:02:00.000+08:00', i: 'd-d' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02 09:02:00.000Z', i: 'd-d' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02T09:02:00.000Z', i: '' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02T09:02:00.000Z' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02T09:02:00.000Z', i: 'd-d', extra: 1 }),
    ]
    for (const cursor of badCursors) {
      await expect(readReviewPage(store, { cursor }), cursor).rejects.toThrowError(ReviewQueryError)
    }
    await expect(readReviewPage(store, { cursor: valid })).resolves.toBeDefined()
    expect(() => decodeReviewCursor(encodeReviewCursor({ updatedAt: '2026-11-02T09:02:00Z', id: 'd-d' }))).toThrowError(
      ReviewQueryError,
    )
  })
})

describe('review card projection', () => {
  it('projects the persisted draft verbatim and the target from the persisted message and thread', async () => {
    const store = open()
    const { engine } = harness(store)
    const text = '  第一行\n第二行\t带 😀 emoji  \n\n'
    const drafted = draftOn(
      engine,
      {
        id: 'message-draft',
        kind: 'group',
        threadKey: 'group:cid-1:conv-9',
        targetId: 'target-9',
        conversationId: 'conv-9',
        conversationType: 'group',
        title: '项目群',
        sender: { userId: 'user-1', nick: 'Alice' },
      },
      text,
      { researched: true, sources: ['https://example.test/a'] },
    )
    const { reader, calls } = historyReader({
      'conv-9': [
        historyMessage('conv-9', 'dws-in', '2026-11-02T08:59:00.000Z', '你好'),
        historyMessage('conv-9', 'dws-out', '2026-11-02T09:00:00.000Z', '收到', {
          outgoing: true,
          senderId: 'bot',
          senderName: '鲸鱼酱',
        }),
      ],
    })

    const page = await readReviewPage(store, {}, { history: reader })
    expect(calls).toEqual([{ target: { kind: 'group', conversationId: 'conv-9' }, limit: REVIEW_HISTORY_LIMIT }])
    expect(REVIEW_HISTORY_LIMIT).toBe(5)
    expect(page.items).toHaveLength(1)
    expect(page.items[0]).toEqual({
      id: drafted.id,
      draft: { text, researched: true, sources: ['https://example.test/a'] },
      target: {
        title: '项目群',
        conversationType: 'group',
        threadKey: 'group:cid-1:conv-9',
        targetId: 'target-9',
        conversationId: 'conv-9',
      },
      history: {
        status: 'ok',
        items: [
          {
            id: 'dws-in',
            direction: 'incoming',
            authorId: 'sender-dws-in',
            authorName: 'Sender dws-in',
            text: '你好',
            at: '2026-11-02T08:59:00.000Z',
          },
          {
            id: 'dws-out',
            direction: 'outgoing',
            authorId: 'assistant',
            authorName: 'assistant',
            text: '收到',
            at: '2026-11-02T09:00:00.000Z',
          },
        ],
      },
      createdAt: drafted.at,
      updatedAt: drafted.updatedAt,
    })
  })

  it('projects a direct-message peer only when the persisted thread proves one', async () => {
    const store = open()
    const { engine } = harness(store)
    const decision = draftOn(engine, {
      id: 'message-dm',
      kind: 'dm',
      threadKey: 'dm:user-1',
      targetId: 'user-1',
      conversationId: 'conv-dm',
      conversationType: 'direct',
      title: 'Alice',
      sender: { userId: 'user-1', nick: 'Alice', openDingTalkId: 'od-alice' },
    })
    const { reader } = historyReader({ 'dm:open:od-alice': [] })
    const page = await readReviewPage(store, {}, { history: reader })
    expect(page.items.map((item) => item.id)).toEqual([decision.id])
    expect(page.items[0]?.target).toEqual({
      title: 'Alice',
      conversationType: 'dm',
      threadKey: 'dm:user-1',
      targetId: 'user-1',
      conversationId: 'conv-dm',
      peer: 'open:od-alice',
    })
    expect(page.items[0]?.history).toEqual({ status: 'ok', items: [] })
  })

  it('keeps cards visible when context is missing, degrading only unproven history', async () => {
    const store = open()
    const { engine } = harness(store)
    const keep = draftOn(
      engine,
      {
        id: 'message-keep',
        threadKey: 'group:cid-1:conv-keep',
        conversationId: 'conv-keep',
        title: '保留',
      },
      '保留的草稿',
    )
    const noMessage = draftOn(
      engine,
      {
        id: 'message-gone',
        threadKey: 'group:cid-1:conv-gone',
        conversationId: 'conv-gone',
        title: '缺消息',
      },
      '缺消息的草稿',
    )
    const noThread = draftOn(
      engine,
      {
        id: 'message-nothread',
        threadKey: 'group:cid-1:conv-nothread',
        conversationId: 'conv-nothread',
        title: '缺线程',
      },
      '缺线程的草稿',
    )
    store.db.prepare('DELETE FROM messages WHERE id = ?').run('message-gone')
    store.db.prepare('DELETE FROM threads WHERE key = ?').run('group:cid-1:conv-nothread')
    const { reader, calls } = historyReader({
      'conv-keep': [historyMessage('conv-keep', 'keep-dws', '2026-11-02T08:00:00.000Z', '保留历史')],
      'conv-gone': [historyMessage('conv-gone', 'gone-dws', '2026-11-02T08:00:00.000Z', '不应读取')],
      'conv-nothread': [
        historyMessage('conv-nothread', 'nothread-dws', '2026-11-02T08:00:00.000Z', '缺线程仍读目标会话'),
      ],
    })

    const page = await readReviewPage(store, {}, { history: reader })
    const byId = new Map(page.items.map((item) => [item.id, item]))
    expect([...byId.keys()].sort()).toEqual([keep.id, noMessage.id, noThread.id].sort())
    expect(byId.get(keep.id)?.draft.text).toBe('保留的草稿')
    expect(byId.get(keep.id)?.target?.title).toBe('保留')
    expect(byId.get(keep.id)?.history.items.map((item) => item.id)).toEqual(['keep-dws'])
    expect(byId.get(noMessage.id)).toMatchObject({
      draft: { text: '缺消息的草稿' },
      target: null,
      history: { status: 'unavailable', items: [] },
    })
    // A missing thread leaves target null and no history target: approval is
    // disabled and history degrades instead of reading from a guessed target.
    expect(byId.get(noThread.id)).toMatchObject({
      draft: { text: '缺线程的草稿' },
      target: null,
      history: { status: 'unavailable', items: [] },
    })
    expect(byId.get(noThread.id)?.history.items).toEqual([])
    expect(calls.map((call) => targetKey(call.target)).sort()).toEqual(['conv-keep'])
  })

  it('refuses to project a target or history when the message and decision disagree', async () => {
    const store = open()
    const { engine } = harness(store)
    const decision = draftOn(engine, {
      id: 'message-mismatch',
      kind: 'group',
      threadKey: 'group:cid-1:conv-mismatch',
      conversationId: 'conv-mismatch',
    })
    store.db.prepare('UPDATE messages SET thread_key = ? WHERE id = ?').run('group:other', 'message-mismatch')
    const { reader, calls } = historyReader({
      'conv-mismatch': [historyMessage('conv-mismatch', 'mismatch-dws', '2026-11-02T08:00:00.000Z', '不应出现')],
    })
    const page = await readReviewPage(store, {}, { history: reader })
    expect(page.items.map((item) => item.id)).toEqual([decision.id])
    expect(page.items[0]?.target).toBeNull()
    expect(page.items[0]?.history).toEqual({ status: 'unavailable', items: [] })
    expect(calls).toEqual([])
  })

  it('degrades every card when no history reader is assembled, while listing stays readable', async () => {
    const store = open()
    const { engine } = harness(store)
    const decision = draftOn(engine, {
      id: 'message-noreader',
      threadKey: 'group:cid-1:conv-noreader',
      conversationId: 'conv-noreader',
      title: '无读取器',
      text: '本地入库消息',
    })
    const page = await readReviewPage(store)
    expect(page.items.map((item) => item.id)).toEqual([decision.id])
    expect(page.items[0]?.draft.text).toBe('好的')
    expect(page.items[0]?.target?.conversationId).toBe('conv-noreader')
    expect(page.items[0]?.history).toEqual({ status: 'unavailable', items: [] })
  })

  it('does not list drafted rows that have no readable draft object', async () => {
    const store = open()
    seedDecision(store, 'd-read', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-null', '2026-11-02T09:03:00.000Z', { draft: null })
    const page = await readReviewPage(store)
    expect(page.items.map((item) => item.id)).toEqual(['d-read'])
  })

  it('pages only readable drafts when malformed draft objects are interleaved', async () => {
    const store = open()
    const malformed: readonly { readonly id: string; readonly raw?: string; readonly draft?: unknown }[] = [
      { id: 'bad-empty', draft: {} },
      { id: 'bad-text-number', draft: { text: 42, researched: false, sources: [] } },
      { id: 'bad-text-null', draft: { text: null, researched: false, sources: [] } },
      { id: 'bad-researched', draft: { text: 'x', researched: 'no', sources: [] } },
      { id: 'bad-sources-string', draft: { text: 'x', researched: false, sources: 'nope' } },
      { id: 'bad-source-element', draft: { text: 'x', researched: false, sources: ['ok', 7] } },
      { id: 'bad-array', draft: [] },
      { id: 'bad-null', draft: null },
      { id: 'bad-raw-json', raw: '{not valid json' },
    ]
    type Entry = { readonly id: string; readonly good: boolean; readonly raw?: string; readonly draft?: unknown }
    const order: readonly Entry[] = [
      { id: 'bad-empty', good: false, draft: malformed[0]?.draft },
      { id: 'good-1', good: true },
      { id: 'bad-text-number', good: false, draft: malformed[1]?.draft },
      { id: 'bad-text-null', good: false, draft: malformed[2]?.draft },
      { id: 'bad-researched', good: false, draft: malformed[3]?.draft },
      { id: 'good-2', good: true },
      { id: 'bad-null', good: false, draft: null },
      { id: 'bad-sources-string', good: false, draft: malformed[4]?.draft },
      { id: 'good-3', good: true },
      { id: 'bad-source-element', good: false, draft: malformed[5]?.draft },
      { id: 'bad-array', good: false, draft: malformed[6]?.draft },
      {
        id: 'bad-raw-json',
        good: false,
        raw: '{not valid json',
        draft: { text: 'replaced', researched: false, sources: [] },
      },
      { id: 'good-4', good: true },
      { id: 'good-5', good: true },
      { id: 'bad-trailing-empty', good: false, draft: { text: 'x', sources: [] } },
      { id: 'good-6', good: true },
      { id: 'good-7', good: true },
      { id: 'bad-tail', good: false, draft: { text: 'x', researched: false } },
    ]
    const base = Date.parse('2026-11-02T11:59:00.000Z')
    order.forEach((entry, index) => {
      const updatedAt = new Date(base - index * 60_000).toISOString()
      seedDecision(store, entry.id, updatedAt, {
        draft: (entry.good ? { text: `草稿 ${entry.id}`, researched: true, sources: ['s1'] } : entry.draft) as
          | Decision['draft']
          | null,
      })
      if (entry.raw !== undefined) {
        store.db.prepare('UPDATE decisions SET draft_json = ? WHERE id = ?').run(entry.raw, entry.id)
      }
    })

    const collected: string[] = []
    let cursor: string | null = null
    let pages = 0
    const expected = order.filter((entry) => entry.good).map((entry) => entry.id)
    for (;;) {
      const page = await readReviewPage(store, { limit: 2, ...(cursor === null ? {} : { cursor }) })
      pages += 1
      expect(pages).toBeLessThanOrEqual(expected.length + 1)
      expect(page.items.length).toBeLessThanOrEqual(2)
      for (const item of page.items) {
        expect(expected, item.id).toContain(item.id)
        expect(collected).not.toContain(item.id)
        expect(item.draft).toEqual({ text: `草稿 ${item.id}`, researched: true, sources: ['s1'] })
        collected.push(item.id)
      }
      if (page.nextCursor === null) break
      const last = page.items.at(-1)
      expect(last).toBeDefined()
      if (last === undefined) throw new Error('a non-null cursor needs a last returned item')
      expect(decodeReviewCursor(page.nextCursor)).toEqual({ updatedAt: last.updatedAt, id: last.id })
      cursor = page.nextCursor
    }
    expect(collected).toEqual(expected)
    expect(collected).toEqual(['good-1', 'good-2', 'good-3', 'good-4', 'good-5', 'good-6', 'good-7'])
    expect(pages).toBe(4)
  })

  it('continues scanning past a full internal batch of malformed drafts without stalling pagination', async () => {
    const store = open()
    const base = Date.parse('2026-11-02T12:00:00.000Z')
    for (let index = 0; index < 36; index += 1) {
      seedDecision(store, `bad-${String(index).padStart(2, '0')}`, new Date(base - index * 60_000).toISOString(), {
        draft: { text: 99, researched: false, sources: [] } as unknown as Decision['draft'],
      })
    }
    for (let index = 0; index < 3; index += 1) {
      seedDecision(store, `good-${index + 1}`, new Date(base - (36 + index) * 60_000).toISOString(), {
        draft: { text: `可读 ${index + 1}`, researched: false, sources: [] },
      })
    }

    const first = await readReviewPage(store, { limit: 2 })
    expect(first.items.map((item) => item.id)).toEqual(['good-1', 'good-2'])
    expect(first.nextCursor).not.toBeNull()
    const second = await readReviewPage(store, { limit: 2, cursor: first.nextCursor as string })
    expect(second.items.map((item) => item.id)).toEqual(['good-3'])
    expect(second.nextCursor).toBeNull()
  })
})

describe('review history from the target conversation', () => {
  it('normalizes reader output to the latest five ascending, maps outgoing and keeps duplicate texts', async () => {
    const store = open()
    const { engine } = harness(store)
    const cid = 'conv-hist'
    const threadKey = 'group:cid-1:conv-hist'
    const card = draftOn(
      engine,
      {
        id: 'm-card',
        kind: 'group',
        threadKey,
        targetId: 'target-1',
        conversationId: cid,
        conversationType: 'group',
        title: '历史群',
        sender: { userId: 'user-card', nick: '卡片用户' },
        text: '卡片原消息',
      },
      '卡片草稿',
    )
    // Local rows with the same thread key are decoys: they never stand in for
    // the target conversation's real history.
    for (let index = 0; index < 3; index += 1) {
      engine.receive(
        inboundMessage({
          id: `local-decoy-${index}`,
          kind: 'group',
          threadKey,
          targetId: 'target-1',
          conversationId: cid,
          conversationType: 'group',
          title: '历史群',
          text: `本地旧消息 ${index}`,
          at: `2026-11-02T0${index}:00:00.000Z`,
          receivedAt: `2026-11-02T0${index}:00:00.000Z`,
        }),
      )
    }
    putOutbound(store, {
      id: 'local-outbound-decoy',
      threadKey,
      status: 'sent',
      sentAt: '2026-11-02T05:00:00.000Z',
      text: '本地出站旧消息',
      target: { kind: 'group', conversationId: cid },
    })

    const remote = [
      // Reader returns newest first and more than five: normalization must sort,
      // cut to the latest five and keep duplicate texts from distinct ids.
      historyMessage(cid, 'r7', '2026-11-02T07:00:00.000Z', '最新'),
      historyMessage(cid, 'r6', '2026-11-02T06:00:00.000Z', '重复文本'),
      historyMessage(cid, 'r5', '2026-11-02T05:00:00.000Z', '重复文本', {
        outgoing: true,
        senderId: 'bot',
        senderName: '鲸鱼酱',
      }),
      historyMessage(cid, 'r4', '2026-11-02T04:00:00.000Z', '四'),
      historyMessage(cid, 'r3', '2026-11-02T03:00:00.000Z', '三'),
      historyMessage(cid, 'r2', '2026-11-02T02:00:00.000Z', '二'),
      historyMessage(cid, 'r1', '2026-11-02T01:00:00.000Z', '一'),
    ]
    const { reader, calls } = historyReader({ [cid]: remote })
    const page = await readReviewPage(store, {}, { history: reader })
    expect(calls).toEqual([{ target: { kind: 'group', conversationId: cid }, limit: 5 }])
    expect(page.items).toHaveLength(1)
    const history = page.items[0]?.history
    expect(history?.status).toBe('ok')
    expect(history?.items.map((item) => item.id)).toEqual(['r3', 'r4', 'r5', 'r6', 'r7'])
    expect(history?.items.map((item) => item.at)).toEqual([
      '2026-11-02T03:00:00.000Z',
      '2026-11-02T04:00:00.000Z',
      '2026-11-02T05:00:00.000Z',
      '2026-11-02T06:00:00.000Z',
      '2026-11-02T07:00:00.000Z',
    ])
    const duplicateItems = history?.items.filter((item) => item.text === '重复文本') ?? []
    expect(duplicateItems).toHaveLength(2)
    expect(history?.items.find((item) => item.id === 'r5')).toEqual({
      id: 'r5',
      direction: 'outgoing',
      authorId: 'assistant',
      authorName: 'assistant',
      text: '重复文本',
      at: '2026-11-02T05:00:00.000Z',
    })
    expect(history?.items.find((item) => item.id === 'r3')).toEqual({
      id: 'r3',
      direction: 'incoming',
      authorId: 'sender-r3',
      authorName: 'Sender r3',
      text: '三',
      at: '2026-11-02T03:00:00.000Z',
    })
    // None of the persisted local messages or outbound row leak into history.
    const ids = history?.items.map((item) => item.id) ?? []
    expect(ids).not.toContain('m-card')
    expect(ids).not.toContain('local-outbound-decoy')
    expect(ids.some((id) => id.startsWith('local-decoy'))).toBe(false)
    expect(history?.items.map((item) => item.text)).not.toContain('本地出站旧消息')
    expect(card.id).toBe(page.items[0]?.id)
  })

  it('isolates same-thread_key cards by conversationId and ignores local/outbound tables', async () => {
    const store = open()
    const { engine } = harness(store)
    const sharedThreadKey = 'group:cid-shared:thread'
    const cardA = draftOn(
      engine,
      {
        id: 'message-shared-a',
        kind: 'group',
        threadKey: sharedThreadKey,
        targetId: 'target-1',
        conversationId: 'cid-a',
        conversationType: 'group',
        title: '共享键',
        text: '本地 A',
      },
      '草稿 A',
    )
    const cardB = draftOn(
      engine,
      {
        id: 'message-shared-b',
        kind: 'group',
        threadKey: sharedThreadKey,
        targetId: 'target-1',
        conversationId: 'cid-b',
        conversationType: 'group',
        title: '共享键',
        text: '本地 B',
      },
      '草稿 B',
    )
    putOutbound(store, {
      id: 'decoy-out-a',
      threadKey: sharedThreadKey,
      status: 'sent',
      sentAt: '2026-11-02T10:00:00.000Z',
      text: '本地出站冒充 A',
      target: { kind: 'group', conversationId: 'cid-a' },
    })
    const { reader, calls } = historyReader({
      'cid-a': [historyMessage('cid-a', 'a-dws', '2026-11-02T08:00:00.000Z', '目标 A 的真实历史')],
      'cid-b': [historyMessage('cid-b', 'b-dws', '2026-11-02T09:00:00.000Z', '目标 B 的真实历史')],
    })
    // The old implementation depended on the outbound table; history must work
    // even when that table is unavailable because review no longer reads it.
    store.db.exec('ALTER TABLE outbound RENAME TO outbound_unavailable')
    const page = await readReviewPage(store, {}, { history: reader }).finally(() => {
      store.db.exec('ALTER TABLE outbound_unavailable RENAME TO outbound')
    })
    const byId = new Map(page.items.map((item) => [item.id, item]))
    expect([...byId.keys()].sort()).toEqual([cardA.id, cardB.id].sort())
    expect(byId.get(cardA.id)?.history.items.map((item) => item.id)).toEqual(['a-dws'])
    expect(byId.get(cardA.id)?.history.items.map((item) => item.text)).toEqual(['目标 A 的真实历史'])
    expect(byId.get(cardB.id)?.history.items.map((item) => item.id)).toEqual(['b-dws'])
    expect(byId.get(cardB.id)?.history.items.map((item) => item.text)).toEqual(['目标 B 的真实历史'])
    expect(byId.get(cardA.id)?.history.items.some((item) => item.id === 'decoy-out-a')).toBe(false)
    expect(calls.map((call) => targetKey(call.target)).sort()).toEqual(['cid-a', 'cid-b'])
  })

  it('reads DM history by proven peer (open id or user id), accepts a returned actual cid, and isolates DM targets', async () => {
    const store = open()
    const { engine } = harness(store)
    const openCardA = draftOn(
      engine,
      {
        id: 'm-dm-open-1',
        kind: 'dm',
        threadKey: 'dm:user-dm-open',
        targetId: 'user-dm-open',
        conversationId: 'DO2-stored-open-1',
        conversationType: 'direct',
        title: 'DM Open',
        sender: { userId: 'user-dm-open', nick: 'DM Open', openDingTalkId: 'od-dm-open' },
      },
      'DM 草稿 A',
    )
    const openCardB = draftOn(
      engine,
      {
        id: 'm-dm-open-2',
        kind: 'dm',
        threadKey: 'dm:user-dm-open',
        targetId: 'user-dm-open',
        conversationId: 'DO2-stored-open-2',
        conversationType: 'direct',
        title: 'DM Open',
        sender: { userId: 'user-dm-open', nick: 'DM Open', openDingTalkId: 'od-dm-open' },
      },
      'DM 草稿 B',
    )
    const plainCard = draftOn(
      engine,
      {
        id: 'm-dm-plain',
        kind: 'dm',
        threadKey: 'dm:user-plain',
        targetId: 'user-plain',
        conversationId: 'DO2-stored-plain',
        conversationType: 'direct',
        title: 'Plain DM',
        sender: { userId: 'user-plain', nick: 'Plain' },
      },
      '普通 DM 草稿',
    )
    const noPeerCard = draftOn(
      engine,
      {
        id: 'm-dm-nopeer',
        kind: 'dm',
        threadKey: 'dm:no-peer',
        targetId: 'no-peer',
        conversationId: 'DO2-stored-nopeer',
        conversationType: 'direct',
        title: '无 peer',
        sender: { userId: '', nick: '' },
      },
      '无 peer 草稿',
    )
    const noThreadCard = draftOn(
      engine,
      {
        id: 'm-dm-nothread',
        kind: 'dm',
        threadKey: 'dm:user-dm-gone',
        targetId: 'user-dm-gone',
        conversationId: 'DO2-stored-gone',
        conversationType: 'direct',
        title: '缺 DM 线程',
        sender: { userId: 'user-dm-gone', nick: 'Gone', openDingTalkId: 'od-dm-gone' },
      },
      '缺线程 DM 草稿',
    )
    store.db.prepare('DELETE FROM threads WHERE key = ?').run('dm:user-dm-gone')
    const mixedCidCard = draftOn(
      engine,
      {
        id: 'm-dm-mixed',
        kind: 'dm',
        threadKey: 'dm:user-mixed',
        targetId: 'user-mixed',
        conversationId: 'DO2-stored-mixed',
        conversationType: 'direct',
        title: '混合 cid',
        sender: { userId: 'user-mixed', nick: 'Mixed', openDingTalkId: 'od-mixed' },
      },
      '混合 cid 草稿',
    )
    const { reader, calls } = historyReader({
      'dm:open:od-dm-open': [
        historyMessage('cidRkV-real-dm', 'dm-real-new', '2026-11-02T08:01:00.000Z', 'DM 真实较新', {
          outgoing: true,
        }),
        historyMessage('cidRkV-real-dm', 'dm-real-old', '2026-11-02T08:00:00.000Z', 'DM 真实较早'),
      ],
      'dm:user-plain': [
        historyMessage('cid-plain-actual', 'plain-real', '2026-11-02T08:02:00.000Z', '普通 DM 真实历史'),
      ],
      'dm:open:od-mixed': [
        historyMessage('cid-mixed-a', 'mixed-a', '2026-11-02T08:00:00.000Z', 'A 会话'),
        historyMessage('cid-mixed-b', 'mixed-b', '2026-11-02T08:01:00.000Z', 'B 会话'),
      ],
    })
    const page = await readReviewPage(store, {}, { history: reader })
    const byId = new Map(page.items.map((item) => [item.id, item]))

    // Two DM cards for the same proven peer dedupe to one read; the stored
    // conversation ids may differ from each other and from the response cid.
    const openCalls = calls.filter((call) => targetKey(call.target) === 'dm:open:od-dm-open')
    expect(openCalls).toHaveLength(1)
    expect(openCalls[0]?.limit).toBe(5)
    expect(openCalls[0]?.target).toMatchObject({ kind: 'dm', peer: 'open:od-dm-open' })
    for (const card of [openCardA, openCardB]) {
      expect(byId.get(card.id)?.history).toEqual({
        status: 'ok',
        items: [
          {
            id: 'dm-real-old',
            direction: 'incoming',
            authorId: 'sender-dm-real-old',
            authorName: 'Sender dm-real-old',
            text: 'DM 真实较早',
            at: '2026-11-02T08:00:00.000Z',
          },
          {
            id: 'dm-real-new',
            direction: 'outgoing',
            authorId: 'assistant',
            authorName: 'assistant',
            text: 'DM 真实较新',
            at: '2026-11-02T08:01:00.000Z',
          },
        ],
      })
    }

    // A DM with only a userId is read via that user id (--user path).
    expect(calls.find((call) => targetKey(call.target) === 'dm:user-plain')?.target).toEqual({
      kind: 'dm',
      peer: 'user-plain',
      conversationId: 'DO2-stored-plain',
    })
    expect(byId.get(plainCard.id)?.history).toMatchObject({
      status: 'ok',
      items: [{ id: 'plain-real', text: '普通 DM 真实历史' }],
    })

    // Unproven peer, missing DM thread and mixed returned conversation ids
    // all degrade only their own card to unavailable without reader guessing.
    expect(byId.get(noPeerCard.id)).toMatchObject({
      target: { conversationType: 'dm', conversationId: 'DO2-stored-nopeer' },
      history: { status: 'unavailable', items: [] },
    })
    expect(byId.get(noPeerCard.id)?.target?.peer).toBeUndefined()
    expect(byId.get(noThreadCard.id)).toMatchObject({
      target: null,
      history: { status: 'unavailable', items: [] },
    })
    expect(byId.get(mixedCidCard.id)?.history).toEqual({ status: 'unavailable', items: [] })
    expect(calls.map((call) => targetKey(call.target)).sort()).toEqual([
      'dm:open:od-dm-open',
      'dm:open:od-mixed',
      'dm:user-plain',
    ])
  })

  it('preserves reader same-second order (never sorts by id) and keeps the latest five by input order', async () => {
    const store = open()
    const { engine } = harness(store)
    const cid = 'cid-same-second'
    draftOn(engine, { id: 'm-same', threadKey: 'group:same', conversationId: cid, title: '同秒' }, '同秒草稿')
    const t0 = '2026-11-02T07:59:00.000Z'
    const t1 = '2026-11-02T08:00:00.000Z'
    const t2 = '2026-11-02T08:01:00.000Z'
    const t3 = '2026-11-02T08:02:00.000Z'
    const t4 = '2026-11-02T08:03:00.000Z'
    const rawReader: ReviewHistoryReader = {
      async recentMessages(target) {
        expect(target).toEqual({ kind: 'group', conversationId: cid })
        // Reader order is authoritative within one second: z is older than a.
        return [
          historyMessage(cid, 'drop-old', t0, '超出最新五条'),
          historyMessage(cid, 'z', t1, '同秒较旧 z'),
          historyMessage(cid, 'a', t1, '同秒较新 a'),
          historyMessage(cid, 'c', t2, '三'),
          historyMessage(cid, 'b', t3, '四'),
          historyMessage(cid, 'a-last', t4, '五'),
        ]
      },
    }
    const page = await readReviewPage(store, {}, { history: rawReader })
    expect(page.items).toHaveLength(1)
    expect(page.items[0]?.history.status).toBe('ok')
    expect(page.items[0]?.history.items.map((item) => item.id)).toEqual(['z', 'a', 'c', 'b', 'a-last'])
    expect(page.items[0]?.history.items.map((item) => item.at)).toEqual([t1, t1, t2, t3, t4])
  })

  it('reads each conversation once per page and degrades only the failing conversation', async () => {
    const cidFail = 'cid-fail'
    const store = open()
    const { engine } = harness(store)
    const cards = [
      draftOn(engine, { id: 'm-a1', threadKey: 'group:a1', conversationId: 'cid-a', title: 'A1' }, 'A1'),
      draftOn(engine, { id: 'm-a2', threadKey: 'group:a2', conversationId: 'cid-a', title: 'A2' }, 'A2'),
      draftOn(engine, { id: 'm-b1', threadKey: 'group:b1', conversationId: cidFail, title: 'B' }, 'B'),
      draftOn(engine, { id: 'm-c1', threadKey: 'group:c1', conversationId: 'cid-c', title: 'C' }, 'C'),
    ]
    const { reader, calls } = historyReader({
      'cid-a': [historyMessage('cid-a', 'a-dws', '2026-11-02T08:00:00.000Z', 'A 历史')],
      [cidFail]: new Error('dws read failed'),
      'cid-c': [historyMessage('cid-c', 'c-dws', '2026-11-02T09:00:00.000Z', 'C 历史')],
    })
    const page = await readReviewPage(store, {}, { history: reader })
    expect(calls.map((call) => targetKey(call.target)).sort()).toEqual(['cid-a', 'cid-c', cidFail])
    expect(calls).toHaveLength(3)
    const byId = new Map(page.items.map((item) => [item.id, item]))
    expect(byId.get(cards[0]!.id)?.history).toMatchObject({
      status: 'ok',
      items: [{ id: 'a-dws', text: 'A 历史' }],
    })
    expect(byId.get(cards[1]!.id)?.history).toMatchObject({
      status: 'ok',
      items: [{ id: 'a-dws', text: 'A 历史' }],
    })
    // Each card receives its own items array and item copies for the same
    // deduped conversation result.
    const firstHistory = byId.get(cards[0]!.id)?.history.items
    const secondHistory = byId.get(cards[1]!.id)?.history.items
    expect(firstHistory).toEqual(secondHistory)
    expect(firstHistory).not.toBe(secondHistory)
    expect(firstHistory?.[0]).not.toBe(secondHistory?.[0])
    expect(byId.get(cards[2]!.id)?.history).toEqual({ status: 'unavailable', items: [] })
    expect(byId.get(cards[2]!.id)?.draft.text).toBe('B')
    expect(byId.get(cards[2]!.id)?.target?.conversationId).toBe(cidFail)
    expect(byId.get(cards[3]!.id)?.history).toMatchObject({
      status: 'ok',
      items: [{ id: 'c-dws', text: 'C 历史' }],
    })
  })

  it('marks a conversation unavailable when the reader returns malformed or cross-conversation items', async () => {
    const store = open()
    const { engine } = harness(store)
    draftOn(engine, { id: 'm-ok', threadKey: 'group:ok', conversationId: 'cid-ok', title: 'OK' }, 'OK')
    draftOn(engine, { id: 'm-bad1', threadKey: 'group:bad1', conversationId: 'cid-bad1', title: 'BAD1' }, 'BAD1')
    draftOn(engine, { id: 'm-bad2', threadKey: 'group:bad2', conversationId: 'cid-bad2', title: 'BAD2' }, 'BAD2')
    draftOn(engine, { id: 'm-bad3', threadKey: 'group:bad3', conversationId: 'cid-bad3', title: 'BAD3' }, 'BAD3')
    draftOn(engine, { id: 'm-bad4', threadKey: 'group:bad4', conversationId: 'cid-bad4', title: 'BAD4' }, 'BAD4')
    draftOn(engine, { id: 'm-bad5', threadKey: 'group:bad5', conversationId: 'cid-bad5', title: 'BAD5' }, 'BAD5')
    const rawReader: ReviewHistoryReader = {
      async recentMessages(target) {
        const conversationId = target.kind === 'group' ? target.conversationId : target.peer
        if (conversationId === 'cid-ok') {
          return [
            historyMessage('cid-ok', 'ok-2', '2026-11-02T10:00:00.000Z', '二'),
            historyMessage('cid-ok', 'ok-1', '2026-11-02T09:00:00.000Z', '一'),
          ]
        }
        if (conversationId === 'cid-bad1') return 'not-an-array' as unknown as ChannelHistoryMessage[]
        if (conversationId === 'cid-bad2') {
          return [
            historyMessage('cid-bad2', 'bad2-1', '2026-11-02T09:00:00.000Z', '1'),
            historyMessage('other-conversation', 'bad2-2', '2026-11-02T10:00:00.000Z', '越界'),
          ]
        }
        if (conversationId === 'cid-bad3') {
          return [
            {
              id: 'bad3-1',
              conversationId: 'cid-bad3',
              senderId: 'u',
              senderName: 'U',
              text: '缺时间',
              at: 'not-a-time',
              outgoing: false,
            },
          ]
        }
        if (conversationId === 'cid-bad5') {
          return [
            {
              id: '   ',
              conversationId: 'cid-bad5',
              senderId: 'u',
              senderName: 'U',
              text: '空白 id',
              at: '2026-11-02T09:00:00.000Z',
              outgoing: false,
            },
          ]
        }
        return [
          {
            id: 'bad4-1',
            conversationId: 'cid-bad4',
            senderId: '',
            senderName: 'U',
            text: '缺发送者',
            at: '2026-11-02T09:00:00.000Z',
            outgoing: false,
          },
        ]
      },
    }
    const page = await readReviewPage(store, {}, { history: rawReader })
    const byConversation = new Map(page.items.map((item) => [item.target?.conversationId ?? '', item]))
    expect(byConversation.get('cid-ok')?.history.items.map((item) => item.id)).toEqual(['ok-1', 'ok-2'])
    for (const cid of ['cid-bad1', 'cid-bad2', 'cid-bad3', 'cid-bad4', 'cid-bad5']) {
      expect(byConversation.get(cid)?.history, cid).toEqual({ status: 'unavailable', items: [] })
      const expectedDraft =
        cid === 'cid-bad1'
          ? 'BAD1'
          : cid === 'cid-bad2'
            ? 'BAD2'
            : cid === 'cid-bad3'
              ? 'BAD3'
              : cid === 'cid-bad4'
                ? 'BAD4'
                : 'BAD5'
      expect(byConversation.get(cid)?.draft.text, cid).toBe(expectedDraft)
    }
  })

  it('bounds concurrent history reads to 8 by default', async () => {
    const store = open()
    const { engine } = harness(store)
    for (let index = 0; index < 10; index += 1) {
      const cid = `cid-conc-${index}`
      draftOn(
        engine,
        {
          id: `m-conc-${index}`,
          threadKey: `group:conc-${index}`,
          conversationId: cid,
          title: `并发 ${index}`,
        },
        `草稿 ${index}`,
      )
    }
    let active = 0
    let maxActive = 0
    const reader: ReviewHistoryReader = {
      async recentMessages(target) {
        const conversationId = target.kind === 'group' ? target.conversationId : target.peer
        active += 1
        maxActive = Math.max(maxActive, active)
        await new Promise<void>((resolve) => setTimeout(resolve, 20))
        active -= 1
        return [historyMessage(conversationId, `id-${conversationId}`, '2026-11-02T08:00:00.000Z', '并发历史')]
      },
    }
    const page = await readReviewPage(store, { limit: 100 }, { history: reader })
    expect(page.items).toHaveLength(10)
    expect(maxActive).toBe(8)
    expect(active).toBe(0)
    for (const item of page.items) {
      expect(item.history.status).toBe('ok')
      expect(item.history.items[0]?.id).toBe(`id-${item.target?.conversationId}`)
    }
  })

  it('times out a hung conversation read without losing successful results', async () => {
    const store = open()
    const { engine } = harness(store)
    draftOn(engine, { id: 'm-fast', threadKey: 'group:fast', conversationId: 'cid-fast', title: '快' }, '快')
    draftOn(engine, { id: 'm-hang', threadKey: 'group:hang', conversationId: 'cid-hang', title: '慢' }, '慢')
    const reader: ReviewHistoryReader = {
      recentMessages(target) {
        const conversationId = target.kind === 'group' ? target.conversationId : target.peer
        if (conversationId === 'cid-hang') return new Promise<never>(() => undefined)
        return Promise.resolve([historyMessage(conversationId, 'fast-dws', '2026-11-02T08:00:00.000Z', '快速成功')])
      },
    }
    const started = Date.now()
    const page = await readReviewPage(store, {}, { history: reader, historyTimeoutMs: 40, historyDeadlineMs: 500 })
    expect(Date.now() - started).toBeLessThan(400)
    const byConversation = new Map(page.items.map((item) => [item.target?.conversationId ?? '', item]))
    expect(byConversation.get('cid-fast')?.history).toMatchObject({
      status: 'ok',
      items: [{ id: 'fast-dws', text: '快速成功' }],
    })
    expect(byConversation.get('cid-hang')?.history).toEqual({ status: 'unavailable', items: [] })
  })

  it('ignores late reader resolve/reject after timeout without changing degraded results', async () => {
    const store = open()
    const { engine } = harness(store)
    draftOn(
      engine,
      { id: 'm-late1', threadKey: 'group:late1', conversationId: 'cid-late-resolve', title: '迟到成功' },
      'A',
    )
    draftOn(
      engine,
      { id: 'm-late2', threadKey: 'group:late2', conversationId: 'cid-late-reject', title: '迟到失败' },
      'B',
    )
    let resolveLate: ((messages: readonly ChannelHistoryMessage[]) => void) | undefined
    let rejectLate: ((error: Error) => void) | undefined
    const reader: ReviewHistoryReader = {
      recentMessages(target) {
        const conversationId = target.kind === 'group' ? target.conversationId : target.peer
        if (conversationId === 'cid-late-resolve') {
          return new Promise((resolve) => {
            resolveLate = resolve
          })
        }
        return new Promise((_resolve, reject) => {
          rejectLate = reject
        })
      },
    }
    const page = await readReviewPage(store, {}, { history: reader, historyTimeoutMs: 20, historyDeadlineMs: 500 })
    const byConversation = new Map(page.items.map((item) => [item.target?.conversationId ?? '', item]))
    expect(byConversation.get('cid-late-resolve')?.history).toEqual({ status: 'unavailable', items: [] })
    expect(byConversation.get('cid-late-reject')?.history).toEqual({ status: 'unavailable', items: [] })

    resolveLate?.([historyMessage('cid-late-resolve', 'late', '2026-11-02T08:00:00.000Z', '迟到的历史')])
    rejectLate?.(new Error('late rejection must be observed and ignored'))
    await new Promise<void>((resolve) => setTimeout(resolve, 30))
    expect(byConversation.get('cid-late-resolve')?.history).toEqual({ status: 'unavailable', items: [] })
    expect(byConversation.get('cid-late-reject')?.history).toEqual({ status: 'unavailable', items: [] })
  })

  it('degrades conversations remaining after the whole-page deadline but keeps completed ones', async () => {
    const store = open()
    const { engine } = harness(store)
    draftOn(engine, { id: 'm-w1', threadKey: 'group:w1', conversationId: 'cid-w1', title: 'W1' }, 'W1')
    draftOn(engine, { id: 'm-w2', threadKey: 'group:w2', conversationId: 'cid-w2', title: 'W2' }, 'W2')
    draftOn(engine, { id: 'm-w3', threadKey: 'group:w3', conversationId: 'cid-w3', title: 'W3' }, 'W3')
    const reader: ReviewHistoryReader = {
      recentMessages(target) {
        const conversationId = target.kind === 'group' ? target.conversationId : target.peer
        // Ties on updatedAt order cards by decision id DESC, so cid-w3 reads first.
        if (conversationId === 'cid-w3') {
          return Promise.resolve([historyMessage(conversationId, 'w3-dws', '2026-11-02T08:00:00.000Z', '先完成')])
        }
        return new Promise<never>(() => undefined)
      },
    }
    const started = Date.now()
    const page = await readReviewPage(
      store,
      {},
      { history: reader, historyConcurrency: 1, historyTimeoutMs: 500, historyDeadlineMs: 30 },
    )
    expect(Date.now() - started).toBeLessThan(400)
    const byConversation = new Map(page.items.map((item) => [item.target?.conversationId ?? '', item]))
    // The first read resolved before the deadline; queued reads are cut off.
    expect(byConversation.get('cid-w3')?.history).toMatchObject({
      status: 'ok',
      items: [{ id: 'w3-dws', text: '先完成' }],
    })
    expect(byConversation.get('cid-w2')?.history).toEqual({ status: 'unavailable', items: [] })
    expect(byConversation.get('cid-w1')?.history).toEqual({ status: 'unavailable', items: [] })
  })

  it('keeps an empty conversation history ok and unavailable cards readable', async () => {
    const store = open()
    const { engine } = harness(store)
    const emptyCard = draftOn(
      engine,
      { id: 'm-empty', threadKey: 'group:empty', conversationId: 'cid-empty', title: '空' },
      '空历史草稿',
    )
    const { reader } = historyReader({ 'cid-empty': [] })
    const page = await readReviewPage(store, {}, { history: reader })
    expect(page.items).toHaveLength(1)
    expect(page.items[0]).toMatchObject({
      id: emptyCard.id,
      draft: { text: '空历史草稿' },
      history: { status: 'ok', items: [] },
    })
  })

  it('loads a whole page with a bounded number of DB queries and deduped history reads', async () => {
    const small = open('small')
    const large = open('large')
    const seed = (store: Store, count: number) => {
      const { engine } = harness(store)
      for (let index = 0; index < count; index += 1) {
        const conversationId = `conv-${index % 7}`
        const threadKey = `group:cid-1:${conversationId}`
        draftOn(
          engine,
          {
            id: `msg-${index}`,
            kind: 'group',
            threadKey,
            conversationId,
            at: `2026-11-02T01:${String(index).padStart(2, '0')}:00.000Z`,
          },
          `草稿 ${index}`,
        )
        putOutbound(store, {
          id: `o-${index}`,
          threadKey,
          status: 'sent',
          sentAt: `2026-11-02T02:${String(index).padStart(2, '0')}:00.000Z`,
          target: { kind: 'group', conversationId },
        })
      }
    }
    seed(small, 1)
    seed(large, 24)

    const measure = async (store: Store, limit: number) => {
      let queries = 0
      const db = store.db as unknown as { prepare: (sql: string) => unknown }
      const original = db.prepare
      db.prepare = function (this: unknown, sql: string) {
        queries += 1
        return original.call(this, sql)
      }
      const { reader, calls } = historyReader({
        'conv-0': [historyMessage('conv-0', 'h0', '2026-11-02T08:00:00.000Z', 'h0')],
        'conv-1': [historyMessage('conv-1', 'h1', '2026-11-02T08:00:00.000Z', 'h1')],
        'conv-2': [historyMessage('conv-2', 'h2', '2026-11-02T08:00:00.000Z', 'h2')],
        'conv-3': [historyMessage('conv-3', 'h3', '2026-11-02T08:00:00.000Z', 'h3')],
        'conv-4': [historyMessage('conv-4', 'h4', '2026-11-02T08:00:00.000Z', 'h4')],
        'conv-5': [historyMessage('conv-5', 'h5', '2026-11-02T08:00:00.000Z', 'h5')],
        'conv-6': [historyMessage('conv-6', 'h6', '2026-11-02T08:00:00.000Z', 'h6')],
      })
      try {
        const page = await readReviewPage(store, { limit }, { history: reader })
        expect(page.items).toHaveLength(limit)
        return { queries, historyCalls: calls }
      } finally {
        db.prepare = original
      }
    }

    const smallMeasured = await measure(small, 1)
    const largeMeasured = await measure(large, 24)
    expect(smallMeasured.queries).toBeLessThanOrEqual(6)
    expect(largeMeasured.queries).toBe(smallMeasured.queries)
    expect(smallMeasured.historyCalls.map((call) => targetKey(call.target))).toEqual(['conv-0'])
    expect(largeMeasured.historyCalls.map((call) => targetKey(call.target)).sort()).toEqual([
      'conv-0',
      'conv-1',
      'conv-2',
      'conv-3',
      'conv-4',
      'conv-5',
      'conv-6',
    ])
  })
})
