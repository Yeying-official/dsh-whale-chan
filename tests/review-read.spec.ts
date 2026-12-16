import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Decision, InboundMessage, Outbound } from '../src/core/index.ts'
import { Engine } from '../src/core/index.ts'
import {
  REVIEW_HISTORY_LIMIT,
  ReviewQueryError,
  decodeReviewCursor,
  encodeReviewCursor,
  readReviewPage,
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

describe('review page selection and keyset cursor', () => {
  it('lists only drafted decisions ordered by updatedAt DESC then id DESC', () => {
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

    const page = readReviewPage(store, { limit: 100 })
    expect(page.items.map((item) => item.id)).toEqual(['d-a', 'd-d', 'd-c', 'd-b', 'd-e'])
    expect(page.nextCursor).toBeNull()
    expect(page.items[0]).toMatchObject({
      id: 'd-a',
      createdAt: '2026-11-02T09:03:00.000Z',
      updatedAt: '2026-11-02T09:03:00.000Z',
    })
    // Credentials, outbound ids and other decision fields are not part of the wire item.
    expect(Object.keys(page.items[0] ?? {}).sort()).toEqual([
      'createdAt',
      'draft',
      'history',
      'id',
      'target',
      'updatedAt',
    ])
  })

  it('walks pages with an opaque keyset cursor and no repeats or gaps across ties', () => {
    const store = open()
    seedDecision(store, 'd-a', '2026-11-02T09:03:00.000Z')
    seedDecision(store, 'd-b', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-c', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-d', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-e', '2026-11-02T09:01:00.000Z')

    const first = readReviewPage(store, { limit: 2 })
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
    const second = readReviewPage(store, { limit: 2, cursor: first.nextCursor as string })
    expect(second.items.map((item) => item.id)).toEqual(['d-c', 'd-b'])
    const third = readReviewPage(store, { limit: 2, cursor: second.nextCursor as string })
    expect(third.items.map((item) => item.id)).toEqual(['d-e'])
    expect(third.nextCursor).toBeNull()

    const seen = [...first.items, ...second.items, ...third.items].map((item) => item.id)
    expect(new Set(seen).size).toBe(seen.length)
  })

  it('defaults to 20 per page, accepts the 1..100 boundary and ends exactly on a full page', () => {
    const store = open()
    for (let index = 0; index < 21; index += 1) {
      seedDecision(
        store,
        `d-${String(index).padStart(2, '0')}`,
        `2026-11-02T09:${String(index).padStart(2, '0')}:00.000Z`,
      )
    }
    const first = readReviewPage(store)
    expect(first.items).toHaveLength(20)
    expect(first.nextCursor).not.toBeNull()
    const rest = readReviewPage(store, { cursor: first.nextCursor as string })
    expect(rest.items.map((item) => item.id)).toEqual(['d-00'])
    expect(rest.nextCursor).toBeNull()

    const one = readReviewPage(store, { limit: 1 })
    expect(one.items).toHaveLength(1)
    const hundred = readReviewPage(store, { limit: 100 })
    expect(hundred.items).toHaveLength(21)
    expect(hundred.nextCursor).toBeNull()
  })

  it('rejects invalid limits strictly instead of falling back to a default', () => {
    const store = open()
    for (const limit of [0, -1, 101, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => readReviewPage(store, { limit }), String(limit)).toThrowError(ReviewQueryError)
      try {
        readReviewPage(store, { limit })
      } catch (error) {
        expect(error).toMatchObject({ code: 'invalid_query' })
      }
    }
  })

  it('rejects malformed, tampered and sort-mismatched cursors', () => {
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
      // Parseable but not the canonical UTC `toISOString()` spelling: its
      // lexicographic order would not match the stored keyset ordering.
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02T09:02:00Z', i: 'd-d' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02T17:02:00.000+08:00', i: 'd-d' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02 09:02:00.000Z', i: 'd-d' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02T09:02:00.000Z', i: '' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02T09:02:00.000Z' }),
      forged({ v: 1, s: 'updatedAt:desc,id:desc', u: '2026-11-02T09:02:00.000Z', i: 'd-d', extra: 1 }),
    ]
    for (const cursor of badCursors) {
      expect(() => readReviewPage(store, { cursor }), cursor).toThrowError(ReviewQueryError)
    }
    expect(() => readReviewPage(store, { cursor: valid })).not.toThrow()
    expect(() => decodeReviewCursor(encodeReviewCursor({ updatedAt: '2026-11-02T09:02:00Z', id: 'd-d' }))).toThrowError(
      ReviewQueryError,
    )
  })
})

describe('review card projection', () => {
  it('projects the persisted draft verbatim and the target from the persisted message and thread', () => {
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

    const page = readReviewPage(store)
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
            id: 'message-draft',
            direction: 'incoming',
            authorId: 'user-1',
            authorName: 'Alice',
            text: '你好',
            at: '2026-11-02T08:59:00.000Z',
          },
        ],
      },
      createdAt: drafted.at,
      updatedAt: drafted.updatedAt,
    })
  })

  it('projects a direct-message peer only when the persisted thread proves one', () => {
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
    const page = readReviewPage(store)
    expect(page.items.map((item) => item.id)).toEqual([decision.id])
    expect(page.items[0]?.target).toEqual({
      title: 'Alice',
      conversationType: 'dm',
      threadKey: 'dm:user-1',
      targetId: 'user-1',
      conversationId: 'conv-dm',
      peer: 'open:od-alice',
    })
  })

  it('keeps the card with target null when its message or thread is missing, without failing the page', () => {
    const store = open()
    const { engine } = harness(store)
    const keep = draftOn(
      engine,
      { id: 'message-keep', threadKey: 'group:cid-1:conv-keep', title: '保留' },
      '保留的草稿',
    )
    const noMessage = draftOn(
      engine,
      { id: 'message-gone', threadKey: 'group:cid-1:conv-gone', conversationId: 'conv-gone', title: '缺消息' },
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

    const page = readReviewPage(store)
    const byId = new Map(page.items.map((item) => [item.id, item]))
    expect([...byId.keys()].sort()).toEqual([keep.id, noMessage.id, noThread.id].sort())
    expect(byId.get(keep.id)?.draft.text).toBe('保留的草稿')
    expect(byId.get(keep.id)?.target?.title).toBe('保留')
    expect(byId.get(noMessage.id)).toMatchObject({
      draft: { text: '缺消息的草稿' },
      target: null,
    })
    expect(byId.get(noThread.id)).toMatchObject({
      draft: { text: '缺线程的草稿' },
      target: null,
    })
    // Missing context does not erase the independently readable incoming history.
    expect(byId.get(noThread.id)?.history.status).toBe('ok')
    expect(byId.get(noThread.id)?.history.items.map((item) => item.id)).toEqual(['message-nothread'])
  })

  it('refuses to project a target when the message and thread disagree', () => {
    const store = open()
    const { engine } = harness(store)
    const decision = draftOn(engine, {
      id: 'message-mismatch',
      kind: 'group',
      threadKey: 'group:cid-1:conv-mismatch',
      conversationId: 'conv-mismatch',
    })
    // Move the persisted message to another thread than the decision's.
    store.db.prepare('UPDATE messages SET thread_key = ? WHERE id = ?').run('group:other', 'message-mismatch')
    const page = readReviewPage(store)
    expect(page.items.map((item) => item.id)).toEqual([decision.id])
    expect(page.items[0]?.target).toBeNull()
  })

  it('does not list drafted rows that have no readable draft object', () => {
    const store = open()
    seedDecision(store, 'd-read', '2026-11-02T09:02:00.000Z')
    seedDecision(store, 'd-null', '2026-11-02T09:03:00.000Z', { draft: null })
    const page = readReviewPage(store)
    expect(page.items.map((item) => item.id)).toEqual(['d-read'])
  })

  it('pages only readable drafts when malformed draft objects are interleaved', () => {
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
    // Newest → oldest with readable and malformed drafts alternating, including
    // malformed rows at the head and near the tail, where a naive limit window
    // would drop readable drafts or move nextCursor off the last returned item.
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
      const page = readReviewPage(store, { limit: 2, ...(cursor === null ? {} : { cursor }) })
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
      // nextCursor is the exact position of the last item on THIS page.
      expect(decodeReviewCursor(page.nextCursor)).toEqual({ updatedAt: last.updatedAt, id: last.id })
      cursor = page.nextCursor
    }
    expect(collected).toEqual(expected)
    expect(collected).toEqual(['good-1', 'good-2', 'good-3', 'good-4', 'good-5', 'good-6', 'good-7'])
    expect(pages).toBe(4)
  })

  it('continues scanning past a full internal batch of malformed drafts without stalling pagination', () => {
    const store = open()
    const base = Date.parse('2026-11-02T12:00:00.000Z')
    // More unreadable rows than one internal 32-row scan batch sit ahead of the
    // readable drafts, so the page loop must carry its scan position across batches.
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

    const first = readReviewPage(store, { limit: 2 })
    expect(first.items.map((item) => item.id)).toEqual(['good-1', 'good-2'])
    expect(first.nextCursor).not.toBeNull()
    const second = readReviewPage(store, { limit: 2, cursor: first.nextCursor as string })
    expect(second.items.map((item) => item.id)).toEqual(['good-3'])
    expect(second.nextCursor).toBeNull()
  })
})

describe('review history', () => {
  it('merges incoming messages and sent outbound rows of the thread, latest 5 ascending', () => {
    const store = open()
    const { engine } = harness(store)
    const threadKey = 'group:cid-1:conv-hist'
    const common = {
      kind: 'group' as const,
      threadKey,
      targetId: 'target-1',
      conversationId: 'conv-hist',
      conversationType: 'group' as const,
      title: '历史群',
    }
    const card = draftOn(
      engine,
      { ...common, id: 'm1', at: '2026-11-02T01:00:00.000Z', sender: { userId: 'user-1', nick: 'Alice' }, text: '一' },
      '卡片草稿',
    )
    const send = (id: string, at: string, text: string, nick: string) => {
      engine.receive(inboundMessage({ ...common, id, at, receivedAt: at, text, sender: { userId: `uid-${id}`, nick } }))
    }
    send('m2', '2026-11-02T02:00:00.000Z', '二', 'Bob')
    send('m3', '2026-11-02T03:00:00.000Z', '重复文本', 'Carol')
    send('m4', '2026-11-02T04:00:00.000Z', '重复文本', 'Carol')
    send('m5', '2026-11-02T05:00:00.000Z', '五', 'Dave')
    // An echoed assistant message comes back as inbound; its decision is deferred as echo.
    const echo = engine.receive(
      inboundMessage({
        ...common,
        id: 'm-echo',
        at: '2026-11-02T06:00:00.000Z',
        receivedAt: '2026-11-02T06:00:00.000Z',
        text: '回声',
      }),
    ).decision
    engine.defer(echo.id, 'echo')
    // Another deferred message with a non-echo reason is a real incoming message.
    const quiet = engine.receive(
      inboundMessage({
        ...common,
        id: 'm-quiet',
        at: '2026-11-02T00:30:00.000Z',
        receivedAt: '2026-11-02T00:30:00.000Z',
        text: '安静',
      }),
    ).decision
    engine.defer(quiet.id, 'monitor_paused')

    putOutbound(store, {
      id: 'o-sent-1',
      threadKey,
      status: 'sent',
      sentAt: '2026-11-02T02:30:00.000Z',
      text: '出站一',
      target: { kind: 'group', conversationId: 'conv-hist' },
    })
    putOutbound(store, {
      id: 'o-sent-2',
      threadKey,
      status: 'sent',
      sentAt: '2026-11-02T03:30:00.000Z',
      text: '重复文本',
      target: { kind: 'group', conversationId: 'conv-hist' },
    })
    // Anything not proven delivered with a sent_at is not history, even when it is later.
    putOutbound(store, {
      id: 'o-pending',
      threadKey,
      status: 'pending',
      sentAt: null,
      target: { kind: 'group', conversationId: 'conv-hist' },
    })
    putOutbound(store, {
      id: 'o-failed',
      threadKey,
      status: 'failed',
      sentAt: '2026-11-02T07:10:00.000Z',
      target: { kind: 'group', conversationId: 'conv-hist' },
    })
    putOutbound(store, {
      id: 'o-unknown',
      threadKey,
      status: 'unknown',
      sentAt: '2026-11-02T07:20:00.000Z',
      target: { kind: 'group', conversationId: 'conv-hist' },
    })
    putOutbound(store, {
      id: 'o-dropped',
      threadKey,
      status: 'dropped',
      sentAt: '2026-11-02T07:30:00.000Z',
      target: { kind: 'group', conversationId: 'conv-hist' },
    })
    putOutbound(store, {
      id: 'o-sent-null',
      threadKey,
      status: 'sent',
      sentAt: null,
      target: { kind: 'group', conversationId: 'conv-hist' },
    })

    const page = readReviewPage(store)
    expect(page.items.map((item) => item.id)).toEqual([card.id])
    const history = page.items[0]?.history
    expect(history?.status).toBe('ok')
    expect(REVIEW_HISTORY_LIMIT).toBe(5)
    expect(history?.items).toEqual([
      {
        id: 'o-sent-1',
        direction: 'outgoing',
        authorId: 'assistant',
        authorName: 'assistant',
        text: '出站一',
        at: '2026-11-02T02:30:00.000Z',
      },
      {
        id: 'm3',
        direction: 'incoming',
        authorId: 'uid-m3',
        authorName: 'Carol',
        text: '重复文本',
        at: '2026-11-02T03:00:00.000Z',
      },
      {
        id: 'o-sent-2',
        direction: 'outgoing',
        authorId: 'assistant',
        authorName: 'assistant',
        text: '重复文本',
        at: '2026-11-02T03:30:00.000Z',
      },
      {
        id: 'm4',
        direction: 'incoming',
        authorId: 'uid-m4',
        authorName: 'Carol',
        text: '重复文本',
        at: '2026-11-02T04:00:00.000Z',
      },
      {
        id: 'm5',
        direction: 'incoming',
        authorId: 'uid-m5',
        authorName: 'Dave',
        text: '五',
        at: '2026-11-02T05:00:00.000Z',
      },
    ])
    // The echo never shows; equal texts from distinct messages and directions all survive.
    expect(history?.items.some((item) => item.id === 'm-echo')).toBe(false)
    expect(history?.items.filter((item) => item.text === '重复文本')).toHaveLength(3)
    // The card's own first message and the second incoming fell before the latest five.
    expect(history?.items.some((item) => item.id === 'm1' || item.id === 'm2')).toBe(false)
  })

  it('isolates threads exactly, ignores NULL-owned legacy outbounds and keeps empty history ok', () => {
    const store = open()
    const { engine } = harness(store)
    const threadA = 'group:cid-1:conv-a'
    const threadB = 'dm:user-b'
    const cardA = draftOn(engine, {
      id: 'msg-a',
      kind: 'group',
      threadKey: threadA,
      conversationId: 'conv-a',
      at: '2026-11-02T01:00:00.000Z',
      title: 'A 群',
      sender: { userId: 'user-a', nick: '同名' },
      text: '同一句话',
    })
    const cardB = draftOn(engine, {
      id: 'msg-b',
      kind: 'dm',
      threadKey: threadB,
      targetId: 'user-b',
      conversationId: 'conv-b',
      conversationType: 'direct',
      at: '2026-11-02T02:00:00.000Z',
      title: '同名',
      sender: { userId: 'user-b', nick: '同名' },
      text: '同一句话',
    })
    putOutbound(store, {
      id: 'o-a',
      threadKey: threadA,
      status: 'sent',
      sentAt: '2026-11-02T03:00:00.000Z',
      text: '同一句话',
      target: { kind: 'group', conversationId: 'conv-a' },
    })
    putOutbound(store, {
      id: 'o-b',
      threadKey: threadB,
      status: 'sent',
      sentAt: '2026-11-02T04:00:00.000Z',
      text: '同一句话',
      target: { kind: 'dm', conversationId: 'conv-b', peerUserId: 'user-b' },
    })
    // A legacy row with no proven ownership must never be attached to any thread.
    putOutbound(store, {
      id: 'o-null',
      status: 'sent',
      sentAt: '2026-11-02T05:00:00.000Z',
      text: '同一句话',
    })

    const page = readReviewPage(store)
    const byId = new Map(page.items.map((item) => [item.id, item]))
    expect(byId.get(cardA.id)?.history.items.map((item) => item.id)).toEqual(['msg-a', 'o-a'])
    expect(byId.get(cardB.id)?.history.items.map((item) => item.id)).toEqual(['msg-b', 'o-b'])
    expect(byId.get(cardA.id)?.history.items.some((item) => item.id === 'o-null')).toBe(false)
    expect(byId.get(cardB.id)?.history.items.some((item) => item.id === 'o-null')).toBe(false)

    // A drafted card on a fresh thread with no messages yet on record is an empty ok history.
    seedDecision(store, 'd-empty', '2026-11-02T09:00:00.000Z', { threadKey: 'group:empty-thread' })
    const empty = readReviewPage(store, { limit: 100 }).items.find((item) => item.id === 'd-empty')
    expect(empty?.history).toEqual({ status: 'ok', items: [] })
  })

  it('degrades only the card whose thread has an unorderable history row', () => {
    const store = open()
    const { engine } = harness(store)
    const good = draftOn(
      engine,
      {
        id: 'msg-good',
        kind: 'group',
        threadKey: 'group:cid-1:good',
        conversationId: 'good',
        at: '2026-11-02T01:00:00.000Z',
        text: '好',
      },
      '好卡',
    )
    const bad = draftOn(
      engine,
      {
        id: 'msg-bad',
        kind: 'group',
        threadKey: 'group:cid-1:bad',
        conversationId: 'bad',
        at: '2026-11-02T01:00:00.000Z',
        text: '坏',
      },
      '坏卡',
    )
    putOutbound(store, {
      id: 'o-good',
      threadKey: 'group:cid-1:good',
      status: 'sent',
      sentAt: '2026-11-02T02:00:00.000Z',
      target: { kind: 'group', conversationId: 'good' },
    })
    putOutbound(store, {
      id: 'o-bad',
      threadKey: 'group:cid-1:bad',
      status: 'sent',
      sentAt: 'not-an-instant',
      target: { kind: 'group', conversationId: 'bad' },
    })

    const page = readReviewPage(store)
    const byId = new Map(page.items.map((item) => [item.id, item]))
    expect(byId.get(good.id)?.history).toEqual({
      status: 'ok',
      items: expect.arrayContaining([
        expect.objectContaining({ id: 'msg-good' }),
        expect.objectContaining({ id: 'o-good' }),
      ]),
    })
    expect(byId.get(good.id)?.history.items).toHaveLength(2)
    expect(byId.get(bad.id)?.history).toEqual({ status: 'unavailable', items: [] })
    // The draft and target remain readable even though that card's history degraded.
    expect(byId.get(bad.id)?.draft.text).toBe('坏卡')
    expect(byId.get(bad.id)?.target?.targetId).toBe('target-1')
  })

  it('materializes only the per-direction top five rows per thread and returns the true latest five', () => {
    const store = open()
    const threadKey = 'group:cid-1:conv-big-history'
    seedDecision(store, 'd-big-history', '2026-11-02T23:00:00.000Z', {
      threadKey,
      draft: { text: '大历史草稿', researched: false, sources: [] },
    })
    const base = Date.parse('2026-11-01T00:00:00.000Z')
    const insertMessage = store.db.prepare(
      `INSERT INTO messages (id, thread_key, target_id, kind, conversation_id, conversation_type, title,
         sender_id, sender_nick, sender_open_id, text, addressed, at, received_at, mentions_json)
       VALUES (?, ?, 'target-1', 'group', 'conv-big', 'group', NULL, ?, ?, NULL, ?, 1, ?, ?, '[]')`,
    )
    const insertOutbound = store.db.prepare(
      `INSERT INTO outbound (id, idempotency_key, kind, thread_key, target_kind, conversation_id, peer_user_id, text,
         status, attempts, last_error, sent_at, receipt)
       VALUES (?, ?, 'reply', ?, 'group', 'conv-big', NULL, ?, 'sent', 0, NULL, ?, NULL)`,
    )
    const COUNT = 400
    store.db.exec('BEGIN')
    try {
      for (let index = 0; index < COUNT; index += 1) {
        const at = new Date(base + index * 2_000).toISOString()
        insertMessage.run(`big-in-${index}`, threadKey, `user-${index}`, `Nick ${index}`, `入站 ${index}`, at, at)
        const sentAt = new Date(base + index * 2_000 + 1_000).toISOString()
        insertOutbound.run(`big-out-${index}`, `key-big-out-${index}`, threadKey, `出站 ${index}`, sentAt)
      }
    } finally {
      store.db.exec('COMMIT')
    }

    // Observe what the projection asks SQLite to materialize in JS.
    const db = store.db as unknown as {
      prepare: (sql: string) => { all: (...args: unknown[]) => unknown[] }
    }
    const originalPrepare = db.prepare
    const captured: { sql: string; rows: number }[] = []
    db.prepare = function (this: unknown, sql: string) {
      const statement = originalPrepare.call(this, sql)
      const originalAll = statement.all
      statement.all = (...args: unknown[]) => {
        const result = originalAll.apply(statement, args)
        captured.push({ sql, rows: result.length })
        return result
      }
      return statement
    }
    let page
    try {
      page = readReviewPage(store, { limit: 1 })
    } finally {
      db.prepare = originalPrepare
    }

    const historyCalls = captured.filter((call) => call.sql.includes('ROW_NUMBER() OVER (PARTITION BY thread_key'))
    expect(historyCalls).toHaveLength(2)
    for (const call of historyCalls) {
      expect(call.sql).toContain('rn <= 5')
      expect(call.sql).toContain('julianday(')
      expect(call.rows).toBeLessThanOrEqual(5)
    }
    // 400 valid incoming + 400 valid sent outbound rows exist, yet JS receives
    // at most five rows per direction (plus one decision row) in total.
    expect(captured.reduce((sum, call) => sum + call.rows, 0)).toBeLessThanOrEqual(12)
    expect(
      (
        store.db.prepare('SELECT COUNT(*) AS n FROM messages WHERE thread_key = ?').get(threadKey) as Record<
          string,
          unknown
        >
      )['n'],
    ).toBe(COUNT)
    expect(
      (
        store.db.prepare('SELECT COUNT(*) AS n FROM outbound WHERE thread_key = ?').get(threadKey) as Record<
          string,
          unknown
        >
      )['n'],
    ).toBe(COUNT)

    expect(page.items.map((item) => item.id)).toEqual(['d-big-history'])
    const history = page.items[0]?.history
    expect(history?.status).toBe('ok')
    expect(history?.items.map((item) => item.id)).toEqual([
      'big-out-397',
      'big-in-398',
      'big-out-398',
      'big-in-399',
      'big-out-399',
    ])
    expect(history?.items.map((item) => item.direction)).toEqual([
      'outgoing',
      'incoming',
      'outgoing',
      'incoming',
      'outgoing',
    ])
    expect(history?.items.map((item) => item.at)).toEqual([
      new Date(base + 397 * 2_000 + 1_000).toISOString(),
      new Date(base + 398 * 2_000).toISOString(),
      new Date(base + 398 * 2_000 + 1_000).toISOString(),
      new Date(base + 399 * 2_000).toISOString(),
      new Date(base + 399 * 2_000 + 1_000).toISOString(),
    ])
  })

  it('keeps a thread unavailable when a malformed or unreadable row sits beyond the per-direction top five', () => {
    const store = open()
    const insertMessage = store.db.prepare(
      `INSERT INTO messages (id, thread_key, target_id, kind, conversation_id, conversation_type, title,
         sender_id, sender_nick, sender_open_id, text, addressed, at, received_at, mentions_json)
       VALUES (?, ?, 'target-1', 'group', ?, 'group', NULL, ?, ?, NULL, ?, 1, ?, ?, '[]')`,
    )
    // Thread 1: eight valid recent incoming rows plus an older row whose time
    // is unparseable. The bad row sorts below the top five by `at DESC`, so
    // only the pre-truncation malformed count can expose it.
    const badTimeThread = 'group:cid-1:conv-deep-bad-time'
    seedDecision(store, 'd-deep-bad-time', '2026-11-02T23:00:00.000Z', { threadKey: badTimeThread })
    for (let index = 0; index < 8; index += 1) {
      const at = new Date(Date.parse('2026-11-02T10:00:00.000Z') + index * 1_000).toISOString()
      insertMessage.run(
        `deep-ok-${index}`,
        badTimeThread,
        'conv-deep-bad-time',
        'user-1',
        'Alice',
        `正常 ${index}`,
        at,
        at,
      )
    }
    insertMessage.run(
      'deep-bad-time',
      badTimeThread,
      'conv-deep-bad-time',
      'user-1',
      'Alice',
      '坏时间',
      '0000-not-a-timestamp',
      '0000-not-a-timestamp',
    )
    // Thread 2: eight valid rows plus an older row with an empty author id
    // (unreadable sender projection), again below the top five.
    const badAuthorThread = 'group:cid-1:conv-deep-bad-author'
    seedDecision(store, 'd-deep-bad-author', '2026-11-02T23:00:00.000Z', { threadKey: badAuthorThread })
    for (let index = 0; index < 8; index += 1) {
      const at = new Date(Date.parse('2026-11-02T11:00:00.000Z') + index * 1_000).toISOString()
      insertMessage.run(
        `deep-author-ok-${index}`,
        badAuthorThread,
        'conv-deep-bad-author',
        'user-2',
        'Bob',
        `正常 ${index}`,
        at,
        at,
      )
    }
    insertMessage.run(
      'deep-empty-author',
      badAuthorThread,
      'conv-deep-bad-author',
      '',
      'Bob',
      '坏作者',
      '2025-01-01T00:00:00.000Z',
      '2025-01-01T00:00:00.000Z',
    )
    // Thread 3 stays healthy: eight valid rows only.
    const goodThread = 'group:cid-1:conv-deep-good'
    seedDecision(store, 'd-deep-good', '2026-11-02T23:00:00.000Z', { threadKey: goodThread })
    for (let index = 0; index < 8; index += 1) {
      const at = new Date(Date.parse('2026-11-02T12:00:00.000Z') + index * 1_000).toISOString()
      insertMessage.run(`deep-good-${index}`, goodThread, 'conv-deep-good', 'user-3', 'Carol', `正常 ${index}`, at, at)
    }

    const page = readReviewPage(store, { limit: 10 })
    const byId = new Map(page.items.map((item) => [item.id, item]))
    expect(byId.get('d-deep-bad-time')?.history).toEqual({ status: 'unavailable', items: [] })
    expect(byId.get('d-deep-bad-author')?.history).toEqual({ status: 'unavailable', items: [] })
    // The healthy card still shows its latest five valid rows, ascending.
    const goodHistory = byId.get('d-deep-good')?.history
    expect(goodHistory?.status).toBe('ok')
    expect(goodHistory?.items.map((item) => item.id)).toEqual([
      'deep-good-3',
      'deep-good-4',
      'deep-good-5',
      'deep-good-6',
      'deep-good-7',
    ])
  })

  it('returns the page with unavailable history instead of failing when the history tables cannot be read', () => {
    const store = open()
    const { engine } = harness(store)
    const card = draftOn(engine, { id: 'msg-x', kind: 'group', threadKey: 'group:cid-1:x', text: '正文' }, '草稿仍在')
    store.db.exec('ALTER TABLE outbound RENAME TO outbound_unavailable')
    try {
      const page = readReviewPage(store)
      expect(page.items.map((item) => item.id)).toEqual([card.id])
      expect(page.items[0]?.draft.text).toBe('草稿仍在')
      expect(page.items[0]?.history).toEqual({ status: 'unavailable', items: [] })
    } finally {
      store.db.exec('ALTER TABLE outbound_unavailable RENAME TO outbound')
    }
  })

  it('loads a whole page with a bounded number of queries, independent of the card count', () => {
    const small = open('small')
    const large = open('large')
    const seed = (store: Store, count: number) => {
      const { engine } = harness(store)
      for (let index = 0; index < count; index += 1) {
        const threadKey = `group:cid-1:conv-${index % 7}`
        const decision = draftOn(
          engine,
          {
            id: `msg-${index}`,
            kind: 'group',
            threadKey,
            conversationId: `conv-${index % 7}`,
            at: `2026-11-02T01:${String(index).padStart(2, '0')}:00.000Z`,
          },
          `草稿 ${index}`,
        )
        // Give each card some history, including sent outbound rows.
        putOutbound(store, {
          id: `o-${index}`,
          threadKey,
          status: 'sent',
          sentAt: `2026-11-02T02:${String(index).padStart(2, '0')}:00.000Z`,
          target: { kind: 'group', conversationId: `conv-${index % 7}` },
        })
        void decision
      }
    }
    seed(small, 1)
    seed(large, 24)

    const countQueries = (store: Store, limit: number) => {
      let queries = 0
      const db = store.db as unknown as { prepare: (sql: string) => unknown }
      const original = db.prepare
      db.prepare = function (this: unknown, sql: string) {
        queries += 1
        return original.call(this, sql)
      }
      try {
        const page = readReviewPage(store, { limit })
        expect(page.items).toHaveLength(limit)
        return queries
      } finally {
        db.prepare = original
      }
    }

    const smallQueries = countQueries(small, 1)
    const largeQueries = countQueries(large, 24)
    expect(smallQueries).toBeLessThanOrEqual(6)
    expect(largeQueries).toBe(smallQueries)
  })
})
