/**
 * WS22 integration: the all-conversations target through the real runtime,
 * SQLite store, effects queue and policy helpers.
 *
 * Only the channel, model, research and executor are test doubles. The tests
 * pin three things a pure policy table cannot: the pre-classification mention
 * gate saves model calls while still persisting the inbound message, the reply
 * gate and task approval read the same governing row, and the workspace/title
 * of a full-context conversation is derived from its own thread key.
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { normalizeEvent } from '../src/channel/normalize.ts'
import type { DwsTarget } from '../src/channel/types.ts'
import type { InboundMessage } from '../src/core/model.ts'
import { conversationWorkspace, conversationWorkspaceDigest } from '../src/executor/workspace.ts'
import { inboundMessage } from './fixtures/domain.ts'
import { classifyAnswer, startPipeline, type PipelineHarness, type PipelineOptions } from './fixtures/pipeline.ts'

let root = ''
let harness: PipelineHarness | undefined
let instance = 0

async function start(options: Omit<PipelineOptions, 'stateDir'> = {}): Promise<PipelineHarness> {
  // Each harness in one test gets its own state directory: several cases restart
  // the runtime inside a single test and must not see another harness's rows.
  instance += 1
  harness = await startPipeline({ stateDir: join(root, `state-${instance}`), ...options })
  return harness
}

/** Emit one inbound message and let every due effect run. */
async function deliver(h: PipelineHarness, overrides: Record<string, unknown> = {}): Promise<void> {
  h.channel.emit(inboundMessage(overrides))
  await h.runtime.effects.idle()
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'whale-chan-all-chat-'))
})

afterEach(async () => {
  await harness?.runtime.stop()
  harness = undefined
  await rm(root, { recursive: true, force: true })
})

const ALL = '@all'
const GROUP_ROW = {
  kind: 'group',
  id: 'cid-1',
  label: '项目群',
  mentionOnly: true,
  replyMode: 'auto',
  approvalMode: 'manual',
  enabled: true,
}
const ALL_ROW = {
  kind: 'all',
  id: ALL,
  label: '全部会话',
  mentionOnly: true,
  replyMode: 'review',
  approvalMode: 'manual',
  enabled: true,
}

function allRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...ALL_ROW, ...overrides }
}
function groupRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...GROUP_ROW, ...overrides }
}
function atMeRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'at-me',
    id: 'at-me',
    label: '@我',
    mentionOnly: true,
    replyMode: 'auto',
    approvalMode: 'manual',
    enabled: true,
    ...overrides,
  }
}
function dmRow(id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'dm',
    id,
    label: id,
    mentionOnly: false,
    replyMode: 'auto',
    approvalMode: 'manual',
    enabled: true,
    ...overrides,
  }
}

/** Settings with exactly these target rows and optional other block overrides. */
function rowsSettings(
  rows: readonly Record<string, unknown>[],
  rest: Record<string, unknown> = {},
): Omit<PipelineOptions, 'stateDir'> {
  return { settings: { targets: { rows: [...rows] }, ...rest } }
}

/** An all-group message; `targetId` defaults to `@all` (the all-group stream delivered first). */
function groupMessage(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'message-group-1',
    kind: 'group',
    targetId: ALL,
    threadKey: 'group:cid-1',
    conversationId: 'cid-1',
    conversationType: 'group',
    addressed: false,
    text: '大家好，群里随便聊聊',
    mentions: [],
    sender: { userId: 'user-2', nick: 'Bob', openDingTalkId: 'od-bob' },
    ...overrides,
  }
}

/** An all-dm message: the peer is known only by its open id on the flattened payload. */
function dmMessage(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'message-dm-1',
    kind: 'dm',
    targetId: ALL,
    threadKey: 'dm:od-peer',
    conversationId: 'od-peer',
    conversationType: 'direct',
    addressed: true,
    text: '在吗？',
    mentions: [],
    sender: { userId: 'od-peer', nick: 'Alice', openDingTalkId: 'od-peer' },
    ...overrides,
  }
}

/** Model requests that are classifier calls (the bounded 800-char JSON answer). */
function classifyCalls(h: PipelineHarness): number {
  return h.model.current.requests.filter((request) => request.maxChars === 800).length
}
function totalModelCalls(h: PipelineHarness): number {
  return h.model.current.requests.length
}

interface DecisionRow {
  readonly id: string
  readonly taskId: string | null
}

function decisionRows(h: PipelineHarness): DecisionRow[] {
  return (
    h.runtime.store.db.prepare('SELECT id, task_id FROM decisions ORDER BY rowid').all() as readonly Record<
      string,
      unknown
    >[]
  ).map((row) => ({ id: String(row['id']), taskId: row['task_id'] === null ? null : String(row['task_id']) }))
}
function onlyDecision(h: PipelineHarness) {
  const rows = decisionRows(h)
  expect(rows).toHaveLength(1)
  const decision = h.runtime.engine.decision(rows[0]!.id)
  if (!decision) throw new Error('the decision disappeared')
  return decision
}
function taskIds(h: PipelineHarness): string[] {
  return (
    h.runtime.store.db.prepare('SELECT id FROM tasks ORDER BY rowid').all() as readonly Record<string, unknown>[]
  ).map((row) => String(row['id']))
}
function approvalCount(h: PipelineHarness): number {
  const row = h.runtime.store.db.prepare('SELECT COUNT(*) AS n FROM approvals').get() as Record<string, unknown>
  return Number(row['n'] ?? 0)
}

describe('WS22 pre-classification mention gate (governing row)', () => {
  it('E(b): an unaddressed group message governed only by the enabled all row is deferred before any model call', async () => {
    const h = await start(rowsSettings([allRow()]))
    await deliver(h, groupMessage())

    expect(classifyCalls(h)).toBe(0)
    expect(totalModelCalls(h)).toBe(0)
    expect(h.runtime.effects.pending().filter((row) => row.kind === 'compose' || row.kind === 'research')).toEqual([])
    expect(taskIds(h)).toEqual([])
    expect(approvalCount(h)).toBe(0)
    expect(h.channel.sends).toEqual([])
    // The message, thread and decision are still persisted for audit and dedupe.
    expect(h.runtime.store.messages.get('message-group-1')).toMatchObject({
      id: 'message-group-1',
      targetId: '@all',
      kind: 'group',
      threadKey: 'group:cid-1',
    })
    expect(h.runtime.engine.thread('group:cid-1')).toMatchObject({
      key: 'group:cid-1',
      kind: 'group',
      targetId: '@all',
      title: '@全部',
    })
    expect(onlyDecision(h)).toMatchObject({ status: 'deferred', reason: 'not_addressed' })
  })

  it('E(b): stops on either the all row or the global mention switch, and never when both are off', async () => {
    // all.mentionOnly=true, global off → still stopped before the model.
    const rowOnly = await start(
      rowsSettings([allRow({ mentionOnly: true })], { reply: { requireMentionInGroups: false } }),
    )
    await deliver(rowOnly, groupMessage())
    expect(classifyCalls(rowOnly)).toBe(0)
    expect(onlyDecision(rowOnly)).toMatchObject({ status: 'deferred', reason: 'not_addressed' })
    await rowOnly.runtime.stop()
    harness = undefined

    // all.mentionOnly=false, global on → still stopped before the model.
    const globalOnly = await start(
      rowsSettings([allRow({ mentionOnly: false })], { reply: { requireMentionInGroups: true } }),
    )
    await deliver(globalOnly, groupMessage())
    expect(classifyCalls(globalOnly)).toBe(0)
    expect(onlyDecision(globalOnly)).toMatchObject({ status: 'deferred', reason: 'not_addressed' })
    await globalOnly.runtime.stop()
    harness = undefined

    // Both off → the message is classified and, with an auto all row, answered.
    const bothOff = await start(
      rowsSettings([allRow({ mentionOnly: false, replyMode: 'auto' })], { reply: { requireMentionInGroups: false } }),
    )
    await deliver(bothOff, groupMessage())
    expect(classifyCalls(bothOff)).toBe(1)
    expect(totalModelCalls(bothOff)).toBe(2)
    expect(onlyDecision(bothOff).status).toBe('sent')
    expect(bothOff.channel.sends).toHaveLength(1)
  })

  it('E(a): with an explicit group row an unaddressed message is classified and can capture a task from either stream', async () => {
    for (const [sourceTargetId, id] of [
      [ALL, 'message-all-first'],
      ['cid-1', 'message-group-first'],
    ] as const) {
      const h = await start(rowsSettings([allRow(), groupRow({ approvalMode: 'auto-reject' })]))
      h.model.current.classifyAnswer = classifyAnswer('task')
      await deliver(h, groupMessage({ id, targetId: sourceTargetId }))
      expect(classifyCalls(h), sourceTargetId).toBe(1)
      expect(totalModelCalls(h), sourceTargetId).toBe(1)
      const ids = taskIds(h)
      expect(ids, sourceTargetId).toHaveLength(1)
      const task = h.runtime.engine.task(ids[0]!)
      expect(task?.status, sourceTargetId).toBe('rejected')
      // The explicit group row's approvalMode decided the task, not the all row's manual default.
      expect(h.runtime.store.approvals.byTaskId(ids[0]!)?.decidedBy, sourceTargetId).toBe('approval-mode')
      expect(h.runtime.store.approvals.byTaskId(ids[0]!)?.status, sourceTargetId).toBe('rejected')
      await h.runtime.stop()
      harness = undefined
    }
  })

  it('E(a): an explicit group row with mentionOnly off and the global switch off is not stopped and the reply gate allows it', async () => {
    const h = await start(
      rowsSettings(
        [allRow({ mentionOnly: true, replyMode: 'review' }), groupRow({ mentionOnly: false, replyMode: 'auto' })],
        {
          reply: { requireMentionInGroups: false },
        },
      ),
    )
    // Delivered by the all-group process first: the governing row is still the explicit group row.
    await deliver(h, groupMessage({ targetId: ALL, addressed: false }))
    expect(classifyCalls(h)).toBe(1)
    expect(totalModelCalls(h)).toBe(2)
    expect(onlyDecision(h).status).toBe('sent')
    expect(h.channel.sends).toHaveLength(1)
    expect(h.channel.sends[0]).toMatchObject({ kind: 'reply', target: { kind: 'group', conversationId: 'cid-1' } })
  })

  it('E(a): while all is active a disabled explicit group row is ignored, so the all row early-stops the unaddressed message', async () => {
    const h = await start(rowsSettings([allRow(), groupRow({ enabled: false, mentionOnly: true })]))
    await deliver(h, groupMessage({ targetId: ALL, addressed: false }))
    // WS22-fix1: the disabled group row no longer governs under an active all row;
    // the governing row is all, so the pre-classification mention gate applies.
    expect(classifyCalls(h)).toBe(0)
    expect(totalModelCalls(h)).toBe(0)
    expect(h.channel.sends).toEqual([])
    expect(onlyDecision(h)).toMatchObject({ status: 'deferred', reason: 'not_addressed' })
    expect(h.runtime.store.messages.get('message-group-1')).toMatchObject({ id: 'message-group-1', targetId: '@all' })
  })

  it('E(a): an addressed message whose explicit group row is disabled is answered under the enabled auto all row', async () => {
    const h = await start(
      rowsSettings([
        allRow({ replyMode: 'auto', approvalMode: 'manual' }),
        groupRow({ enabled: false, replyMode: 'off', approvalMode: 'auto-reject', mentionOnly: false }),
      ]),
    )
    await deliver(h, groupMessage({ targetId: ALL, addressed: true, text: '@鲸鱼酱 帮我看看' }))
    expect(classifyCalls(h)).toBe(1)
    expect(onlyDecision(h).status).toBe('sent')
    expect(h.channel.sends).toHaveLength(1)
    expect(h.channel.sends[0]).toMatchObject({
      kind: 'reply',
      target: { kind: 'group', conversationId: 'cid-1' },
    })
  })

  it('E(c): a disabled or removed all row never stops the model; chat gets target_disabled/target_missing and tasks are still captured', async () => {
    const disabled = await start(rowsSettings([allRow({ enabled: false })]))
    await deliver(disabled, groupMessage({ id: 'disabled-chat' }))
    expect(classifyCalls(disabled)).toBe(1)
    expect(totalModelCalls(disabled)).toBe(1)
    expect(onlyDecision(disabled)).toMatchObject({ status: 'deferred', reason: 'target_disabled' })
    expect(taskIds(disabled)).toEqual([])
    await disabled.runtime.stop()
    harness = undefined

    const removed = await start(rowsSettings([]))
    await deliver(removed, groupMessage({ id: 'removed-chat' }))
    expect(classifyCalls(removed)).toBe(1)
    expect(totalModelCalls(removed)).toBe(1)
    expect(onlyDecision(removed)).toMatchObject({ status: 'deferred', reason: 'target_missing' })
    await removed.runtime.stop()
    harness = undefined

    // A task classification is still captured while the all row is disabled: it
    // waits for a person, the existing post-classification semantics are kept.
    const disabledTask = await start(rowsSettings([allRow({ enabled: false })]))
    disabledTask.model.current.classifyAnswer = classifyAnswer('task')
    await deliver(disabledTask, groupMessage({ id: 'disabled-task' }))
    expect(classifyCalls(disabledTask)).toBe(1)
    const ids = taskIds(disabledTask)
    expect(ids).toHaveLength(1)
    expect(disabledTask.runtime.engine.task(ids[0]!)?.status).toBe('awaiting-approval')
    expect(disabledTask.runtime.store.approvals.byTaskId(ids[0]!)).toMatchObject({ status: 'pending', decidedBy: null })
  })

  it('E(d): addressed all-group messages are classified, never stopped by the mention gate', async () => {
    const h = await start(rowsSettings([allRow()]))
    await deliver(h, groupMessage({ addressed: true, text: '@鲸鱼酱 帮我看看' }))
    expect(classifyCalls(h)).toBe(1)
    expect(totalModelCalls(h)).toBe(2)
  })
})

describe('WS22 default review, explicit auto and approval modes', () => {
  it('drafts an addressed all-group message under the default review all row without queueing a send', async () => {
    const h = await start(rowsSettings([allRow()]))
    await deliver(h, groupMessage({ addressed: true, text: '@鲸鱼酱 帮我看看' }))
    expect(classifyCalls(h)).toBe(1)
    const decision = onlyDecision(h)
    expect(decision.status).toBe('drafted')
    expect(decision.draft?.text.length).toBeGreaterThan(0)
    expect(decision.outboundId).toBeNull()
    expect(h.channel.sends).toEqual([])
    expect(h.runtime.store.outbound.pending()).toEqual([])
  })

  it('auto-replies to an addressed all-group message when the all row is explicitly auto', async () => {
    const h = await start(rowsSettings([allRow({ replyMode: 'auto' })]))
    await deliver(h, groupMessage({ addressed: true, text: '@鲸鱼酱 帮我看看' }))
    expect(classifyCalls(h)).toBe(1)
    expect(onlyDecision(h).status).toBe('sent')
    expect(h.channel.sends).toHaveLength(1)
    expect(h.channel.sends[0]).toMatchObject({ kind: 'reply', target: { kind: 'group', conversationId: 'cid-1' } })
  })

  it('an enabled at-me row overrides the all row for addressed all-group messages (replyMode and approvalMode)', async () => {
    // Chat: the at-me row's auto mode is used even though the all row defaults to review.
    const chat = await start(rowsSettings([allRow(), atMeRow({ replyMode: 'auto', approvalMode: 'manual' })]))
    await deliver(chat, groupMessage({ addressed: true, text: '@鲸鱼酱 帮我看看' }))
    expect(classifyCalls(chat)).toBe(1)
    expect(onlyDecision(chat).status).toBe('sent')
    expect(chat.channel.sends).toHaveLength(1)
    await chat.runtime.stop()
    harness = undefined

    // Task: the at-me row's auto-reject approval mode is used, not the all row's manual default.
    const task = await start(rowsSettings([allRow(), atMeRow({ replyMode: 'review', approvalMode: 'auto-reject' })]))
    task.model.current.classifyAnswer = classifyAnswer('task')
    await deliver(task, groupMessage({ id: 'override-task', addressed: true, text: '@鲸鱼酱 帮我整理' }))
    expect(classifyCalls(task)).toBe(1)
    const ids = taskIds(task)
    expect(ids).toHaveLength(1)
    expect(task.runtime.engine.task(ids[0]!)?.status).toBe('rejected')
    expect(task.runtime.store.approvals.byTaskId(ids[0]!)).toMatchObject({
      status: 'rejected',
      decidedBy: 'approval-mode',
    })
  })

  it('R1: a disabled at-me row never overrides: an @ all-group message uses the explicit auto group row and is answered', async () => {
    const h = await start(
      rowsSettings([
        allRow({ replyMode: 'review', approvalMode: 'manual' }),
        groupRow({ replyMode: 'auto', approvalMode: 'auto-reject', mentionOnly: false }),
        atMeRow({ enabled: false, replyMode: 'off', approvalMode: 'auto-approve' }),
      ]),
    )
    await deliver(h, groupMessage({ addressed: true, text: '@鲸鱼酱 帮我看看', targetId: ALL }))
    expect(classifyCalls(h)).toBe(1)
    expect(totalModelCalls(h)).toBe(2)
    expect(onlyDecision(h).status).toBe('sent')
    expect(h.channel.sends).toHaveLength(1)
    await h.runtime.stop()
    harness = undefined

    // With a task, the same disabled at-me row must not override either: the
    // group row's auto-reject wins and no target_disabled ever appears.
    const task = await start(
      rowsSettings([
        allRow({ replyMode: 'review', approvalMode: 'manual' }),
        groupRow({ replyMode: 'auto', approvalMode: 'auto-reject', mentionOnly: false }),
        atMeRow({ enabled: false, replyMode: 'off', approvalMode: 'auto-approve' }),
      ]),
    )
    task.model.current.classifyAnswer = classifyAnswer('task')
    await deliver(task, groupMessage({ id: 'r1-task', addressed: true, text: '@鲸鱼酱 帮我整理', targetId: ALL }))
    expect(classifyCalls(task)).toBe(1)
    const ids = taskIds(task)
    expect(ids).toHaveLength(1)
    expect(task.runtime.engine.task(ids[0]!)?.status).toBe('rejected')
    expect(task.runtime.store.approvals.byTaskId(ids[0]!)).toMatchObject({
      status: 'rejected',
      decidedBy: 'approval-mode',
    })
    expect(onlyDecision(task).reason).not.toBe('target_disabled')
  })

  it('drafts an all-dm message under the default review all row and sends only when the row is auto', async () => {
    const review = await start(rowsSettings([allRow()]))
    await deliver(review, dmMessage())
    expect(classifyCalls(review)).toBe(1)
    expect(totalModelCalls(review)).toBe(2)
    expect(onlyDecision(review).status).toBe('drafted')
    expect(review.channel.sends).toEqual([])
    expect(review.runtime.store.outbound.pending()).toEqual([])
    expect(review.runtime.engine.thread('dm:od-peer')).toMatchObject({ kind: 'dm', targetId: '@all', title: 'Alice' })
    await review.runtime.stop()
    harness = undefined

    const auto = await start(rowsSettings([allRow({ replyMode: 'auto' })]))
    await deliver(auto, dmMessage())
    expect(classifyCalls(auto)).toBe(1)
    expect(onlyDecision(auto).status).toBe('sent')
    expect(auto.channel.sends).toHaveLength(1)
    expect(auto.channel.sends[0]).toMatchObject({
      kind: 'reply',
      target: { kind: 'dm', conversationId: 'od-peer', peerUserId: 'open:od-peer' },
    })
  })

  it('leaves an all-dm captured task awaiting a person by default and honours explicit auto-approve/auto-reject', async () => {
    const manual = await start(rowsSettings([allRow()]))
    manual.model.current.classifyAnswer = classifyAnswer('task')
    await deliver(manual, dmMessage({ id: 'dm-task-manual' }))
    expect(classifyCalls(manual)).toBe(1)
    const manualIds = taskIds(manual)
    expect(manualIds).toHaveLength(1)
    expect(manual.runtime.engine.task(manualIds[0]!)?.status).toBe('awaiting-approval')
    expect(manual.runtime.store.approvals.byTaskId(manualIds[0]!)).toMatchObject({ status: 'pending', decidedBy: null })
    expect(manual.executor.executed).toEqual([])
    await manual.runtime.stop()
    harness = undefined

    const approve = await start(rowsSettings([allRow({ approvalMode: 'auto-approve' })]))
    approve.model.current.classifyAnswer = classifyAnswer('task')
    await deliver(approve, dmMessage({ id: 'dm-task-approve' }))
    const approveIds = taskIds(approve)
    expect(approveIds).toHaveLength(1)
    expect(approve.runtime.store.approvals.byTaskId(approveIds[0]!)).toMatchObject({
      status: 'approved',
      decidedBy: 'approval-mode',
    })
    await approve.runtime.stop()
    harness = undefined

    const reject = await start(rowsSettings([allRow({ approvalMode: 'auto-reject' })]))
    reject.model.current.classifyAnswer = classifyAnswer('task')
    await deliver(reject, dmMessage({ id: 'dm-task-reject' }))
    const rejectIds = taskIds(reject)
    expect(rejectIds).toHaveLength(1)
    expect(reject.runtime.engine.task(rejectIds[0]!)?.status).toBe('rejected')
    expect(reject.runtime.store.approvals.byTaskId(rejectIds[0]!)?.decidedBy).toBe('approval-mode')
    expect(reject.executor.executed).toEqual([])
  })

  it('matches an explicit open: dm row for an all-dm first message and falls back to all for the unprovable bare-userId row', async () => {
    // open:<openDingTalkId> is provable from the payload: the explicit auto row governs and sends.
    const open = await start(
      rowsSettings([allRow({ replyMode: 'review' }), dmRow('open:od-peer', { replyMode: 'auto' })]),
    )
    await deliver(open, dmMessage({ targetId: ALL }))
    expect(classifyCalls(open)).toBe(1)
    expect(onlyDecision(open).status).toBe('sent')
    expect(open.channel.sends).toHaveLength(1)
    await open.runtime.stop()
    harness = undefined

    // Known limitation: a bare-userId row cannot be matched to an open-id-only all-dm payload,
    // so the all row's safe review default applies when the all stream delivered first.
    const residual = await start(
      rowsSettings([allRow({ replyMode: 'review' }), dmRow('u-staff', { replyMode: 'auto' })]),
    )
    await deliver(residual, dmMessage({ targetId: ALL }))
    expect(classifyCalls(residual)).toBe(1)
    expect(totalModelCalls(residual)).toBe(2)
    expect(onlyDecision(residual).status).toBe('drafted')
    expect(residual.channel.sends).toEqual([])
    await residual.runtime.stop()
    harness = undefined

    // When the thread is already bound to the explicit dm row, that binding still wins.
    const bound = await start(rowsSettings([allRow({ replyMode: 'review' }), dmRow('u-staff', { replyMode: 'auto' })]))
    await deliver(bound, dmMessage({ targetId: 'u-staff' }))
    expect(classifyCalls(bound)).toBe(1)
    expect(onlyDecision(bound).status).toBe('sent')
    expect(bound.channel.sends).toHaveLength(1)
  })

  it('keeps the ordinary at-me event path unchanged next to an enabled all row', async () => {
    // classify() treats an at-me event with the old first-row rule: its own at-me row's policy.
    const h = await start(
      rowsSettings([allRow({ replyMode: 'review' }), atMeRow({ replyMode: 'auto', approvalMode: 'manual' })]),
    )
    await deliver(h, {
      kind: 'at-me',
      targetId: 'at-me',
      threadKey: 'group:cid-1',
      addressed: true,
      text: '@鲸鱼酱 hi',
    })
    expect(classifyCalls(h)).toBe(1)
    expect(onlyDecision(h).status).toBe('sent')
    expect(h.channel.sends).toHaveLength(1)
  })
})

describe('WS22 dedupe and per-conversation workspaces', () => {
  it('processes one message_id once when the all-group stream and the explicit group stream both deliver it', async () => {
    const h = await start(rowsSettings([allRow(), groupRow({ replyMode: 'auto' })]))
    await deliver(h, groupMessage({ id: 'dup-1', targetId: ALL, addressed: true, text: '@鲸鱼酱 帮我看看' }))
    expect(classifyCalls(h)).toBe(1)
    expect(h.channel.sends).toHaveLength(1)
    // The same message arrives again through the explicit group subscription.
    await deliver(h, groupMessage({ id: 'dup-1', targetId: 'cid-1', addressed: true, text: '@鲸鱼酱 帮我看看' }))
    expect(classifyCalls(h)).toBe(1)
    expect(totalModelCalls(h)).toBe(2)
    expect(h.channel.sends).toHaveLength(1)
    expect(decisionRows(h)).toHaveLength(1)
    expect(h.runtime.store.messages.get('dup-1')?.targetId).toBe('@all')
    expect(h.runtime.engine.thread('group:cid-1')?.counts.inbound).toBe(1)
  })

  it('gives two unnamed all-group threads different paths and digest titles, never the all row label', async () => {
    const h = await start(rowsSettings([allRow({ label: '全部会话备注', replyMode: 'auto' })]))
    h.model.current.classifyAnswer = classifyAnswer('task')
    await deliver(
      h,
      groupMessage({ id: 'ws-1', targetId: ALL, threadKey: 'group:cid-1', conversationId: 'cid-1', addressed: true }),
    )
    await deliver(
      h,
      groupMessage({ id: 'ws-2', targetId: ALL, threadKey: 'group:cid-2', conversationId: 'cid-2', addressed: true }),
    )
    const ids = taskIds(h)
    expect(ids).toHaveLength(2)
    const [first, second] = ids.map((id) => h.runtime.engine.task(id)!)
    const firstWorkspace = h.runtime.taskWorkspace(first!)
    const secondWorkspace = h.runtime.taskWorkspace(second!)
    const workspacesRoot = join(h.runtime.stateDir, 'workspaces')
    expect(firstWorkspace.path).toBe(conversationWorkspace(workspacesRoot, 'group:cid-1'))
    expect(secondWorkspace.path).toBe(conversationWorkspace(workspacesRoot, 'group:cid-2'))
    expect(firstWorkspace.path).not.toBe(secondWorkspace.path)
    const digest = (key: string) => conversationWorkspaceDigest(key).slice(0, 8)
    expect(firstWorkspace.title).toBe(`钉钉 · @全部 · ${digest('group:cid-1')}`)
    expect(secondWorkspace.title).toBe(`钉钉 · @全部 · ${digest('group:cid-2')}`)
    expect(firstWorkspace.title).not.toBe(secondWorkspace.title)
    for (const title of [firstWorkspace.title, secondWorkspace.title]) expect(title).not.toContain('全部会话备注')
    expect(h.runtime.engine.thread('group:cid-1')?.title).toBe('@全部')
    expect(h.runtime.engine.thread('group:cid-2')?.title).toBe('@全部')
  })

  it('puts replies, tasks and the executor of one all-group conversation in one workspace, different from another conversation', async () => {
    const h = await start(rowsSettings([allRow({ replyMode: 'auto', approvalMode: 'auto-approve' })]))
    h.model.current.classifyAnswer = classifyAnswer('task')
    await deliver(
      h,
      groupMessage({
        id: 'ws-exec-1',
        targetId: ALL,
        threadKey: 'group:cid-1',
        conversationId: 'cid-1',
        addressed: true,
      }),
    )
    const ids = taskIds(h)
    expect(ids).toHaveLength(1)
    const task = h.runtime.engine.task(ids[0]!)!
    const expected = conversationWorkspace(join(h.runtime.stateDir, 'workspaces'), 'group:cid-1')
    expect(h.runtime.taskWorkspace(task).path).toBe(expected)
    // The auto-approved assignment ran in that same directory through the real executor seam.
    expect(h.executor.executed).toHaveLength(1)
    expect(h.executor.executed[0]?.workspace).toBe(expected)
    // Replies compute the same directory from the same pure function the workspace
    // service uses (pinned in tests/workspaces.spec.ts).
    expect(conversationWorkspace(join(h.runtime.stateDir, 'workspaces'), task.threadKey)).toBe(expected)
  })
})

describe('WS22 sender-list namespace boundary (SF-1, documented without changing gate matching)', () => {
  it('matches lists against the channel-delivered senderId: open-id-only all senders miss staff-userId entries', async () => {
    const openId = 'od-sender-open'
    const staffId = 'u-sender-staff'
    const sender = { userId: openId, nick: 'Bob', openDingTalkId: openId }

    // 1) blockedSenders with a staff userId does not block an open-id-only all-group @ sender: the auto reply is sent.
    const blockedByStaff = await start(
      rowsSettings([allRow({ replyMode: 'auto' })], { reply: { blockedSenders: [staffId] } }),
    )
    await deliver(
      blockedByStaff,
      groupMessage({ id: 'sf-block-staff', addressed: true, text: '@鲸鱼酱 帮我看看', sender }),
    )
    expect(classifyCalls(blockedByStaff)).toBe(1)
    expect(blockedByStaff.channel.sends).toHaveLength(1)
    await blockedByStaff.runtime.stop()
    harness = undefined

    // 2) allowedSenders containing only a staff userId fails closed for an open-id-only all-dm sender.
    const allowedByStaff = await start(
      rowsSettings([allRow({ replyMode: 'auto' })], { reply: { allowedSenders: [staffId] } }),
    )
    await deliver(allowedByStaff, dmMessage({ id: 'sf-allow-staff', sender }))
    expect(classifyCalls(allowedByStaff)).toBe(1)
    expect(allowedByStaff.channel.sends).toEqual([])
    expect(onlyDecision(allowedByStaff)).toMatchObject({ status: 'deferred', reason: 'sender_not_allowed' })
    await allowedByStaff.runtime.stop()
    harness = undefined

    // 3) Entries that use the delivered open id do match: allowed lets the dm reply through…
    const allowedByOpen = await start(
      rowsSettings([allRow({ replyMode: 'auto' })], { reply: { allowedSenders: [openId] } }),
    )
    await deliver(allowedByOpen, dmMessage({ id: 'sf-allow-open', sender }))
    expect(classifyCalls(allowedByOpen)).toBe(1)
    expect(allowedByOpen.channel.sends).toHaveLength(1)
    await allowedByOpen.runtime.stop()
    harness = undefined

    // …and blocked by the delivered open id refuses to send after classification.
    const blockedByOpen = await start(
      rowsSettings([allRow({ replyMode: 'auto' })], { reply: { blockedSenders: [openId] } }),
    )
    await deliver(blockedByOpen, dmMessage({ id: 'sf-block-open', sender }))
    expect(classifyCalls(blockedByOpen)).toBe(1)
    expect(blockedByOpen.channel.sends).toEqual([])
    expect(onlyDecision(blockedByOpen)).toMatchObject({ status: 'deferred', reason: 'sender_blocked' })
  })
})

describe('WS22-fix1 live regression: owner self-chat on the all-dm stream and disabled legacy rows', () => {
  // Synthetic placeholders mirroring the 0.11.0 runtime defect (lead read-only
  // diagnosis): the owner's auth userId is a staff id (not equal to the open
  // id), the full o2o event only carries the owner's open id and nickname, and
  // the old self-chat dm row is now disabled. No real account identifiers.
  const OWNER_STAFF_ID = 'owner-staff-id'
  const OWNER_OPEN_ID = 'owner-open-id'
  const OWNER_NICK = '测试主人'
  const OWNER_THREAD = `dm:${OWNER_OPEN_ID}`
  const ALL_DWS_TARGET: DwsTarget = { kind: 'all', id: '@all', mentionOnly: true, enabled: true }

  function rawOwnerDm(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      type: 'user_im_message_receive_o2o_all',
      event_id: 'evt-owner-dm-1',
      message_id: 'owner-dm-1',
      sender_open_dingtalk_id: OWNER_OPEN_ID,
      sender: OWNER_NICK,
      content: '在吗？帮我记一下',
      event_time: 1793685857502,
      timestamp: 1793685857502,
      ...overrides,
    }
  }

  function rawOwnerGroup(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      type: 'user_im_message_receive_group_all',
      event_id: 'evt-owner-group-1',
      message_id: 'owner-group-1',
      conversation_id: 'cid-owner-1',
      sender_open_dingtalk_id: OWNER_OPEN_ID,
      sender: OWNER_NICK,
      content: '@测试主人 在吗',
      event_time: 1793685857502,
      timestamp: 1793685857502,
      ...overrides,
    }
  }

  type Normalized = ReturnType<typeof normalizeEvent>

  function normalizeOwner(raw: Record<string, unknown>, ownerNick: string | undefined = OWNER_NICK): Normalized {
    return normalizeEvent(raw, {
      ownerUserId: OWNER_STAFF_ID,
      ...(ownerNick === undefined ? {} : { ownerNick }),
      target: ALL_DWS_TARGET,
      now: () => new Date('2026-12-16T04:00:00.000Z'),
    })
  }

  function ownerInbound(raw: Record<string, unknown>): InboundMessage {
    const result = normalizeOwner(raw)
    if ('skip' in result) throw new Error(`expected an inbound message, got skip=${result.skip}/${result.detail}`)
    return result
  }

  /** Pre-seed the pre-existing self-chat thread, still bound to the old dm row id. */
  function seedLegacyOwnerThread(h: PipelineHarness): void {
    h.runtime.store.threads.save({
      key: OWNER_THREAD,
      targetId: OWNER_STAFF_ID,
      kind: 'dm',
      title: OWNER_NICK,
      peer: { userId: OWNER_OPEN_ID, openDingTalkId: OWNER_OPEN_ID, nick: OWNER_NICK },
      lastMessageAt: '2026-12-15T10:00:00.000Z',
      createdAt: '2026-12-15T09:00:00.000Z',
      counts: { inbound: 1, replied: 0, tasks: 0 },
    })
  }

  function legacyDmRow(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return dmRow(OWNER_STAFF_ID, {
      label: OWNER_NICK,
      enabled: false,
      replyMode: 'auto',
      approvalMode: 'auto-approve',
      ...overrides,
    })
  }

  function latestDecisionOf(h: PipelineHarness) {
    const row = h.runtime.store.db.prepare('SELECT id FROM decisions ORDER BY rowid DESC LIMIT 1').get() as Record<
      string,
      unknown
    >
    return h.runtime.engine.decision(String(row['id']))
  }

  it('auto: ingests the owner all-dm message through the disabled legacy dm row, replies to open:<owner open id>, and defers the echoed reply', async () => {
    const h = await start(
      rowsSettings([allRow({ label: 'all', replyMode: 'auto', approvalMode: 'manual' }), legacyDmRow()]),
    )
    seedLegacyOwnerThread(h)
    const inbound = ownerInbound(rawOwnerDm())
    expect(inbound).toMatchObject({
      id: 'owner-dm-1',
      kind: 'dm',
      targetId: '@all',
      threadKey: OWNER_THREAD,
      conversationType: 'direct',
      conversationId: OWNER_OPEN_ID,
      addressed: true,
      text: '在吗？帮我记一下',
    })
    expect(inbound.sender).toEqual({ userId: OWNER_OPEN_ID, openDingTalkId: OWNER_OPEN_ID, nick: OWNER_NICK })
    expect(inbound.title).toBeUndefined()

    h.channel.emit(inbound)
    await h.runtime.effects.idle()

    // The message, its decision and the advance of the existing thread are persisted.
    expect(h.runtime.store.messages.get('owner-dm-1')).toMatchObject({
      id: 'owner-dm-1',
      targetId: '@all',
      kind: 'dm',
      threadKey: OWNER_THREAD,
      text: '在吗？帮我记一下',
    })
    expect(h.runtime.engine.thread(OWNER_THREAD)).toMatchObject({
      key: OWNER_THREAD,
      kind: 'dm',
      targetId: OWNER_STAFF_ID,
      title: OWNER_NICK,
      counts: { inbound: 2 },
    })
    expect(decisionRows(h)).toHaveLength(1)
    expect(onlyDecision(h)).toMatchObject({ status: 'sent', messageId: 'owner-dm-1' })
    // The governing row is the enabled all row (auto), not the disabled old dm row.
    expect(classifyCalls(h)).toBe(1)
    expect(totalModelCalls(h)).toBe(2)
    expect(h.channel.sends).toHaveLength(1)
    expect(h.channel.sends[0]).toMatchObject({
      kind: 'reply',
      target: { kind: 'dm', conversationId: OWNER_OPEN_ID, peerUserId: `open:${OWNER_OPEN_ID}` },
    })

    // The assistant's own reply comes back through the all-dm stream as the owner.
    // Normalization accepts it as self-chat input, then the pre-classification
    // echo guard defers it: no second classifier/compose call and no new send.
    const sent = h.channel.sends[0]?.text ?? ''
    expect(sent.length).toBeGreaterThan(0)
    const echoed = ownerInbound(rawOwnerDm({ event_id: 'evt-owner-echo-1', message_id: 'owner-echo-1', content: sent }))
    expect(echoed).toMatchObject({
      id: 'owner-echo-1',
      kind: 'dm',
      targetId: '@all',
      threadKey: OWNER_THREAD,
      text: sent,
    })
    h.channel.emit(echoed)
    await h.runtime.effects.idle()

    expect(h.runtime.store.messages.get('owner-echo-1')).toMatchObject({
      id: 'owner-echo-1',
      targetId: '@all',
      threadKey: OWNER_THREAD,
    })
    expect(decisionRows(h)).toHaveLength(2)
    expect(latestDecisionOf(h)).toMatchObject({
      messageId: 'owner-echo-1',
      status: 'deferred',
      reason: 'echo',
      intent: null,
    })
    expect(totalModelCalls(h)).toBe(2)
    expect(classifyCalls(h)).toBe(1)
    expect(h.channel.sends).toHaveLength(1)
  })

  it('review: ingests the owner all-dm message and drafts without sending or queueing an outbound', async () => {
    const h = await start(
      rowsSettings([allRow({ label: 'all', replyMode: 'review', approvalMode: 'manual' }), legacyDmRow()]),
    )
    seedLegacyOwnerThread(h)
    const inbound = ownerInbound(
      rawOwnerDm({ event_id: 'evt-owner-review-1', message_id: 'owner-review-1', content: '帮我查一下明天的安排' }),
    )
    h.channel.emit(inbound)
    await h.runtime.effects.idle()

    // Ingestion is no longer dropped: the row exists even though the default is review.
    expect(h.runtime.store.messages.get('owner-review-1')).toMatchObject({
      id: 'owner-review-1',
      targetId: '@all',
      kind: 'dm',
      threadKey: OWNER_THREAD,
      text: '帮我查一下明天的安排',
    })
    expect(h.runtime.engine.thread(OWNER_THREAD)).toMatchObject({
      kind: 'dm',
      targetId: OWNER_STAFF_ID,
      counts: { inbound: 2 },
    })
    expect(decisionRows(h)).toHaveLength(1)
    const decision = onlyDecision(h)
    expect(decision).toMatchObject({ status: 'drafted', messageId: 'owner-review-1', intent: 'chat' })
    expect(decision.draft?.text.length ?? 0).toBeGreaterThan(0)
    expect(decision.outboundId).toBeNull()
    expect(classifyCalls(h)).toBe(1)
    expect(totalModelCalls(h)).toBe(2)
    expect(h.channel.sends).toEqual([])
    expect(h.runtime.store.outbound.pending()).toEqual([])
  })

  it('still lets an enabled explicit dm row win over the all row (auto on the explicit row replies)', async () => {
    const h = await start(
      rowsSettings([
        allRow({ label: 'all', replyMode: 'review', approvalMode: 'manual' }),
        legacyDmRow({ enabled: true, replyMode: 'auto', approvalMode: 'auto-approve' }),
      ]),
    )
    seedLegacyOwnerThread(h)
    h.channel.emit(ownerInbound(rawOwnerDm({ event_id: 'evt-owner-explicit-1', message_id: 'owner-explicit-1' })))
    await h.runtime.effects.idle()

    expect(decisionRows(h)).toHaveLength(1)
    expect(onlyDecision(h)).toMatchObject({ status: 'sent', messageId: 'owner-explicit-1' })
    expect(h.channel.sends).toHaveLength(1)
    expect(h.channel.sends[0]).toMatchObject({
      kind: 'reply',
      target: { kind: 'dm', conversationId: OWNER_OPEN_ID, peerUserId: `open:${OWNER_OPEN_ID}` },
    })
  })

  it('keeps filtering the owner own message on the all-group stream (only the all-dm stream inherits the self-chat allowance)', () => {
    expect(normalizeOwner(rawOwnerGroup())).toEqual({ skip: 'self', detail: 'sender-is-owner' })
    // Even an @-to-owner text from the owner on the all-group stream is still self.
    expect(normalizeOwner(rawOwnerGroup({ content: '@我 提醒我开会' }))).toEqual({
      skip: 'self',
      detail: 'sender-is-owner',
    })
    // Without a matching nickname the staff-id ownerUserId cannot recognize the
    // open-id-only all-dm sender: it enters as an ordinary DM (SF-2 boundary),
    // while the same event with the matching nickname is accepted as self-chat.
    const withoutNick = normalizeOwner(rawOwnerDm(), undefined)
    expect('skip' in withoutNick).toBe(false)
    const accepted = ownerInbound(rawOwnerDm())
    expect(accepted).toMatchObject({ kind: 'dm', targetId: '@all', threadKey: OWNER_THREAD, addressed: true })
  })
})
