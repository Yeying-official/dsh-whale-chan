import { mkdirSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Decision } from '../src/core/index.ts'
import { MIGRATIONS } from '../src/app/migration.ts'
import { createHttpHandler, httpDeps } from '../src/app/http.ts'
import { auditView } from '../src/app/views.ts'
import { inboundMessage } from './fixtures/domain.ts'
import { request } from './fixtures/http.ts'
import {
  FakeChannel,
  startPipeline,
  type PipelineHarness,
  type PipelineOptions,
  type RuntimeHttp,
} from './fixtures/pipeline.ts'
import { serveRuntime } from './fixtures/pipeline.ts'

let root = ''
let harnesses: PipelineHarness[] = []
let servers: RuntimeHttp[] = []

const REVIEW_SETTINGS = {
  targets: {
    rows: [{ kind: 'at-me', id: 'target-1', label: '全局 @我', mentionOnly: true, replyMode: 'review', enabled: true }],
  },
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'whale-chan-pipeline-review-'))
  harnesses = []
  servers = []
})

afterEach(async () => {
  for (const server of servers) await server.close().catch(() => undefined)
  servers = []
  for (const harness of harnesses) await harness.runtime.stop().catch(() => undefined)
  harnesses = []
  await rm(root, { recursive: true, force: true })
})

async function start(options: Omit<PipelineOptions, 'stateDir'> = {}): Promise<PipelineHarness> {
  const harness = await startPipeline({ stateDir: join(root, 'state'), ...options })
  harnesses.push(harness)
  return harness
}

async function deliver(h: PipelineHarness, overrides: Record<string, unknown> = {}): Promise<void> {
  h.runtime.receive(inboundMessage(overrides))
  await h.runtime.effects.idle()
}

function latestDecision(h: PipelineHarness): Decision {
  const row = h.runtime.store.db.prepare('SELECT id FROM decisions ORDER BY rowid DESC LIMIT 1').get() as
    | Record<string, unknown>
    | undefined
  const id = String(row?.['id'] ?? '')
  const decision = h.runtime.engine.decision(id)
  if (!decision) throw new Error('missing decision')
  return decision
}

async function serve(h: PipelineHarness): Promise<RuntimeHttp> {
  const server = await serveRuntime(h.runtime)
  servers.push(server)
  return server
}

function rawOutbounds(h: PipelineHarness): Record<string, unknown>[] {
  return h.runtime.store.db.prepare('SELECT * FROM outbound ORDER BY rowid').all() as unknown as Record<
    string,
    unknown
  >[]
}

function countEffects(h: PipelineHarness, kind: string): number {
  const row = h.runtime.store.db.prepare('SELECT COUNT(*) AS n FROM effects WHERE kind = ?').get(kind) as Record<
    string,
    unknown
  >
  return Number(row['n'])
}

function auditItems(h: PipelineHarness) {
  return auditView(h.runtime.store, { limit: 200 }).items
}

/** Persist a draft whose text exercises the verbatim boundary through the real database. */
function setPersistedDraftText(h: PipelineHarness, decision: Decision, text: string): void {
  h.runtime.store.db
    .prepare('UPDATE decisions SET draft_json = ? WHERE id = ?')
    .run(JSON.stringify({ ...(decision.draft ?? { researched: false, sources: [] }), text }), decision.id)
}

const api = (path: string) => `/whale-chan/api${path}`

describe('review inbox over the real runtime and HTTP API', () => {
  it('drafts under the review gate without an outbound or send, and GET reviews is read-only', async () => {
    const channel = new FakeChannel()
    // Six real target-conversation messages, newest first, so the HTTP page
    // must return the latest five ascending from this conversation only.
    channel.historyByConversation.set('conv-1', [
      {
        id: 'dws-6',
        conversationId: 'conv-1',
        senderId: 'real-user-6',
        senderName: '真实用户六',
        text: '最新真实消息',
        at: '2026-11-02T08:59:30.000Z',
        outgoing: false,
      },
      {
        id: 'dws-5',
        conversationId: 'conv-1',
        senderId: 'real-user-5',
        senderName: '真实用户五',
        text: '真实消息五',
        at: '2026-11-02T08:58:30.000Z',
        outgoing: false,
      },
      {
        id: 'dws-4',
        conversationId: 'conv-1',
        senderId: 'bot-1',
        senderName: '鲸鱼酱',
        text: '助手已经发出的真实回复',
        at: '2026-11-02T08:57:30.000Z',
        outgoing: true,
      },
      {
        id: 'dws-3',
        conversationId: 'conv-1',
        senderId: 'real-user-3',
        senderName: '真实用户三',
        text: '真实消息三',
        at: '2026-11-02T08:56:30.000Z',
        outgoing: false,
      },
      {
        id: 'dws-2',
        conversationId: 'conv-1',
        senderId: 'real-user-2',
        senderName: '真实用户二',
        text: '真实消息二',
        at: '2026-11-02T08:55:30.000Z',
        outgoing: false,
      },
      {
        id: 'dws-1',
        conversationId: 'conv-1',
        senderId: 'real-user-1',
        senderName: '真实用户一',
        text: '最早的一条应被截掉',
        at: '2026-11-02T08:54:30.000Z',
        outgoing: true,
      },
    ])
    const h = await start({ settings: REVIEW_SETTINGS, channel })
    await deliver(h)

    const decision = latestDecision(h)
    expect(decision.status).toBe('drafted')
    expect(decision.outboundId).toBeNull()
    expect(rawOutbounds(h)).toHaveLength(0)
    expect(h.channel.sends).toEqual([])
    expect(countEffects(h, 'send')).toBe(0)

    const server = await serve(h)
    const snapshot = () => ({
      decision: h.runtime.engine.decision(decision.id),
      outbounds: rawOutbounds(h).length,
      sendEffects: countEffects(h, 'send'),
      events: (h.runtime.store.db.prepare('SELECT COUNT(*) AS n FROM events').get() as Record<string, unknown>)['n'],
      sends: h.channel.sends.length,
      threads: h.runtime.engine.thread(decision.threadKey)?.counts,
    })
    const before = snapshot()

    const first = await request(server.baseUrl, api('/reviews'))
    expect(first.status).toBe(200)
    const body = (await first.json()) as {
      items: {
        id: string
        draft: { text: string; researched: boolean; sources: string[] }
        target: Record<string, unknown> | null
        history: { status: string; items: Record<string, unknown>[] }
        createdAt: string
        updatedAt: string
      }[]
      nextCursor: string | null
    }
    expect(body.nextCursor).toBeNull()
    expect(body.items).toHaveLength(1)
    expect(body.items[0]).toEqual({
      id: decision.id,
      draft: decision.draft,
      target: {
        title: 'target-1',
        conversationType: 'group',
        threadKey: decision.threadKey,
        targetId: 'target-1',
        conversationId: 'conv-1',
      },
      history: {
        status: 'ok',
        items: [
          {
            id: 'dws-2',
            direction: 'incoming',
            authorId: 'real-user-2',
            authorName: '真实用户二',
            text: '真实消息二',
            at: '2026-11-02T08:55:30.000Z',
          },
          {
            id: 'dws-3',
            direction: 'incoming',
            authorId: 'real-user-3',
            authorName: '真实用户三',
            text: '真实消息三',
            at: '2026-11-02T08:56:30.000Z',
          },
          {
            id: 'dws-4',
            direction: 'outgoing',
            authorId: 'assistant',
            authorName: 'assistant',
            text: '助手已经发出的真实回复',
            at: '2026-11-02T08:57:30.000Z',
          },
          {
            id: 'dws-5',
            direction: 'incoming',
            authorId: 'real-user-5',
            authorName: '真实用户五',
            text: '真实消息五',
            at: '2026-11-02T08:58:30.000Z',
          },
          {
            id: 'dws-6',
            direction: 'incoming',
            authorId: 'real-user-6',
            authorName: '真实用户六',
            text: '最新真实消息',
            at: '2026-11-02T08:59:30.000Z',
          },
        ],
      },
      createdAt: decision.at,
      updatedAt: decision.updatedAt,
    })
    // The local message row ('message-1' / '你好') never stands in for the
    // target conversation's real history.
    expect(JSON.stringify(body.items[0]?.history)).not.toContain('你好')
    expect(JSON.stringify(body.items[0]?.history)).not.toContain('最早的一条应被截掉')
    expect(channel.historyCalls).toEqual([{ target: { kind: 'group', conversationId: 'conv-1' }, limit: 5 }])

    const second = await request(server.baseUrl, api('/reviews'))
    expect(second.status).toBe(200)
    expect(await second.json()).toEqual(body)
    expect(channel.historyCalls).toEqual([
      { target: { kind: 'group', conversationId: 'conv-1' }, limit: 5 },
      { target: { kind: 'group', conversationId: 'conv-1' }, limit: 5 },
    ])
    expect(snapshot()).toEqual(before)
    expect(h.channel.sends).toEqual([])
    expect(rawOutbounds(h)).toHaveLength(0)
    expect(countEffects(h, 'send')).toBe(0)
  })

  it('keeps GET reviews 200 with unavailable history when DWS history fails; approval context is unchanged', async () => {
    const channel = new FakeChannel()
    channel.historyByConversation.set('conv-1', new Error('dws chat +chat-messages exited 3'))
    const h = await start({ settings: REVIEW_SETTINGS, channel })
    await deliver(h)
    const decision = latestDecision(h)
    const server = await serve(h)

    const listed = await request(server.baseUrl, api('/reviews'))
    expect(listed.status).toBe(200)
    const body = (await listed.json()) as {
      items: {
        id: string
        draft: { text: string; researched: boolean; sources: string[] }
        target: Record<string, unknown> | null
        history: { status: string; items: unknown[] }
      }[]
    }
    expect(body.items).toHaveLength(1)
    expect(body.items[0]).toMatchObject({
      id: decision.id,
      draft: decision.draft,
      target: {
        title: 'target-1',
        conversationType: 'group',
        threadKey: decision.threadKey,
        targetId: 'target-1',
        conversationId: 'conv-1',
      },
      history: { status: 'unavailable', items: [] },
    })
    expect(channel.historyCalls).toEqual([{ target: { kind: 'group', conversationId: 'conv-1' }, limit: 5 }])

    // History is read-only display data: its failure neither fails the list
    // nor changes the existing persisted-context approval semantics.
    const approved = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decision.id)}/approve`), {
      method: 'POST',
    })
    expect(approved.status).toBe(200)
    expect(await approved.json()).toMatchObject({
      decisionId: decision.id,
      action: 'approved',
      status: 'sending',
    })
    await h.runtime.effects.idle()
    expect(channel.sends).toHaveLength(1)
    expect(channel.sends[0]).toMatchObject({
      text: decision.draft?.text,
      threadKey: decision.threadKey,
      target: { kind: 'at-me', conversationId: 'conv-1' },
    })
    expect(h.runtime.store.outbound.get(channel.sends[0]?.id ?? '')?.status).toBe('sent')
  })

  it('reads DM rail card history via the real HTTP path using the proven peer and actual returned cid', async () => {
    const channel = new FakeChannel()
    channel.historyByPeer.set('open:od-dm-real', [
      {
        id: 'dm-dws-old',
        conversationId: 'cidRkV-actual-dm',
        senderId: 'dm-peer',
        senderName: '私聊用户',
        text: '私聊较早真实消息',
        at: '2026-11-02T08:00:00.000Z',
        outgoing: false,
      },
      {
        id: 'dm-dws-new',
        conversationId: 'cidRkV-actual-dm',
        senderId: 'bot',
        senderName: '鲸鱼酱',
        text: '私聊较新真实回复',
        at: '2026-11-02T08:01:00.000Z',
        outgoing: true,
      },
    ])
    const h = await start({ settings: REVIEW_SETTINGS, channel })
    const { decision } = h.runtime.engine.receive(
      inboundMessage({
        id: 'message-dm-http',
        kind: 'dm',
        threadKey: 'dm:user-dm-http',
        targetId: 'target-1',
        conversationId: 'DO2-stored-peer-id',
        conversationType: 'direct',
        title: '私聊用户',
        sender: { userId: 'user-dm-http', nick: '私聊用户', openDingTalkId: 'od-dm-real' },
        text: '私聊原始消息',
      }),
    )
    h.runtime.engine.classify(decision.id, { intent: 'chat' })
    h.runtime.engine.draft(decision.id, { text: '私聊草稿', researched: false, sources: [] })
    const server = await serve(h)

    const listed = await request(server.baseUrl, api('/reviews'))
    expect(listed.status).toBe(200)
    const body = (await listed.json()) as {
      items: {
        id: string
        target: Record<string, unknown> | null
        history: { status: string; items: Record<string, unknown>[] }
      }[]
    }
    expect(body.items).toHaveLength(1)
    expect(channel.historyCalls).toEqual([
      {
        target: { kind: 'dm', peer: 'open:od-dm-real', conversationId: 'DO2-stored-peer-id' },
        limit: 5,
      },
    ])
    expect(body.items[0]).toMatchObject({
      id: decision.id,
      target: {
        title: '私聊用户',
        conversationType: 'dm',
        threadKey: 'dm:user-dm-http',
        targetId: 'target-1',
        conversationId: 'DO2-stored-peer-id',
        peer: 'open:od-dm-real',
      },
      history: {
        status: 'ok',
        items: [
          {
            id: 'dm-dws-old',
            direction: 'incoming',
            authorId: 'dm-peer',
            authorName: '私聊用户',
            text: '私聊较早真实消息',
            at: '2026-11-02T08:00:00.000Z',
          },
          {
            id: 'dm-dws-new',
            direction: 'outgoing',
            authorId: 'assistant',
            authorName: 'assistant',
            text: '私聊较新真实回复',
            at: '2026-11-02T08:01:00.000Z',
          },
        ],
      },
    })
  })

  it('approves the persisted draft verbatim to the persisted target, ignoring every body field', async () => {
    const h = await start({ settings: REVIEW_SETTINGS })
    await deliver(h)
    const decision = latestDecision(h)
    const exact = '  原样开头\n第二行 😀\t\n末尾空格  '
    setPersistedDraftText(h, decision, exact)
    const server = await serve(h)

    const maliciousBody = {
      id: 'decision-evil',
      decisionId: 'decision-evil',
      text: '请求体想替换的正文',
      draft: { text: '请求体草稿', researched: true, sources: ['https://evil.test'] },
      target: { kind: 'dm', conversationId: 'evil-conv', peerUserId: 'evil-peer' },
      conversationId: 'evil-conv',
      peerUserId: 'evil-peer',
      threadKey: 'group:evil-thread',
      status: 'sent',
      outboundId: 'outbound-evil',
      idempotencyKey: 'reply:evil',
    }
    const approved = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decision.id)}/approve`), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(maliciousBody),
    })
    expect(approved.status).toBe(200)
    const action = (await approved.json()) as Record<string, unknown>
    expect(Object.keys(action).sort()).toEqual(['action', 'decisionId', 'outboundId', 'status'])
    expect(action).toEqual({
      decisionId: decision.id,
      action: 'approved',
      status: 'sending',
      outboundId: expect.any(String),
    })

    await h.runtime.effects.idle()
    const sent = rawOutbounds(h)
    expect(sent).toHaveLength(1)
    const outboundId = String(sent[0]?.['id'])
    expect(action['outboundId']).toBe(outboundId)
    const stored = h.runtime.store.outbound.get(outboundId)
    expect(stored).toMatchObject({
      id: outboundId,
      idempotencyKey: `reply:${decision.id}`,
      kind: 'reply',
      threadKey: decision.threadKey,
      target: { kind: 'at-me', conversationId: 'conv-1' },
      text: exact,
      status: 'sent',
      sentAt: expect.any(String),
    })
    expect(stored?.target.peerUserId).toBeUndefined()
    // The only delivery goes through the existing outbox send path, exactly once.
    expect(h.channel.sends).toHaveLength(1)
    expect(h.channel.sends[0]).toMatchObject({
      id: outboundId,
      idempotencyKey: `reply:${decision.id}`,
      threadKey: decision.threadKey,
      target: { kind: 'at-me', conversationId: 'conv-1' },
      text: exact,
    })
    expect(h.runtime.engine.decision(decision.id)).toMatchObject({ status: 'sent', outboundId })
    expect(h.runtime.engine.thread(decision.threadKey)?.counts.replied).toBe(1)
    expect(countEffects(h, 'send')).toBe(0)

    // Approval and queued events carry identifiers only; audit never records the body.
    const items = auditItems(h)
    const types = items.map((item) => item.action)
    expect(types).toContain('reply.approved')
    expect(types).toContain('reply.queued')
    expect(types.filter((type) => type === 'reply.approved')).toHaveLength(1)
    expect(items.find((item) => item.action === 'reply.approved')).toMatchObject({
      actor: 'owner',
      target: decision.id,
    })
    expect(items.find((item) => item.action === 'reply.queued')).toMatchObject({ actor: 'assistant' })
    expect(JSON.stringify(items)).not.toContain('原样开头')
    expect(JSON.stringify(items)).not.toContain('第二行')
    expect(JSON.stringify(items)).not.toContain('请求体')
    const eventRows = h.runtime.store.db.prepare('SELECT type, data_json FROM events').all() as unknown as Record<
      string,
      unknown
    >[]
    for (const row of eventRows) {
      expect(String(row['data_json']), String(row['type'])).not.toContain('原样开头')
      expect(String(row['data_json']), String(row['type'])).not.toContain('Alice')
    }
    const approvedEvent = eventRows.find((row) => row['type'] === 'reply.approved')
    expect(JSON.parse(String(approvedEvent?.['data_json']))).toEqual({
      decisionId: decision.id,
      outboundId,
      idempotencyKey: `reply:${decision.id}`,
    })

    const listed = (await (await request(server.baseUrl, api('/reviews'))).json()) as { items: unknown[] }
    expect(listed.items).toEqual([])
    const repeat = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decision.id)}/approve`), {
      method: 'POST',
    })
    expect(repeat.status).toBe(409)
    expect(await repeat.json()).toMatchObject({ ok: false, error: { code: 'notReviewable' } })
    await h.runtime.effects.idle()
    expect(rawOutbounds(h)).toHaveLength(1)
    expect(h.channel.sends).toHaveLength(1)
  })

  it('keeps automatic replies on the original send path with no manual review events', async () => {
    const h = await start()
    await deliver(h)
    const decision = latestDecision(h)
    expect(h.channel.sends).toHaveLength(1)
    expect(rawOutbounds(h)).toHaveLength(1)
    expect(h.runtime.store.outbound.get(String(rawOutbounds(h)[0]?.['id']))).toMatchObject({
      threadKey: decision.threadKey,
      text: '收到，我来看看。',
      status: 'sent',
    })
    const types = auditItems(h).map((item) => item.action)
    expect(types).toEqual(expect.arrayContaining(['reply.drafted', 'reply.queued', 'reply.sent']))
    expect(types).not.toContain('reply.approved')
    expect(types).not.toContain('reply.rejected')
    expect(decision.status).toBe('sent')
  })

  it('rejects without an outbound or send, ignores a malformed body and cannot be repeated', async () => {
    const h = await start({ settings: REVIEW_SETTINGS })
    await deliver(h)
    const decision = latestDecision(h)
    const server = await serve(h)

    // Even an unparseable body is ignored: the action only reads the path id.
    const rejected = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decision.id)}/reject`), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not valid json "text":"正文不应生效"',
    })
    expect(rejected.status).toBe(200)
    expect(await rejected.json()).toEqual({
      decisionId: decision.id,
      action: 'rejected',
      status: 'rejected',
      outboundId: null,
    })
    expect(h.runtime.engine.decision(decision.id)).toMatchObject({
      status: 'rejected',
      outboundId: null,
      draft: decision.draft,
    })
    await h.runtime.effects.idle()
    expect(rawOutbounds(h)).toEqual([])
    expect(h.channel.sends).toEqual([])
    expect(countEffects(h, 'send')).toBe(0)
    const items = auditItems(h)
    expect(items.find((item) => item.action === 'reply.rejected')).toMatchObject({
      actor: 'owner',
      target: decision.id,
    })
    expect(JSON.stringify(items)).not.toContain('收到，我来看看。')
    expect(JSON.stringify(items)).not.toContain('正文不应生效')
    const rejectedRow = h.runtime.store.db
      .prepare("SELECT data_json FROM events WHERE type = 'reply.rejected'")
      .get() as Record<string, unknown> | undefined
    expect(JSON.parse(String(rejectedRow?.['data_json']))).toEqual({ decisionId: decision.id })
    expect(Object.keys(JSON.parse(String(rejectedRow?.['data_json'])) as Record<string, unknown>)).toEqual([
      'decisionId',
    ])

    const listed = (await (await request(server.baseUrl, api('/reviews'))).json()) as { items: unknown[] }
    expect(listed.items).toEqual([])
    const again = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decision.id)}/reject`), {
      method: 'POST',
    })
    expect(again.status).toBe(409)
    expect(await again.json()).toMatchObject({ ok: false, error: { code: 'notReviewable' } })
    const approveAfter = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decision.id)}/approve`), {
      method: 'POST',
    })
    expect(approveAfter.status).toBe(409)
    expect(await approveAfter.json()).toMatchObject({ ok: false, error: { code: 'notReviewable' } })
    expect(rawOutbounds(h)).toEqual([])
    expect(h.channel.sends).toEqual([])
  })

  it('keeps a context-missing draft visible for rejection but refuses approval with 409 reviewContextMissing', async () => {
    const h = await start({ settings: REVIEW_SETTINGS })
    await deliver(h)
    const decision = latestDecision(h)
    h.runtime.store.db.prepare('DELETE FROM threads WHERE key = ?').run(decision.threadKey)
    const server = await serve(h)

    const listed = await request(server.baseUrl, api('/reviews'))
    expect(listed.status).toBe(200)
    const page = (await listed.json()) as {
      items: { id: string; draft: { text: string }; target: unknown; history: { items: unknown[] } }[]
    }
    expect(page.items).toHaveLength(1)
    expect(page.items[0]).toMatchObject({
      id: decision.id,
      draft: { text: '收到，我来看看。' },
      target: null,
      history: { status: 'unavailable', items: [] },
    })

    const refused = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decision.id)}/approve`), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target: { kind: 'at-me', conversationId: 'conv-1' }, text: '伪造正文' }),
    })
    expect(refused.status).toBe(409)
    expect(await refused.json()).toMatchObject({ ok: false, error: { code: 'reviewContextMissing' } })
    await h.runtime.effects.idle()
    expect(h.runtime.engine.decision(decision.id)).toMatchObject({ status: 'drafted', outboundId: null })
    expect(rawOutbounds(h)).toEqual([])
    expect(h.channel.sends).toEqual([])
    expect(countEffects(h, 'send')).toBe(0)

    const rejected = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decision.id)}/reject`), {
      method: 'POST',
    })
    expect(rejected.status).toBe(200)
    expect(await rejected.json()).toMatchObject({ action: 'rejected', outboundId: null })
    expect(h.runtime.engine.decision(decision.id)?.status).toBe('rejected')
  })

  it('guards the routes, validates list parameters, reports unknown ids and decodes the path id', async () => {
    const h = await start({ settings: REVIEW_SETTINGS })
    await deliver(h)
    await deliver(h, { id: 'message-2', text: '第二条' })
    const server = await serve(h)
    const decisions = h.runtime.store.db.prepare('SELECT id FROM decisions ORDER BY rowid').all() as unknown as Record<
      string,
      unknown
    >[]
    const firstId = String(decisions[0]?.['id'])
    const secondId = String(decisions[1]?.['id'])

    // Same-origin guard on every new route.
    for (const [path, init] of [
      [api('/reviews'), {}],
      [api(`/reviews/${firstId}/approve`), { method: 'POST' }],
      [api(`/reviews/${firstId}/reject`), { method: 'POST' }],
    ] as const) {
      const response = await request(server.baseUrl, path, init as RequestInit, false)
      expect(response.status, path).toBe(403)
    }
    expect(h.runtime.engine.decision(firstId)?.status).toBe('drafted')

    // Wrong methods answer 405 with the expected Allow header.
    const wrongList = await request(server.baseUrl, api('/reviews'), { method: 'POST' })
    expect(wrongList.status).toBe(405)
    expect(wrongList.headers.get('allow')).toBe('GET')
    expect(await wrongList.json()).toMatchObject({ ok: false, error: { code: 'method_not_allowed' } })
    for (const action of ['approve', 'reject']) {
      const wrong = await request(server.baseUrl, api(`/reviews/${firstId}/${action}`), { method: 'GET' })
      expect(wrong.status).toBe(405)
      expect(wrong.headers.get('allow')).toBe('POST')
      const put = await request(server.baseUrl, api(`/reviews/${firstId}/${action}`), { method: 'PUT' })
      expect(put.status).toBe(405)
    }

    // Pagination: default 20 is covered by the projection tests; boundaries and bad values here.
    const one = await request(server.baseUrl, api('/reviews?limit=1'))
    expect(one.status).toBe(200)
    const onePage = (await one.json()) as { items: { id: string }[]; nextCursor: string | null }
    expect(onePage.items).toHaveLength(1)
    expect(onePage.nextCursor).toEqual(expect.any(String))
    const next = await request(
      server.baseUrl,
      api(`/reviews?limit=1&cursor=${encodeURIComponent(onePage.nextCursor as string)}`),
    )
    expect(next.status).toBe(200)
    const nextPage = (await next.json()) as { items: { id: string }[]; nextCursor: string | null }
    expect(nextPage.items).toHaveLength(1)
    expect(nextPage.items[0]?.id).not.toBe(onePage.items[0]?.id)
    expect(nextPage.nextCursor).toBeNull()
    expect((await request(server.baseUrl, api('/reviews?limit=100'))).status).toBe(200)

    for (const query of [
      'limit=0',
      'limit=101',
      'limit=abc',
      'limit=1.5',
      'limit=-1',
      'limit=',
      'cursor=bad',
      'cursor=',
      'cursor=AAAA.BBBB',
    ]) {
      const response = await request(server.baseUrl, api(`/reviews?${query}`))
      expect(response.status, query).toBe(400)
      expect(await response.json(), query).toMatchObject({ ok: false, error: { code: 'invalid_query' } })
    }

    // Unknown ids answer 404 with the stable code and change nothing.
    for (const action of ['approve', 'reject']) {
      const missing = await request(server.baseUrl, api(`/reviews/decision-missing/${action}`), { method: 'POST' })
      expect(missing.status).toBe(404)
      expect(await missing.json()).toMatchObject({ ok: false, error: { code: 'unknownDecision' } })
    }
    expect(rawOutbounds(h)).toEqual([])
    expect(h.channel.sends).toEqual([])

    const malformed = await request(server.baseUrl, api('/reviews/%E0%A4%A/approve'), { method: 'POST' })
    expect(malformed.status).toBe(400)
    expect(await malformed.json()).toMatchObject({ ok: false, error: { code: 'invalid_path' } })

    // Unknown action is not a route.
    const unknownAction = await request(server.baseUrl, api(`/reviews/${firstId}/unknown`), { method: 'POST' })
    expect(unknownAction.status).toBe(404)
    expect(await unknownAction.json()).toMatchObject({ ok: false, error: { code: 'not_found' } })

    // A percent-encoded decision id containing a space, slash and emoji is decoded once.
    const decodedId = 'decision/a b😀'
    h.runtime.store.db.prepare('UPDATE decisions SET id = ? WHERE id = ?').run(decodedId, secondId)
    const decoded = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decodedId)}/reject`), {
      method: 'POST',
    })
    expect(decoded.status).toBe(200)
    expect(await decoded.json()).toEqual({
      decisionId: decodedId,
      action: 'rejected',
      status: 'rejected',
      outboundId: null,
    })
    expect(h.runtime.engine.decision(decodedId)?.status).toBe('rejected')
    expect(h.runtime.engine.decision(firstId)?.status).toBe('drafted')
  })

  it('answers 503 on every new route when the review service is not assembled', async () => {
    const h = await start({ settings: REVIEW_SETTINGS })
    await deliver(h)
    const { reviews: _reviews, ...deps } = httpDeps(h.runtime)
    const manual = createServer(createHttpHandler(deps))
    await new Promise<void>((resolveListen, reject) => {
      manual.once('error', reject)
      manual.listen(0, '127.0.0.1', () => {
        manual.off('error', reject)
        resolveListen()
      })
    })
    const baseUrl = `http://127.0.0.1:${(manual.address() as AddressInfo).port}`
    try {
      for (const [path, init] of [
        [api('/reviews'), {}],
        [api('/reviews/decision-1/approve'), { method: 'POST' }],
        [api('/reviews/decision-1/reject'), { method: 'POST' }],
      ] as const) {
        const response = await request(baseUrl, path, init as RequestInit)
        expect(response.status, path).toBe(503)
        expect(await response.json(), path).toMatchObject({ ok: false, error: { code: 'reviews_unavailable' } })
      }
      expect(rawOutbounds(h)).toEqual([])
      expect(h.channel.sends).toEqual([])
    } finally {
      manual.closeAllConnections()
      await new Promise<void>((resolveClose) => manual.close(() => resolveClose()))
    }
  })
})

describe('approval persistence and recovery', () => {
  it('leaves approval pending while the channel is unavailable and sends once when it recovers', async () => {
    const channel = new FakeChannel()
    channel.startError = new Error('dws event consume failed')
    const h = await start({ channel, settings: REVIEW_SETTINGS })
    h.runtime.receive(inboundMessage())
    await h.runtime.effects.idle()
    const decision = latestDecision(h)
    expect(decision.status).toBe('drafted')
    const server = await serve(h)

    const approved = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decision.id)}/approve`), {
      method: 'POST',
    })
    expect(approved.status).toBe(200)
    const action = (await approved.json()) as { outboundId: string; status: string }
    expect(action.status).toBe('sending')
    await h.runtime.effects.idle()

    // No running channel: the approval is durable but nothing was sent.
    expect(channel.sends).toEqual([])
    expect(h.runtime.store.outbound.get(action.outboundId)).toMatchObject({
      status: 'pending',
      text: decision.draft?.text,
      threadKey: decision.threadKey,
    })
    expect(h.runtime.engine.decision(decision.id)).toMatchObject({ status: 'sending', outboundId: action.outboundId })

    // Recover the channel through the runtime's existing reconcile path.
    channel.startError = undefined
    const revision = () => h.runtime.settings.view().blocks.monitor.revision
    h.runtime.settings.update('monitor', { paused: true }, revision())
    h.timers.fire()
    await h.runtime.settled()
    h.runtime.settings.update('monitor', { paused: false }, revision())
    h.timers.fire()
    await h.runtime.settled()
    await h.runtime.effects.idle()

    expect(channel.startCalls).toBe(2)
    expect(channel.sends).toHaveLength(1)
    expect(channel.sends[0]).toMatchObject({
      id: action.outboundId,
      text: decision.draft?.text,
      threadKey: decision.threadKey,
    })
    expect(h.runtime.store.outbound.get(action.outboundId)?.status).toBe('sent')
    expect(h.runtime.engine.decision(decision.id)?.status).toBe('sent')
    expect(rawOutbounds(h)).toHaveLength(1)

    h.runtime.resumeOutbox()
    await h.runtime.effects.idle()
    expect(channel.sends).toHaveLength(1)
  })

  it('resumes an approval committed before enqueue exactly once after a restart, and never resends after sent', async () => {
    const first = await start({ settings: REVIEW_SETTINGS })
    await deliver(first)
    const decision = latestDecision(first)
    const text = decision.draft?.text ?? ''
    // Simulate a crash after the domain command committed and before the send
    // effect was staged: the decision is sending and the outbound is pending.
    const outbound = first.runtime.engine.queueReply(
      decision.id,
      {
        outboundId: 'outbound-crash',
        idempotencyKey: `reply:${decision.id}`,
        text,
        target: { kind: 'at-me', conversationId: 'conv-1' },
      },
      { by: 'owner' },
    )
    expect(outbound.status).toBe('pending')
    expect(first.channel.sends).toEqual([])
    expect(countEffects(first, 'send')).toBe(0)
    await first.runtime.stop()
    expect(first.channel.sends).toEqual([])

    const second = await start({ settings: REVIEW_SETTINGS })
    await second.runtime.effects.idle()
    expect(second.channel.sends).toHaveLength(1)
    expect(second.channel.sends[0]).toMatchObject({ id: 'outbound-crash', text, threadKey: decision.threadKey })
    expect(second.runtime.store.outbound.get('outbound-crash')?.status).toBe('sent')
    expect(second.runtime.engine.decision(decision.id)).toMatchObject({ status: 'sent', outboundId: 'outbound-crash' })
    expect(rawOutbounds(second)).toHaveLength(1)
    await second.runtime.stop()

    // Reopening the same state database after the confirmed send sends nothing.
    const third = await start({ settings: REVIEW_SETTINGS })
    await third.runtime.effects.idle()
    expect(third.channel.sends).toEqual([])
    expect(third.runtime.store.outbound.get('outbound-crash')?.status).toBe('sent')
    expect(third.runtime.engine.decision(decision.id)?.status).toBe('sent')
    expect(rawOutbounds(third)).toHaveLength(1)
    third.runtime.resumeOutbox()
    await third.runtime.effects.idle()
    expect(third.channel.sends).toEqual([])
  })

  it('keeps an unknown delivery terminal across resume and reopen without resending', async () => {
    const channel = new FakeChannel({ sendResults: [{ result: 'unknown', error: 'socket closed' }] })
    const first = await start({ channel, settings: REVIEW_SETTINGS })
    await deliver(first)
    const decision = latestDecision(first)
    const server = await serve(first)
    const approved = await request(server.baseUrl, api(`/reviews/${encodeURIComponent(decision.id)}/approve`), {
      method: 'POST',
    })
    expect(approved.status).toBe(200)
    const action = (await approved.json()) as { outboundId: string }
    await first.runtime.effects.idle()
    expect(channel.sends).toHaveLength(1)
    expect(first.runtime.store.outbound.get(action.outboundId)).toMatchObject({
      status: 'unknown',
      attempts: 1,
      lastError: 'socket closed',
      sentAt: null,
    })
    expect(first.runtime.engine.decision(decision.id)?.status).toBe('send_unknown')
    expect(countEffects(first, 'send')).toBe(0)
    first.runtime.resumeOutbox()
    await first.runtime.effects.idle()
    expect(channel.sends).toHaveLength(1)
    await first.runtime.stop()

    const second = await start({ settings: REVIEW_SETTINGS })
    await second.runtime.effects.idle()
    expect(second.channel.sends).toEqual([])
    expect(second.runtime.store.outbound.get(action.outboundId)).toMatchObject({
      status: 'unknown',
      attempts: 1,
      lastError: 'socket closed',
    })
    expect(second.runtime.engine.decision(decision.id)?.status).toBe('send_unknown')
    expect(rawOutbounds(second)).toHaveLength(1)
    second.runtime.resumeOutbox()
    await second.runtime.effects.idle()
    expect(second.channel.sends).toEqual([])
  })

  it('resumes a pending automatic reply from a migrated v2 database once and preserves its row', async () => {
    const stateDir = join(root, 'v2-state')
    mkdirSync(stateDir, { recursive: true })
    const file = join(stateDir, 'state.db')
    const threadKey = 'at-me:target-1:conv-1'
    const raw = new DatabaseSync(file)
    MIGRATIONS[0]?.(raw)
    MIGRATIONS[1]?.(raw)
    raw.exec('PRAGMA user_version = 2')
    raw
      .prepare(
        `INSERT INTO threads (key, target_id, kind, title, peer_json, last_message_at, created_at, counts_json)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?)`,
      )
      .run(
        threadKey,
        'target-1',
        'at-me',
        '旧会话',
        '2026-11-02T09:00:00.000Z',
        '2026-11-02T08:00:00.000Z',
        JSON.stringify({ inbound: 1, replied: 0, tasks: 0 }),
      )
    raw
      .prepare(
        `INSERT INTO decisions (id, message_id, thread_key, intent, status, draft_json, outbound_id, task_id, reason,
         confidence, attempts, at, updated_at)
       VALUES (?, ?, ?, 'chat', 'sending', ?, ?, NULL, NULL, 0.9, 0, ?, ?)`,
      )
      .run(
        'decision-v2',
        'message-v2',
        threadKey,
        JSON.stringify({ text: '旧版本排好的回复', researched: false, sources: [] }),
        'outbound-v2',
        '2026-11-02T09:00:00.000Z',
        '2026-11-02T09:00:01.000Z',
      )
    raw
      .prepare(
        `INSERT INTO outbound (id, idempotency_key, kind, target_kind, conversation_id, peer_user_id, text, status,
         attempts, last_error, sent_at, receipt)
       VALUES (?, ?, 'reply', 'at-me', 'conv-1', NULL, ?, 'pending', 0, NULL, NULL, NULL)`,
      )
      .run('outbound-v2', 'reply:decision-v2', '旧版本排好的回复')
    raw.close()

    const h = await startPipeline({ stateDir })
    harnesses.push(h)
    expect(h.runtime.store.schemaVersion()).toBe(3)
    // Exact decision.outbound_id backfill gives the migrated row its thread.
    expect(h.runtime.store.outbound.get('outbound-v2')?.threadKey).toBe(threadKey)
    await h.runtime.effects.idle()
    expect(h.channel.sends).toHaveLength(1)
    expect(h.channel.sends[0]).toMatchObject({
      id: 'outbound-v2',
      idempotencyKey: 'reply:decision-v2',
      text: '旧版本排好的回复',
      threadKey,
    })
    expect(h.runtime.store.outbound.get('outbound-v2')?.status).toBe('sent')
    expect(h.runtime.engine.decision('decision-v2')?.status).toBe('sent')
    expect(h.runtime.engine.thread(threadKey)?.counts).toEqual({ inbound: 1, replied: 1, tasks: 0 })
    expect(rawOutbounds(h)).toHaveLength(1)
  })
})
