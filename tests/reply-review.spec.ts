import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Decision, DomainEvent, InboundMessage, Outbound } from '../src/core/index.ts'
import { Engine, UserError } from '../src/core/index.ts'
import { Effects } from '../src/app/effects.ts'
import { ReplyReviewService } from '../src/app/reply-review.ts'
import type { ReviewHistoryReader } from '../src/app/review-read.ts'
import type { ChannelHistoryMessage, ChannelHistoryTarget } from '../src/app/channel-port.ts'
import { Store } from '../src/app/store.ts'
import type { ReviewAction } from '../src/shared/models.ts'
import { createClock, createIds, inboundMessage, type MutableClock, type SequentialIds } from './fixtures/domain.ts'

let root = ''
let closers: (() => Promise<void> | void)[] = []

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'whale-chan-reply-review-'))
  closers = []
})

afterEach(async () => {
  for (const close of closers.reverse()) await close()
  await rm(root, { recursive: true, force: true })
})

interface Ctx {
  readonly store: Store
  readonly engine: Engine
  readonly clock: MutableClock
  readonly ids: SequentialIds
  readonly effects: Effects
  readonly service: ReplyReviewService
  readonly sends: unknown[]
  readonly events: DomainEvent[]
}

async function setup(options: { startEffects?: boolean; history?: ReviewHistoryReader } = {}): Promise<Ctx> {
  const store = Store.open(join(root, 'state'))
  const clock = createClock()
  const ids = createIds()
  const events: DomainEvent[] = []
  const engine = new Engine({
    repos: store,
    ids,
    clock,
    emit: (event) => {
      events.push(event)
      store.appendEvent(event.type, event.at, event.data)
    },
  })
  const effects = new Effects(store, { now: () => clock.now().getTime() })
  const sends: unknown[] = []
  effects.handle('send', (payload) => {
    sends.push(payload)
  })
  if (options.startEffects !== false) effects.start({ concurrency: 1 })
  const service = new ReplyReviewService({
    engine,
    store,
    effects,
    ids,
    ...(options.history === undefined ? {} : { history: options.history }),
  })
  closers.push(async () => {
    await effects.drain().catch(() => undefined)
    try {
      store.close()
    } catch {
      // Already closed by the test body.
    }
  })
  return { store, engine, clock, ids, effects, service, sends, events }
}

function draftReply(
  engine: Engine,
  overrides: Partial<InboundMessage> = {},
  draft: { text: string; researched?: boolean; sources?: readonly string[] } = { text: '收到，我来看看。' },
): Decision {
  const { decision } = engine.receive(inboundMessage(overrides))
  engine.classify(decision.id, { intent: 'chat' })
  return engine.draft(decision.id, {
    text: draft.text,
    researched: draft.researched ?? false,
    sources: [...(draft.sources ?? [])],
  })
}

function auditTypes(store: Store): string[] {
  return store.read
    .audit({ limit: 200 })
    .items.map((item) => item.type)
    .reverse()
}

function rawOutbounds(store: Store): Record<string, unknown>[] {
  return store.db.prepare('SELECT * FROM outbound ORDER BY rowid').all() as unknown as Record<string, unknown>[]
}

function expectUserError(work: () => unknown, code: string): void {
  try {
    work()
  } catch (error) {
    expect(error).toBeInstanceOf(UserError)
    expect((error as UserError).code).toBe(code)
    return
  }
  throw new Error(`expected UserError ${code}`)
}

const TARGET = { kind: 'at-me' as const, conversationId: 'conv-1' }

function saveOutbound(store: Store, outbound: Outbound): void {
  store.outbound.save(outbound)
}

function outboundOf(id: string, overrides: Partial<Outbound> = {}): Outbound {
  return {
    id,
    idempotencyKey: `key-${id}`,
    kind: 'reply',
    target: TARGET,
    text: '既有出站',
    status: 'pending',
    attempts: 0,
    lastError: null,
    sentAt: null,
    receipt: null,
    ...overrides,
  }
}

describe('domain: queueReply and rejectDraftReply', () => {
  it('records manual review approval events without text and writes the outbound thread', async () => {
    const c = await setup({ startEffects: false })
    const text = '  原样正文\n第二行 😀  '
    const decision = draftReply(c.engine, { id: 'message-1', text: '你好' }, { text })
    c.events.length = 0

    const outbound = c.engine.queueReply(
      decision.id,
      {
        outboundId: c.ids.next('outbound'),
        idempotencyKey: `reply:${decision.id}`,
        text,
        target: { kind: 'at-me', conversationId: 'conv-1' },
      },
      { by: 'owner' },
    )

    expect(outbound).toMatchObject({
      id: 'outbound-1',
      idempotencyKey: `reply:${decision.id}`,
      kind: 'reply',
      threadKey: decision.threadKey,
      text,
      status: 'pending',
    })
    expect(c.events.map((event) => event.type)).toEqual(['reply.queued', 'reply.approved'])
    const queued = c.events[0]
    const approved = c.events[1]
    expect(queued).toMatchObject({
      type: 'reply.queued',
      data: { decisionId: decision.id, outboundId: outbound.id, idempotencyKey: `reply:${decision.id}` },
    })
    expect(approved).toEqual({
      type: 'reply.approved',
      at: c.clock.now().toISOString(),
      data: { decisionId: decision.id, outboundId: outbound.id, idempotencyKey: `reply:${decision.id}` },
    })
    expect(Object.keys(approved?.data ?? {}).sort()).toEqual(['decisionId', 'idempotencyKey', 'outboundId'])
    // Neither event carries the draft, the persisted message body or a nickname.
    for (const event of c.events) {
      const serialized = JSON.stringify(event.data)
      expect(serialized).not.toContain('原样正文')
      expect(serialized).not.toContain('第二行')
      expect(serialized).not.toContain('Alice')
      expect(serialized).not.toContain('你好')
    }
    const stored = c.store.outbound.get(outbound.id)
    expect(stored).toEqual(outbound)
    expect(stored?.text).toBe(text)
    expect(stored?.threadKey).toBe(decision.threadKey)
    expect(c.engine.decision(decision.id)).toMatchObject({ status: 'sending', outboundId: outbound.id })
    expect(c.effects.pending()).toEqual([])
  })

  it('keeps automatic replies on their original event set while still recording thread ownership', async () => {
    const c = await setup({ startEffects: false })
    const decision = draftReply(c.engine, { id: 'message-auto' })
    c.events.length = 0
    const outbound = c.engine.queueReply(decision.id, {
      outboundId: c.ids.next('outbound'),
      idempotencyKey: `reply:${decision.id}`,
      text: '收到，我来看看。',
      target: TARGET,
    })
    expect(outbound.threadKey).toBe(decision.threadKey)
    expect(c.events.map((event) => event.type)).toEqual(['reply.queued'])
    expect(c.store.outbound.get(outbound.id)?.threadKey).toBe(decision.threadKey)
  })

  it('stores the thread on follow-up outbounds', async () => {
    const c = await setup({ startEffects: false })
    c.engine.receive(inboundMessage({ id: 'message-follow' }))
    const outbound = c.engine.queueFollowup({
      threadKey: 'at-me:target-1:conv-1',
      target: TARGET,
      text: '任务完成了。',
      idempotencyKey: 'task-finish:task-1:assignment-1',
      kind: 'reply',
      outboundId: 'outbound-follow',
    })
    expect(outbound.threadKey).toBe('at-me:target-1:conv-1')
    expect(c.store.outbound.get('outbound-follow')?.threadKey).toBe('at-me:target-1:conv-1')
  })

  it('rejects a drafted decision without creating an outbound, and refuses any later transition', async () => {
    const c = await setup({ startEffects: false })
    const decision = draftReply(c.engine, { id: 'message-reject' })
    c.events.length = 0
    c.clock.advance(5_000)

    const rejected = c.engine.rejectDraftReply(decision.id)
    expect(rejected).toMatchObject({
      id: decision.id,
      status: 'rejected',
      draft: decision.draft,
      outboundId: null,
      updatedAt: '2026-11-02T09:00:05.000Z',
    })
    expect(c.events).toEqual([
      {
        type: 'reply.rejected',
        at: '2026-11-02T09:00:05.000Z',
        data: { decisionId: decision.id },
      },
    ])
    expect(JSON.stringify(c.events[0]?.data)).not.toContain(decision.draft?.text ?? 'not-present')
    expect(c.store.outbound.pending()).toEqual([])
    expect(rawOutbounds(c.store)).toHaveLength(0)
    expect(c.events.some((event) => event.type === 'reply.approved' || event.type === 'reply.queued')).toBe(false)

    // Terminal: another rejection, approve, or automatic queue cannot revive it.
    expectUserError(() => c.engine.rejectDraftReply(decision.id), 'notReviewable')
    expectUserError(
      () =>
        c.engine.queueReply(decision.id, {
          outboundId: 'o-x',
          idempotencyKey: `reply:${decision.id}`,
          text: 'x',
          target: TARGET,
        }),
      'notDrafted',
    )
    expectUserError(
      () =>
        c.engine.queueReply(
          decision.id,
          { outboundId: 'o-y', idempotencyKey: `reply:${decision.id}`, text: 'x', target: TARGET },
          { by: 'owner' },
        ),
      'notReviewable',
    )
    expect(c.events).toHaveLength(1)
    expect(rawOutbounds(c.store)).toHaveLength(0)
    expect(c.engine.decision(decision.id)).toMatchObject({
      status: 'rejected',
      outboundId: null,
      draft: decision.draft,
    })
    expectUserError(() => c.engine.rejectDraftReply('decision-missing'), 'unknownDecision')
  })

  it('refuses to bind a pre-existing approval outbound to a drafted decision', async () => {
    const c = await setup({ startEffects: false })
    const decision = draftReply(c.engine, { id: 'message-mismatch' })
    saveOutbound(
      c.store,
      outboundOf('outbound-stale', {
        idempotencyKey: `reply:${decision.id}`,
        threadKey: decision.threadKey,
        status: 'pending',
      }),
    )
    c.events.length = 0

    expectUserError(
      () =>
        c.engine.queueReply(
          decision.id,
          {
            outboundId: 'outbound-new',
            idempotencyKey: `reply:${decision.id}`,
            text: decision.draft?.text ?? '',
            target: TARGET,
          },
          { by: 'owner' },
        ),
      'notReviewable',
    )
    expect(c.engine.decision(decision.id)).toMatchObject({ status: 'drafted', outboundId: null })
    expect(rawOutbounds(c.store).map((row) => row['id'])).toEqual(['outbound-stale'])
    expect(c.store.outbound.get('outbound-stale')).toMatchObject({
      status: 'pending',
      idempotencyKey: `reply:${decision.id}`,
    })
    expect(c.events).toEqual([])

    // The legacy automatic path keeps its documented rebinding behavior.
    const rebound = c.engine.queueReply(decision.id, {
      outboundId: 'outbound-auto',
      idempotencyKey: `reply:${decision.id}`,
      text: decision.draft?.text ?? '',
      target: TARGET,
    })
    expect(rebound.id).toBe('outbound-stale')
    expect(c.engine.decision(decision.id)).toMatchObject({ status: 'sending', outboundId: 'outbound-stale' })
    expect(rawOutbounds(c.store)).toHaveLength(1)
  })

  it('refuses manual approval when the decision points at an outbound under a mismatched thread', async () => {
    const c = await setup({ startEffects: false })
    const decision = draftReply(c.engine, { id: 'message-thread-mismatch' })
    saveOutbound(
      c.store,
      outboundOf('outbound-foreign', {
        idempotencyKey: `reply:${decision.id}`,
        threadKey: 'group:another-thread',
        status: 'pending',
      }),
    )
    c.store.decisions.save({ ...decision, status: 'sending', outboundId: 'outbound-foreign' })
    c.events.length = 0
    expectUserError(
      () =>
        c.engine.queueReply(
          decision.id,
          {
            outboundId: 'outbound-new',
            idempotencyKey: `reply:${decision.id}`,
            text: decision.draft?.text ?? '',
            target: TARGET,
          },
          { by: 'owner' },
        ),
      'notReviewable',
    )
    expect(c.events).toEqual([])
    expect(c.store.decisions.get(decision.id)).toMatchObject({ status: 'sending', outboundId: 'outbound-foreign' })
    expect(c.store.outbound.byIdempotencyKey(`reply:${decision.id}`)?.threadKey).toBe('group:another-thread')
    expect(rawOutbounds(c.store)).toHaveLength(1)
  })

  it('returns an already-sending outbound to a manual retry only when the decision truly owns it', async () => {
    const c = await setup({ startEffects: false })
    const decision = draftReply(c.engine, { id: 'message-owned' })
    const outbound = c.engine.queueReply(
      decision.id,
      { outboundId: 'outbound-1', idempotencyKey: `reply:${decision.id}`, text: '原文', target: TARGET },
      { by: 'owner' },
    )
    c.events.length = 0
    const again = c.engine.queueReply(
      decision.id,
      { outboundId: 'outbound-2', idempotencyKey: `reply:${decision.id}`, text: '别的内容', target: TARGET },
      { by: 'owner' },
    )
    expect(again).toEqual(outbound)
    expect(c.events).toEqual([])
    expect(rawOutbounds(c.store)).toHaveLength(1)
  })
})

describe('ReplyReviewService.approve', () => {
  it('approves the persisted draft verbatim to the persisted target and enqueues exactly one send', async () => {
    const c = await setup()
    const text = '  \n保留前导空白、尾随空格   \n第二行 😀\t\n'
    const decision = draftReply(
      c.engine,
      {
        id: 'message-1',
        kind: 'group',
        threadKey: 'group:cid-1:conv-1',
        targetId: 'target-1',
        conversationId: 'conv-1',
        conversationType: 'group',
        sender: { userId: 'user-1', nick: 'Alice' },
        title: '项目群',
      },
      { text, researched: true, sources: ['https://example.test/source'] },
    )
    const before = c.store.outbound.pending()
    expect(before).toEqual([])
    expect(c.sends).toEqual([])

    const action = c.service.approve(decision.id)
    expect(action).toEqual({
      decisionId: decision.id,
      action: 'approved',
      status: 'sending',
      outboundId: expect.any(String),
    })
    expect(action.outboundId).toBe('outbound-1')
    expect(c.engine.decision(decision.id)).toMatchObject({ status: 'sending', outboundId: 'outbound-1' })

    const stored = c.store.outbound.get('outbound-1')
    expect(stored).toEqual({
      id: 'outbound-1',
      idempotencyKey: `reply:${decision.id}`,
      kind: 'reply',
      threadKey: 'group:cid-1:conv-1',
      target: { kind: 'group', conversationId: 'conv-1' },
      text,
      status: 'pending',
      attempts: 0,
      lastError: null,
      sentAt: null,
      receipt: null,
    })
    expect(rawOutbounds(c.store)).toHaveLength(1)

    await c.effects.idle()
    expect(c.sends).toEqual([{ outboundId: 'outbound-1', decisionId: decision.id, threadKey: 'group:cid-1:conv-1' }])
    // The send effect was staged exactly once under the outbound id.
    expect(c.store.db.prepare("SELECT COUNT(*) AS n FROM effects WHERE kind = 'send'").get()).toMatchObject({ n: 0 })
    expect(c.events.map((event) => event.type)).toEqual([
      'message.received',
      'decision.queued',
      'decision.classified',
      'reply.drafted',
      'reply.queued',
      'reply.approved',
    ])
    const approved = c.events.find((event) => event.type === 'reply.approved')
    expect(approved?.data).toEqual({
      decisionId: decision.id,
      outboundId: 'outbound-1',
      idempotencyKey: `reply:${decision.id}`,
    })
    for (const event of c.events) {
      expect(JSON.stringify(event)).not.toContain('保留前导空白')
      expect(JSON.stringify(event)).not.toContain('Alice')
    }
  })

  it('uses the dm peer target derived from the persisted thread', async () => {
    const c = await setup()
    const decision = draftReply(c.engine, {
      id: 'message-dm',
      kind: 'dm',
      threadKey: 'dm:user-1',
      targetId: 'user-1',
      conversationId: 'conv-dm',
      conversationType: 'direct',
      sender: { userId: 'user-1', nick: 'Alice', openDingTalkId: 'od-alice' },
      text: '在吗',
    })
    c.service.approve(decision.id)
    expect(c.store.outbound.get('outbound-1')).toMatchObject({
      kind: 'reply',
      threadKey: 'dm:user-1',
      target: { kind: 'dm', conversationId: 'conv-dm', peerUserId: 'open:od-alice' },
      text: '收到，我来看看。',
    })
  })

  it('commits the approval and stages the send in one synchronous turn with no thenable or microtask gap', async () => {
    const c = await setup({ startEffects: false })
    const decision = draftReply(c.engine, { id: 'message-sync-boundary' }, { text: '同步边界' })
    const order: string[] = []

    const originalQueueReply = c.engine.queueReply.bind(c.engine)
    c.engine.queueReply = (decisionId, options, review) => {
      const outbound = originalQueueReply(decisionId, options, review)
      order.push('queueReply:committed')
      // If any await or async work sat between the command and the enqueue,
      // this microtask could run before the send effect is staged.
      queueMicrotask(() => order.push('microtask'))
      return outbound
    }
    const originalEnqueue = c.effects.enqueue.bind(c.effects)
    c.effects.enqueue = (kind, key, payload) => {
      if (kind === 'send') {
        order.push('enqueue:send')
        // The domain command is already committed when the effect is staged.
        expect(c.store.decisions.get(decision.id)).toMatchObject({ status: 'sending', outboundId: key })
        expect(c.store.outbound.get(key)).toMatchObject({
          status: 'pending',
          text: '同步边界',
          threadKey: decision.threadKey,
        })
        expect(payload).toEqual({ outboundId: key, decisionId: decision.id, threadKey: decision.threadKey })
      }
      originalEnqueue(kind, key, payload)
    }

    const result = c.service.approve(decision.id)
    order.push('approve:returned')
    expect(result).toEqual({
      decisionId: decision.id,
      action: 'approved',
      status: 'sending',
      outboundId: 'outbound-1',
    })
    expect(result).not.toBeInstanceOf(Promise)
    expect((result as unknown as { then?: unknown }).then).toBeUndefined()
    // Synchronous order: commit → enqueue → return; the microtask only runs later.
    expect(order).toEqual(['queueReply:committed', 'enqueue:send', 'approve:returned'])
    await Promise.resolve()
    expect(order).toEqual(['queueReply:committed', 'enqueue:send', 'approve:returned', 'microtask'])
    // The send effect really was staged on the real queue before returning.
    expect(c.effects.pending().map((effect) => ({ kind: effect.kind, key: effect.key }))).toEqual([
      { kind: 'send', key: 'outbound-1' },
    ])
    expect(c.sends).toEqual([])
  })

  it('refuses a second approval and never creates a second outbound or send', async () => {
    const c = await setup()
    const decision = draftReply(c.engine, { id: 'message-once' })
    expect(c.service.approve(decision.id).action).toBe('approved')
    await c.effects.idle()
    expect(c.sends).toHaveLength(1)
    const eventsAfterFirst = c.events.length

    expectUserError(() => c.service.approve(decision.id), 'notReviewable')
    await c.effects.idle()
    expect(c.sends).toHaveLength(1)
    expect(rawOutbounds(c.store)).toHaveLength(1)
    expect(c.events).toHaveLength(eventsAfterFirst)
    expect(c.engine.decision(decision.id)).toMatchObject({ status: 'sending', outboundId: 'outbound-1' })
  })

  it('fails closed without binding or sending when an approval-key outbound already exists for a drafted decision', async () => {
    const c = await setup()
    const decision = draftReply(c.engine, { id: 'message-stale' })
    saveOutbound(
      c.store,
      outboundOf('outbound-stale', {
        idempotencyKey: `reply:${decision.id}`,
        threadKey: 'group:somewhere-else',
        status: 'pending',
        text: '旧的出站',
      }),
    )
    const eventsBefore = c.events.length
    expectUserError(() => c.service.approve(decision.id), 'notReviewable')
    await c.effects.idle()
    expect(c.sends).toEqual([])
    expect(c.engine.decision(decision.id)).toMatchObject({ status: 'drafted', outboundId: null })
    expect(rawOutbounds(c.store).map((row) => row['id'])).toEqual(['outbound-stale'])
    expect(c.store.outbound.get('outbound-stale')).toMatchObject({
      status: 'pending',
      threadKey: 'group:somewhere-else',
      text: '旧的出站',
    })
    expect(c.events).toHaveLength(eventsBefore)
    // The draft remains reviewable as a rejection even though approval is unsafe.
    expect(c.service.reject(decision.id)).toMatchObject({ action: 'rejected', outboundId: null })
  })

  it('refuses a drafted decision that already points at an outbound', async () => {
    const c = await setup()
    const decision = draftReply(c.engine, { id: 'message-linked' })
    saveOutbound(c.store, outboundOf('outbound-other'))
    c.store.decisions.save({ ...decision, outboundId: 'outbound-other' })
    expectUserError(() => c.service.approve(decision.id), 'notReviewable')
    expect(rawOutbounds(c.store)).toHaveLength(1)
    expect(c.sends).toEqual([])
  })

  it('refuses a drafted decision with no draft object as not reviewable', async () => {
    const c = await setup()
    c.store.decisions.save({
      id: 'decision-nodraft',
      messageId: 'message-nodraft',
      threadKey: 'group:x',
      intent: 'chat',
      status: 'drafted',
      draft: null,
      outboundId: null,
      taskId: null,
      reason: null,
      confidence: null,
      attempts: 0,
      at: '2026-11-02T09:00:00.000Z',
      updatedAt: '2026-11-02T09:00:00.000Z',
    })
    expectUserError(() => c.service.approve('decision-nodraft'), 'notReviewable')
    expect(c.sends).toEqual([])
    expect(rawOutbounds(c.store)).toHaveLength(0)
  })

  it('refuses every malformed persisted draft shape with notReviewable and keeps rejection available', async () => {
    const c = await setup()
    const shapes: readonly { readonly id: string; readonly draft: unknown; readonly raw?: string }[] = [
      { id: 'missing-text', draft: {} },
      { id: 'text-number', draft: { text: 42, researched: false, sources: [] } },
      { id: 'text-null', draft: { text: null, researched: false, sources: [] } },
      { id: 'researched-string', draft: { text: 'x', researched: 'no', sources: [] } },
      { id: 'researched-missing', draft: { text: 'x', sources: [] } },
      { id: 'sources-string', draft: { text: 'x', researched: false, sources: 'nope' } },
      { id: 'sources-missing', draft: { text: 'x', researched: false } },
      { id: 'source-element-number', draft: { text: 'x', researched: false, sources: ['ok', 7] } },
      { id: 'array-draft', draft: [] },
      { id: 'string-draft', draft: 'just text' },
      { id: 'undecodable-json', draft: { text: 'x', researched: false, sources: [] }, raw: '{not valid json' },
    ]
    for (const shape of shapes) {
      const decision = draftReply(
        c.engine,
        {
          id: `message-${shape.id}`,
          threadKey: `group:cid-1:${shape.id}`,
          conversationId: shape.id,
          title: `会话 ${shape.id}`,
        },
        { text: '原草稿' },
      )
      // Persist a deliberately malformed draft through the real store path.
      c.store.decisions.save({ ...decision, draft: shape.draft as Decision['draft'] })
      if (shape.raw !== undefined) {
        c.store.db.prepare('UPDATE decisions SET draft_json = ? WHERE id = ?').run(shape.raw, decision.id)
      }
      const eventsBefore = c.events.length

      expectUserError(() => c.service.approve(decision.id), 'notReviewable')
      await c.effects.idle()
      expect(rawOutbounds(c.store), shape.id).toHaveLength(0)
      expect(c.sends, shape.id).toEqual([])
      expect(c.events, shape.id).toHaveLength(eventsBefore)
      const row = c.store.db
        .prepare('SELECT status, outbound_id, draft_json FROM decisions WHERE id = ?')
        .get(decision.id) as Record<string, unknown>
      expect(row, shape.id).toMatchObject({ status: 'drafted', outbound_id: null })
      if (shape.raw !== undefined) expect(String(row['draft_json'])).toBe(shape.raw)

      // Rejection only requires a drafted decision: every decodable malformed
      // draft object (all shapes except undecodable raw JSON) can still be rejected.
      if (shape.raw === undefined) {
        expect(c.service.reject(decision.id), shape.id).toEqual({
          decisionId: decision.id,
          action: 'rejected',
          status: 'rejected',
          outboundId: null,
        })
        expect(c.engine.decision(decision.id)?.status).toBe('rejected')
      }
    }
    await c.effects.idle()
    expect(rawOutbounds(c.store)).toHaveLength(0)
    expect(c.sends).toEqual([])
    const counts = c.store.db
      .prepare('SELECT status, COUNT(*) AS n FROM decisions GROUP BY status ORDER BY status')
      .all()
    expect(counts).toEqual([
      { status: 'drafted', n: 1 },
      { status: 'rejected', n: shapes.length - 1 },
    ])
  })

  it.each([
    ['missing persisted message', 'message'],
    ['missing persisted thread', 'thread'],
    ['message belonging to another thread', 'message-thread'],
    ['no provable conversation id', 'no-conversation'],
  ] as const)('answers reviewContextMissing for %s and keeps the draft rejectable', async (_label, kind) => {
    const c = await setup()
    const overrides: Partial<InboundMessage> =
      kind === 'no-conversation'
        ? { id: 'message-ctx', threadKey: 'weird-thread', conversationId: '', targetId: 'target-1' }
        : { id: 'message-ctx' }
    const decision = draftReply(c.engine, overrides, { text: '上下文缺口的草稿' })
    const threadKey = decision.threadKey
    if (kind === 'message') c.store.db.prepare('DELETE FROM messages WHERE id = ?').run(decision.messageId)
    if (kind === 'thread') c.store.db.prepare('DELETE FROM threads WHERE key = ?').run(threadKey)
    if (kind === 'message-thread') {
      c.store.messages.save(inboundMessage({ ...overrides, id: 'message-foreign', threadKey: 'group:foreign-thread' }))
      c.store.db.prepare('DELETE FROM messages WHERE id = ?').run(decision.messageId)
      c.store.db.prepare('UPDATE decisions SET message_id = ? WHERE id = ?').run('message-foreign', decision.id)
    }
    const eventsBefore = c.events.length

    expectUserError(() => c.service.approve(decision.id), 'reviewContextMissing')
    await c.effects.idle()
    expect(c.sends).toEqual([])
    expect(rawOutbounds(c.store)).toHaveLength(0)
    expect(c.engine.decision(decision.id)).toMatchObject({ status: 'drafted', outboundId: null })
    expect(c.events).toHaveLength(eventsBefore)

    expect(c.service.reject(decision.id)).toEqual({
      decisionId: decision.id,
      action: 'rejected',
      status: 'rejected',
      outboundId: null,
    })
    expect(c.engine.decision(decision.id)?.status).toBe('rejected')
    expect(rawOutbounds(c.store)).toHaveLength(0)
  })

  it.each([
    'queued',
    'classified',
    'sending',
    'sent',
    'send_unknown',
    'send_failed',
    'rejected',
    'deferred',
    'task_created',
    'ignored',
  ] as const)('refuses approval and rejection for a %s decision', async (status) => {
    const c = await setup()
    const decision = draftReply(c.engine, { id: `message-${status}` })
    c.store.decisions.save({ ...decision, status })
    const eventsBefore = c.events.length
    expectUserError(() => c.service.approve(decision.id), 'notReviewable')
    expectUserError(() => c.service.reject(decision.id), 'notReviewable')
    expect(c.engine.decision(decision.id)?.status).toBe(status)
    expect(rawOutbounds(c.store)).toHaveLength(0)
    expect(c.sends).toEqual([])
    expect(c.events).toHaveLength(eventsBefore)
  })

  it('reports unknown ids for both actions without changing state', async () => {
    const c = await setup()
    expectUserError(() => c.service.approve('decision-missing'), 'unknownDecision')
    expectUserError(() => c.service.reject('decision-missing'), 'unknownDecision')
    expect(rawOutbounds(c.store)).toHaveLength(0)
    expect(c.sends).toEqual([])
  })
})

describe('ReplyReviewService.reject and list coherence', () => {
  it('rejects without an outbound or send even when the target context is gone', async () => {
    const c = await setup()
    const decision = draftReply(c.engine, { id: 'message-rejectable' }, { text: '不要发送的草稿' })
    c.store.db.prepare('DELETE FROM threads WHERE key = ?').run(decision.threadKey)
    c.events.length = 0

    const result = c.service.reject(decision.id)
    expect(result).toEqual({
      decisionId: decision.id,
      action: 'rejected',
      status: 'rejected',
      outboundId: null,
    })
    expect(c.engine.decision(decision.id)).toMatchObject({
      status: 'rejected',
      draft: { text: '不要发送的草稿' },
      outboundId: null,
    })
    expect(rawOutbounds(c.store)).toHaveLength(0)
    await c.effects.idle()
    expect(c.sends).toEqual([])
    expect(c.events.map((event) => event.type)).toEqual(['reply.rejected'])
    expect(JSON.stringify(c.events[0])).not.toContain('不要发送的草稿')

    expectUserError(() => c.service.reject(decision.id), 'notReviewable')
    expectUserError(() => c.service.approve(decision.id), 'notReviewable')
    expect(c.events).toHaveLength(1)
  })

  it('lists only drafted cards, drops handled ones and never mutates state while listing', async () => {
    const remoteHistory: ChannelHistoryMessage[] = [
      {
        id: 'remote-keep',
        conversationId: 'keep',
        senderId: 'remote-user',
        senderName: '远端用户',
        text: '目标会话真实历史',
        at: '2026-11-02T08:00:00.000Z',
        outgoing: false,
      },
    ]
    const historyCalls: { target: ChannelHistoryTarget; limit?: number }[] = []
    const history: ReviewHistoryReader = {
      async recentMessages(target, limit) {
        const conversationId = target.kind === 'group' ? target.conversationId : target.peer
        historyCalls.push(limit === undefined ? { target } : { target, limit })
        return conversationId === 'keep' ? remoteHistory : []
      },
    }
    const c = await setup({ history })
    const keep = draftReply(
      c.engine,
      { id: 'message-keep', threadKey: 'group:cid-1:keep', conversationId: 'keep', title: '保留', text: '保留消息' },
      { text: '保留草稿' },
    )
    const approve = draftReply(
      c.engine,
      {
        id: 'message-approve',
        threadKey: 'group:cid-1:approve',
        conversationId: 'approve',
        title: '批准',
        text: '批准消息',
      },
      { text: '批准草稿' },
    )
    const reject = draftReply(
      c.engine,
      {
        id: 'message-reject',
        threadKey: 'group:cid-1:reject',
        conversationId: 'reject',
        title: '驳回',
        text: '驳回消息',
      },
      { text: '驳回草稿' },
    )

    const before = {
      decisions:
        JSON.stringify(c.store.decisions.get(keep.id)) +
        JSON.stringify(c.store.decisions.get(approve.id)) +
        JSON.stringify(c.store.decisions.get(reject.id)),
      outbounds: rawOutbounds(c.store).length,
      effects: c.store.db.prepare('SELECT COUNT(*) AS n FROM effects').get(),
      events: c.events.length,
    }
    const first = await c.service.list({ limit: 10 })
    const second = await c.service.list({ limit: 10 })
    expect(first).toEqual(second)
    expect(first.items.map((item) => item.id).sort()).toEqual([keep.id, approve.id, reject.id].sort())
    expect(first.items.find((item) => item.id === keep.id)?.history).toEqual({
      status: 'ok',
      items: [
        {
          id: 'remote-keep',
          direction: 'incoming',
          authorId: 'remote-user',
          authorName: '远端用户',
          text: '目标会话真实历史',
          at: '2026-11-02T08:00:00.000Z',
        },
      ],
    })
    expect(first.items.find((item) => item.id === approve.id)?.history).toEqual({ status: 'ok', items: [] })
    expect(
      [
        ...new Set(
          historyCalls.map((call) => (call.target.kind === 'group' ? call.target.conversationId : call.target.peer)),
        ),
      ].sort(),
    ).toEqual(['approve', 'keep', 'reject'])
    expect(
      JSON.stringify(c.store.decisions.get(keep.id)) +
        JSON.stringify(c.store.decisions.get(approve.id)) +
        JSON.stringify(c.store.decisions.get(reject.id)),
    ).toBe(before.decisions)
    expect(rawOutbounds(c.store).length).toBe(before.outbounds)
    expect(c.store.db.prepare('SELECT COUNT(*) AS n FROM effects').get()).toEqual(before.effects)
    expect(c.events.length).toBe(before.events)
    expect(c.sends).toEqual([])

    c.service.approve(approve.id)
    c.service.reject(reject.id)
    await c.effects.idle()
    const after = await c.service.list({ limit: 10 })
    expect(after.items.map((item) => item.id)).toEqual([keep.id])
    expect(after.items[0]?.draft.text).toBe('保留草稿')
    // The rejected and approved decisions are no longer drafted and stay out of the inbox.
    expect(c.engine.decision(approve.id)?.status).toBe('sending')
    expect(c.engine.decision(reject.id)?.status).toBe('rejected')
  })

  it('lists with unavailable history when no reader is assembled, without affecting reject', async () => {
    const c = await setup()
    const decision = draftReply(
      c.engine,
      { id: 'message-no-history', threadKey: 'group:cid-1:nohistory', conversationId: 'nohistory' },
      { text: '仍可驳回的草稿' },
    )
    const page = await c.service.list()
    expect(page.items).toHaveLength(1)
    expect(page.items[0]).toMatchObject({
      id: decision.id,
      draft: { text: '仍可驳回的草稿' },
      target: { conversationId: 'nohistory' },
      history: { status: 'unavailable', items: [] },
    })
    expect(c.service.reject(decision.id)).toMatchObject({
      decisionId: decision.id,
      action: 'rejected',
      status: 'rejected',
      outboundId: null,
    })
    expect(rawOutbounds(c.store)).toEqual([])
  })
})

describe('concurrent approval and rejection', () => {
  it('lets exactly one of approve/reject win and the loser see notReviewable', async () => {
    const c = await setup()
    const decision = draftReply(c.engine, { id: 'message-race' })
    const results = await Promise.allSettled([
      Promise.resolve().then(() => c.service.approve(decision.id)),
      Promise.resolve().then(() => c.service.reject(decision.id)),
    ])
    const fulfilled = results.filter(
      (result): result is PromiseFulfilledResult<ReviewAction> => result.status === 'fulfilled',
    )
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected')
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    expect((rejected[0]?.reason as UserError).code).toBe('notReviewable')
    const winner = fulfilled[0]?.value
    if (winner === undefined) throw new Error('no winner')
    await c.effects.idle()
    if (winner.action === 'approved') {
      expect(c.engine.decision(decision.id)?.status).toBe('sending')
      expect(rawOutbounds(c.store)).toHaveLength(1)
      expect(c.sends).toHaveLength(1)
    } else {
      expect(c.engine.decision(decision.id)?.status).toBe('rejected')
      expect(rawOutbounds(c.store)).toHaveLength(0)
      expect(c.sends).toHaveLength(0)
    }
  })

  it('lets a rejection win when it runs first and never queues anything', async () => {
    const c = await setup()
    const decision = draftReply(c.engine, { id: 'message-race-reject-first' })
    const results = await Promise.allSettled([
      Promise.resolve().then(() => c.service.reject(decision.id)),
      Promise.resolve().then(() => c.service.approve(decision.id)),
    ])
    expect(results[0]).toMatchObject({ status: 'fulfilled', value: { action: 'rejected', outboundId: null } })
    expect(results[1]?.status).toBe('rejected')
    expect((results[1] as PromiseRejectedResult).reason).toMatchObject({ code: 'notReviewable' })
    await c.effects.idle()
    expect(c.engine.decision(decision.id)?.status).toBe('rejected')
    expect(rawOutbounds(c.store)).toHaveLength(0)
    expect(c.sends).toEqual([])
  })

  it('allows exactly one of two concurrent approvals and enqueues one send', async () => {
    const c = await setup()
    const decision = draftReply(c.engine, { id: 'message-double-approve' })
    const results = await Promise.allSettled([
      Promise.resolve().then(() => c.service.approve(decision.id)),
      Promise.resolve().then(() => c.service.approve(decision.id)),
    ])
    const fulfilled = results.filter((result) => result.status === 'fulfilled')
    const rejected = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected')
    expect(fulfilled).toHaveLength(1)
    expect(rejected).toHaveLength(1)
    expect((rejected[0]?.reason as UserError).code).toBe('notReviewable')
    await c.effects.idle()
    expect(rawOutbounds(c.store)).toHaveLength(1)
    expect(c.sends).toHaveLength(1)
    expect(c.engine.decision(decision.id)).toMatchObject({ status: 'sending', outboundId: 'outbound-1' })
  })
})
