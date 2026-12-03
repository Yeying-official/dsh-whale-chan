import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { conversationWorkspace } from '../src/executor/workspace.ts'
import { inboundMessage } from './fixtures/domain.ts'
import { jsonBody, request } from './fixtures/http.ts'
import {
  ExecutorHold,
  classifyAnswer,
  serveRuntime,
  startPipeline,
  type PipelineHarness,
  type PipelineOptions,
  type RuntimeHttp,
} from './fixtures/pipeline.ts'

let root = ''
let harness: PipelineHarness | undefined
let http: RuntimeHttp | undefined

async function start(options: Omit<PipelineOptions, 'stateDir'> = {}): Promise<PipelineHarness> {
  harness = await startPipeline({ stateDir: join(root, 'state'), ...options })
  return harness
}

function capturedTaskId(h: PipelineHarness): string {
  const row = h.runtime.store.db.prepare('SELECT task_id FROM decisions LIMIT 1').get() as Record<string, unknown>
  const taskId = String(row['task_id'])
  if (taskId === 'null') throw new Error('the message did not create a task')
  return taskId
}

function notices(h: PipelineHarness): Record<string, unknown>[] {
  return h.runtime.store.read
    .audit({ limit: 100 })
    .items.filter((item) => item.type === 'notice')
    .map((item) => item.data as Record<string, unknown>)
}

/** The default harness target with one explicit automatic decision mode. */
function targetSettings(approvalMode: string): PipelineOptions['settings'] {
  return {
    targets: {
      rows: [
        {
          kind: 'at-me',
          id: 'target-1',
          label: '全局 @我',
          mentionOnly: true,
          replyMode: 'auto',
          approvalMode,
          enabled: true,
        },
      ],
    },
  }
}

async function deliverTask(h: PipelineHarness, overrides: Record<string, unknown> = {}): Promise<string> {
  h.model.current.classifyAnswer = classifyAnswer('task')
  h.channel.emit(inboundMessage({ text: '帮我整理发布说明', ...overrides }))
  await h.runtime.effects.idle()
  return capturedTaskId(h)
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'whale-chan-task-'))
})

afterEach(async () => {
  await http?.close()
  http = undefined
  await harness?.runtime.stop()
  harness = undefined
  await rm(root, { recursive: true, force: true })
})

describe('capturing and approving a task', () => {
  it('creates an awaiting approval that GET tasks reports', async () => {
    const h = await start()
    const taskId = await deliverTask(h)
    http = await serveRuntime(h.runtime)

    const response = await request(http.baseUrl, '/whale-chan/api/tasks')
    expect(response.status).toBe(200)
    const body = (await response.json()) as { items: { id: string; status: string }[] }
    expect(body.items).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: taskId, status: 'awaiting-approval' })]),
    )

    const notices = h.runtime.store.read
      .audit({ limit: 50 })
      .items.filter((item) => item.type === 'notice')
      .map((item) => item.data as Record<string, unknown>)
    expect(notices).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'task_captured', taskId })]))
    // A captured task never starts by itself.
    expect(h.executor.executed).toEqual([])
    expect(h.channel.sends).toEqual([])
  })

  it('runs only after approval and posts one result back to the thread', async () => {
    const h = await start()
    const taskId = await deliverTask(h)
    http = await serveRuntime(h.runtime)

    const approved = await request(http.baseUrl, `/whale-chan/api/tasks/${taskId}/approve`, jsonBody('POST', {}))
    expect(approved.status).toBe(200)
    await h.runtime.effects.idle()

    expect(h.executor.executed).toHaveLength(1)
    const task = h.runtime.engine.task(taskId)
    // A task without an explicitly chosen directory runs where its conversation
    // lives, which is the same directory the replier uses.
    expect(h.executor.executed[0]?.workspace).toBe(
      conversationWorkspace(join(h.runtime.stateDir, 'workspaces'), task?.threadKey ?? ''),
    )
    expect(task?.status).toBe('succeeded')
    expect(task?.result).toMatchObject({ summary: '已经整理好了。', sessionId: 'session-1' })
    expect(h.runtime.store.assignments.get(task?.assignmentId as string)?.state).toBe('ended')

    expect(h.channel.sends).toHaveLength(1)
    expect(h.channel.sends[0]).toMatchObject({ kind: 'reply' })
    expect(h.channel.sends[0]?.text).toContain('整理发布说明')
    expect(h.channel.sends[0]?.text).toContain('已经整理好了。')
    expect(h.channel.sends[0]?.text).not.toContain('session-1')
    expect(h.channel.sends[0]?.text).not.toContain('会话：')
    const outbound = h.runtime.store.db.prepare('SELECT status FROM outbound LIMIT 1').get() as Record<string, unknown>
    expect(outbound['status']).toBe('sent')
  })

  it('does not run a task that was never approved', async () => {
    const h = await start()
    const taskId = await deliverTask(h)
    h.runtime.effects.enqueue('launch', taskId, {})
    await h.runtime.effects.idle()

    expect(h.executor.executed).toEqual([])
    expect(h.runtime.engine.task(taskId)?.status).toBe('awaiting-approval')
    const notices = h.runtime.store.read
      .audit({ limit: 50 })
      .items.filter((item) => item.type === 'notice')
      .map((item) => item.data as Record<string, unknown>)
    expect(notices).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'task_launch_refused' })]))
  })

  it('refuses a launch whose assignment does not own the task', async () => {
    const h = await start()
    const taskId = await deliverTask(h)
    const task = h.runtime.engine.task(taskId)
    if (!task?.approvalId) throw new Error('missing approval')
    h.runtime.engine.approveTask(taskId, {
      by: 'owner',
      at: h.clock.now().toISOString(),
      workspace: join(h.runtime.stateDir, 'tasks', taskId),
    })
    h.runtime.effects.enqueue('launch', taskId, { assignmentId: 'assignment-other' })
    await h.runtime.effects.idle()

    expect(h.executor.executed).toEqual([])
    const notices = h.runtime.store.read
      .audit({ limit: 50 })
      .items.filter((item) => item.type === 'notice')
      .map((item) => item.data as Record<string, unknown>)
    expect(notices).toEqual(expect.arrayContaining([expect.objectContaining({ reason: 'assignment_mismatch' })]))
  })

  it('does not run a launch row that survived a cancellation', async () => {
    const h = await start()
    const taskId = await deliverTask(h)
    const task = h.runtime.engine.task(taskId)
    if (!task?.approvalId) throw new Error('missing approval')
    // Approve and cancel without a launch effect, then replay a stale launch row.
    const approved = h.runtime.engine.approveTask(taskId, {
      by: 'owner',
      at: h.clock.now().toISOString(),
      workspace: join(h.runtime.stateDir, 'tasks', taskId),
    })
    h.runtime.engine.cancelTask(taskId, { by: 'owner', at: h.clock.now().toISOString(), reason: '不需要了' })
    h.runtime.effects.enqueue('launch', taskId, {
      assignmentId: approved.assignment.id,
      workspace: approved.assignment.workspace,
    })

    await h.runtime.effects.idle()
    expect(h.executor.executed).toEqual([])
    expect(h.runtime.engine.task(taskId)?.status).toBe('cancelled')
    expect(h.channel.sends).toEqual([])
  })
})

describe('reporting a finished task', () => {
  it('reports a failed run locally and never posts a success message', async () => {
    const h = await start()
    h.executor.result = { outcome: 'failed', summary: '', sessionId: 'session-2', error: 'failed: worker crashed' }
    const taskId = await deliverTask(h)
    http = await serveRuntime(h.runtime)
    await request(http.baseUrl, `/whale-chan/api/tasks/${taskId}/approve`, jsonBody('POST', {}))
    await h.runtime.effects.idle()

    expect(h.runtime.engine.task(taskId)?.status).toBe('failed')
    expect(h.channel.sends).toEqual([])
    const notices = h.runtime.store.read
      .audit({ limit: 50 })
      .items.filter((item) => item.type === 'notice')
      .map((item) => item.data as Record<string, unknown>)
    expect(notices).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'task_failed', taskId })]))
  })

  it('addresses a direct-message result to its peer', async () => {
    const h = await start({
      settings: {
        targets: {
          rows: [{ kind: 'dm', id: 'target-dm', label: 'Bob', mentionOnly: false, replyMode: 'auto', enabled: true }],
        },
      },
    })
    const taskId = await deliverTask(h, {
      id: 'message-dm-task',
      targetId: 'target-dm',
      threadKey: 'dm:user-9',
      kind: 'dm',
      conversationId: 'user-9',
      conversationType: 'direct',
      sender: { userId: 'user-9', nick: 'Bob' },
    })
    http = await serveRuntime(h.runtime)
    await request(http.baseUrl, `/whale-chan/api/tasks/${taskId}/approve`, jsonBody('POST', {}))
    await h.runtime.effects.idle()

    expect(h.channel.sends).toHaveLength(1)
    expect(h.channel.sends[0]?.target).toEqual({
      kind: 'dm',
      conversationId: 'user-9',
      peerUserId: 'user-9',
    })
    expect(h.channel.sends[0]?.text).toContain('已经整理好了。')
    expect(h.channel.sends[0]?.text).not.toContain('会话：')
    expect(h.channel.sends[0]?.text).not.toContain('session-1')
  })

  it('strips internal routing and session lines from the result reply', async () => {
    const h = await start()
    h.executor.result = {
      outcome: 'succeeded',
      summary:
        '发布说明已整理好。\nRoute: fast-path — 单文件新建\nAegis Reason Note: 内部理由\n会话：whale-task-task-1-c236a8a7\nSession: whale-task-task-1\n可以直接发布。',
      sessionId: 'whale-task-task-1-c236a8a7',
    }
    const taskId = await deliverTask(h, { id: 'message-internal-lines' })
    http = await serveRuntime(h.runtime)
    await request(http.baseUrl, `/whale-chan/api/tasks/${taskId}/approve`, jsonBody('POST', {}))
    await h.runtime.effects.idle()

    const text = h.channel.sends[0]?.text ?? ''
    expect(text).toContain('任务「')
    expect(text).toContain('发布说明已整理好。')
    expect(text).toContain('可以直接发布。')
    expect(text).not.toMatch(/Route:|Aegis Reason Note:|会话：|Session:/u)
    expect(text).not.toContain('whale-task-task-1')
  })

  it('falls back when every summary line is internal', async () => {
    const h = await start()
    h.executor.result = {
      outcome: 'succeeded',
      summary: 'Route: fast-path\nSession: whale-task-hidden',
      sessionId: 'whale-task-hidden',
    }
    const taskId = await deliverTask(h, { id: 'message-empty-summary' })
    http = await serveRuntime(h.runtime)
    await request(http.baseUrl, `/whale-chan/api/tasks/${taskId}/approve`, jsonBody('POST', {}))
    await h.runtime.effects.idle()

    const text = h.channel.sends[0]?.text ?? ''
    expect(text).toContain('这次没有文字汇报，详情可以在面板里查看。')
    expect(text).not.toContain('whale-task-hidden')
  })

  it('delivers a succeeded manifest to its explicit group and records the result', async () => {
    const h = await start()
    const taskId = await deliverTask(h, { id: 'message-delivery-task' })
    const task = h.runtime.engine.task(taskId)
    if (!task) throw new Error('the captured task disappeared')
    const workspace = h.runtime.taskWorkspace(task).path
    await mkdir(workspace, { recursive: true })
    await writeFile(join(workspace, 'report.md'), 'hello')
    h.executor.result = {
      outcome: 'succeeded',
      summary: '已经整理好了。',
      sessionId: 'session-1',
      delivery: { recipients: [{ kind: 'group', conversationId: 'cid-1' }], files: ['report.md'] },
    }
    http = await serveRuntime(h.runtime)
    await request(http.baseUrl, `/whale-chan/api/tasks/${taskId}/approve`, jsonBody('POST', {}))
    await h.runtime.effects.idle()

    const assignmentId = h.runtime.engine.task(taskId)?.assignmentId
    expect(h.channel.fileSends).toHaveLength(1)
    expect(h.channel.fileSends[0]).toMatchObject({
      target: { kind: 'group', conversationId: 'cid-1' },
      idempotencyKey: `task-deliver:${taskId}:${assignmentId ?? ''}:0:0`,
    })
    expect(h.runtime.delivery?.summary(taskId)).toMatchObject({
      taskId,
      state: 'done',
      counts: { sent: 1 },
    })
    // The thread report is unchanged by the file path.
    expect(h.channel.sends).toHaveLength(1)
    expect(h.channel.sends[0]?.text).toContain('已经整理好了。')
  })

  it('stages nothing for a task without a manifest', async () => {
    const h = await start()
    const taskId = await deliverTask(h, { id: 'message-no-manifest' })
    http = await serveRuntime(h.runtime)
    await request(http.baseUrl, `/whale-chan/api/tasks/${taskId}/approve`, jsonBody('POST', {}))
    await h.runtime.effects.idle()

    expect(h.runtime.engine.task(taskId)?.status).toBe('succeeded')
    expect(h.runtime.delivery?.summary(taskId)).toBeUndefined()
    expect(h.channel.fileSends).toEqual([])
    expect(
      h.runtime.store.read.audit({ limit: 100 }).items.filter((item) => item.type.startsWith('delivery.')),
    ).toEqual([])
  })

  it('keeps a refused manifest visible as a skipped delivery', async () => {
    const h = await start()
    h.executor.result = {
      outcome: 'succeeded',
      summary: '已经整理好了。',
      sessionId: 'session-1',
      deliveryError: 'delivery_invalid_json',
    }
    const taskId = await deliverTask(h, { id: 'message-refused-manifest' })
    http = await serveRuntime(h.runtime)
    await request(http.baseUrl, `/whale-chan/api/tasks/${taskId}/approve`, jsonBody('POST', {}))
    await h.runtime.effects.idle()

    expect(h.channel.fileSends).toEqual([])
    expect(h.runtime.delivery?.summary(taskId)).toMatchObject({
      state: 'skipped',
      reason: 'delivery_invalid_json',
    })
  })

  it('never delivers a failed run, even when it carried a manifest', async () => {
    const h = await start()
    h.executor.result = {
      outcome: 'failed',
      summary: '',
      sessionId: 'session-2',
      error: 'failed: worker crashed',
      delivery: { recipients: [{ kind: 'group', conversationId: 'cid-1' }], files: ['report.md'] },
    }
    const taskId = await deliverTask(h, { id: 'message-failed-delivery' })
    http = await serveRuntime(h.runtime)
    await request(http.baseUrl, `/whale-chan/api/tasks/${taskId}/approve`, jsonBody('POST', {}))
    await h.runtime.effects.idle()

    expect(h.runtime.engine.task(taskId)?.status).toBe('failed')
    expect(h.runtime.delivery?.summary(taskId)).toBeUndefined()
    expect(h.channel.fileSends).toEqual([])
  })
})

describe('automatic approval mode', () => {
  it('auto-approves a captured task and enqueues the launch', async () => {
    const h = await start({ settings: targetSettings('auto-approve') })
    // Hold the executor before it reports itself started, so the state between
    // the decision and the launch can be observed without racing the queue.
    const hold = new ExecutorHold()
    h.executor.hold = hold
    h.model.current.classifyAnswer = classifyAnswer('task')
    h.channel.emit(inboundMessage({ text: '帮我整理发布说明' }))
    await hold.entered

    const taskId = capturedTaskId(h)
    const task = h.runtime.engine.task(taskId)
    if (!task) throw new Error('the capture did not create a task')
    expect(task.status).toBe('approved')
    const approval = h.runtime.store.approvals.byTaskId(taskId)
    expect(approval?.status).toBe('approved')
    expect(approval?.decidedBy).toBe('approval-mode')
    expect(approval?.note).toBe('auto-approved by target approval mode')
    const assignmentId = task.assignmentId ?? ''
    expect(h.runtime.store.assignments.get(assignmentId)?.state).toBe('pending')
    expect(h.runtime.effects.pending()).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'launch', key: taskId })]),
    )
    // The person never acted, and the capture notice still exists.
    expect(notices(h)).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'task_captured', taskId })]))
    // The assignment runs in the same workspace an explicit approval would use.
    const workspace = h.runtime.taskWorkspace(task).path

    hold.release()
    await h.runtime.effects.idle()
    expect(h.runtime.engine.task(taskId)?.status).toBe('succeeded')
    expect(h.executor.executed).toHaveLength(1)
    expect(h.executor.executed[0]?.workspace).toBe(workspace)
  })

  it('auto-rejects a captured task without creating an assignment', async () => {
    const h = await start({ settings: targetSettings('auto-reject') })
    const taskId = await deliverTask(h)

    const task = h.runtime.engine.task(taskId)
    expect(task?.status).toBe('rejected')
    expect(task?.assignmentId).toBeNull()
    const approval = h.runtime.store.approvals.byTaskId(taskId)
    expect(approval?.status).toBe('rejected')
    expect(approval?.decidedBy).toBe('approval-mode')
    expect(approval?.note).toBe('auto-rejected by target approval mode')
    expect(h.executor.executed).toEqual([])
    expect(h.runtime.effects.pending().filter((row) => row.kind === 'launch')).toEqual([])
  })

  it('leaves a task from a manual target for a person to decide', async () => {
    const h = await start()
    const taskId = await deliverTask(h)

    expect(h.runtime.engine.task(taskId)?.status).toBe('awaiting-approval')
    expect(h.runtime.store.approvals.byTaskId(taskId)?.decidedBy).toBeNull()
    expect(h.executor.executed).toEqual([])
    expect(h.runtime.effects.pending()).toEqual([])
  })

  it('records a refused decision when the approval already expired', async () => {
    const h = await start({ settings: { tasks: { approvalTtlHours: 1 } } })
    // Capture through the manual path, so the decide effect can be enqueued
    // after the clock moved past the approval's lifetime. The expire pass runs on
    // a timer the harness does not fire, so an expired approval still sits on an
    // `awaiting-approval` task here.
    const taskId = await deliverTask(h)
    h.clock.advance(2 * 3_600_000)

    h.runtime.effects.enqueue('decide', taskId, { taskId, approvalMode: 'auto-approve' })
    await h.runtime.effects.idle()

    expect(notices(h)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'task_decision_refused', taskId, reason: 'approvalExpired' }),
      ]),
    )
    const task = h.runtime.engine.task(taskId)
    expect(task?.status).toBe('awaiting-approval')
    expect(task?.assignmentId).toBeNull()
    expect(h.executor.executed).toEqual([])
    expect(h.runtime.effects.pending().filter((row) => row.kind === 'launch')).toEqual([])
    // A refusal is not a failure: the effect completed and nothing is retried.
    expect(h.runtime.effects.dead()).toEqual([])
  })

  it('stays silent when a person already decided the task', async () => {
    const h = await start()
    const taskId = await deliverTask(h)
    const task = h.runtime.engine.task(taskId)
    if (!task?.approvalId) throw new Error('missing approval')
    const decided = h.runtime.engine.approveTask(taskId, {
      by: 'owner',
      at: h.clock.now().toISOString(),
      workspace: join(h.runtime.stateDir, 'tasks', taskId),
    })

    h.runtime.effects.enqueue('decide', taskId, { taskId, approvalMode: 'auto-approve' })
    await h.runtime.effects.idle()

    expect(h.runtime.engine.task(taskId)?.status).toBe('approved')
    expect(h.runtime.engine.task(taskId)?.assignmentId).toBe(decided.assignment.id)
    expect(h.executor.executed).toEqual([])
    expect(notices(h).filter((notice) => notice['kind'] === 'task_decision_refused')).toEqual([])
    expect(h.runtime.effects.pending().filter((row) => row.kind === 'launch')).toEqual([])
  })
})
