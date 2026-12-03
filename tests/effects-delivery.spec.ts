import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Engine } from '../src/core/index.ts'
import type { DeliveryManifest } from '../src/shared/delivery.ts'
import { DeliveryStore, type DeliverySummaryRecord } from '../src/app/delivery-store.ts'
import { Effects } from '../src/app/effects.ts'
import { DELIVERY_CHANNEL_WAIT_MS, DeliveryEffects } from '../src/app/effects-delivery.ts'
import { Kv } from '../src/app/kv.ts'
import { SettingsService } from '../src/app/settings.ts'
import { Store } from '../src/app/store.ts'
import { createClock, createIds, inboundMessage, type MutableClock } from './fixtures/domain.ts'
import { FakeChannel } from './fixtures/pipeline.ts'

interface Harness {
  readonly root: string
  readonly store: Store
  readonly engine: Engine
  readonly clock: MutableClock
  readonly settings: SettingsService
  readonly delivery: DeliveryStore
  readonly effects: Effects
  /** `undefined` models a runtime whose channel is not attached. */
  channel: FakeChannel | undefined
  taskId: string
  assignmentId: string
  workspace: string
}

let h: Harness

function groupRecipient(conversationId = 'cid-1'): DeliveryManifest['recipients'][number] {
  return { kind: 'group', conversationId }
}

function userRecipient(userId: string): DeliveryManifest['recipients'][number] {
  return { kind: 'user', userId }
}

async function createHarness(): Promise<Harness> {
  const root = await mkdtemp(join(tmpdir(), 'ws19-delivery-'))
  const store = Store.open(root)
  const clock = createClock()
  const ids = createIds()
  const engine = new Engine({
    repos: store,
    ids,
    clock,
    emit: (event) => store.appendEvent(event.type, event.at, event.data),
  })
  const settings = new SettingsService(store, clock)
  const delivery = new DeliveryStore(new Kv(store))
  const effects = new Effects(store, { now: () => clock.now().getTime() })
  const channel = new FakeChannel()
  const harness: Harness = {
    root,
    store,
    engine,
    clock,
    settings,
    delivery,
    effects,
    channel,
    taskId: '',
    assignmentId: '',
    workspace: '',
  }
  new DeliveryEffects({
    engine,
    store,
    settings,
    delivery,
    channel: () => harness.channel,
    clock,
  }).register(effects)
  effects.start({ concurrency: 1 })
  return harness
}

/** Drive one task to `succeeded` with a real ended assignment. */
async function succeed(options: { workspace?: string } = {}): Promise<void> {
  const workspace = options.workspace ?? join(h.root, 'workspace')
  await mkdir(workspace, { recursive: true })
  h.workspace = workspace
  const { decision } = h.engine.receive(inboundMessage())
  const classified = h.engine.classify(decision.id, {
    intent: 'task',
    task: { title: '整理发布说明' },
    approvalTtlMs: 3_600_000,
  })
  const taskId = classified.taskId
  if (taskId === null) throw new Error('the decision did not create a task')
  const approved = h.engine.approveTask(taskId, { by: 'owner', at: h.clock.now().toISOString(), workspace })
  h.engine.assignmentStarted(taskId, approved.assignment.id, { sessionId: 'session-1' })
  h.engine.assignmentEnded(taskId, approved.assignment.id, {
    outcome: 'succeeded',
    result: { summary: 'done', sessionId: 'session-1' },
  })
  h.taskId = taskId
  h.assignmentId = approved.assignment.id
}

/** Enqueue one delivery payload and wait for the queue to finish it. */
async function deliver(
  manifest?: DeliveryManifest,
  error?: string,
  assignmentId: string = h.assignmentId,
): Promise<void> {
  const payload: Record<string, unknown> = { taskId: h.taskId, assignmentId }
  if (manifest !== undefined) payload['manifest'] = manifest
  if (error !== undefined) payload['error'] = error
  h.effects.enqueue('deliver', h.taskId, payload)
  await h.effects.idle()
}

function summary(): DeliverySummaryRecord {
  const record = h.delivery.summary(h.taskId)
  if (record === undefined) throw new Error('the delivery effect wrote no summary')
  return record
}

interface AuditLine {
  readonly type: string
  readonly data: Record<string, unknown>
}

function audit(): AuditLine[] {
  return h.store.read
    .audit({ limit: 200 })
    .items.map((item) => ({ type: item.type, data: (item.data ?? {}) as Record<string, unknown> }))
}

function deliveryAudit(): AuditLine[] {
  return audit().filter((item) => item.type.startsWith('delivery.'))
}

async function writeReport(name = 'report.md', content = 'hello'): Promise<void> {
  await writeFile(join(h.workspace, name), content)
}

beforeEach(async () => {
  h = await createHarness()
})

afterEach(async () => {
  // A waiting row arms the queue's resume timer; stop it before the database
  // handle closes, or the timer fires on finalized statements.
  await h.effects.drain()
  h.store.close()
  await rm(h.root, { recursive: true, force: true })
})

describe('delivering one task result', () => {
  it('sends to an explicit group and records the summary, the item and the audit', async () => {
    await succeed()
    await writeReport()
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })

    expect(h.channel?.fileSends).toHaveLength(1)
    const send = h.channel?.fileSends[0]
    expect(send?.target).toEqual({ kind: 'group', conversationId: 'cid-1' })
    expect(basename(send?.filePath ?? '')).toBe('report.md')
    expect(send?.idempotencyKey).toBe(`task-deliver:${h.taskId}:${h.assignmentId}:0:0`)

    const record = summary()
    expect(record).toMatchObject({
      taskId: h.taskId,
      assignmentId: h.assignmentId,
      state: 'done',
      files: ['report.md'],
      counts: { sent: 1, unknown: 0, failed: 0, gone: 0, skipped: 0 },
    })
    expect(record.recipients).toEqual([{ kind: 'group', label: 'cid-1' }])
    expect(record.items).toEqual([{ recipient: 'cid-1', kind: 'group', file: 'report.md', state: 'sent' }])
    expect(record.startedAt).toMatch(/^\d{4}-/)
    expect(record.finishedAt).toMatch(/^\d{4}-/)
    // No absolute path is ever persisted.
    expect(JSON.stringify(record)).not.toContain(h.workspace)

    const events = deliveryAudit()
    expect(events.map((event) => event.type)).toEqual(expect.arrayContaining(['delivery.sent', 'delivery.completed']))
    const sent = events.find((event) => event.type === 'delivery.sent')
    expect(sent?.data).toMatchObject({
      taskId: h.taskId,
      assignmentId: h.assignmentId,
      kind: 'group',
      recipient: 'cid-1',
      file: 'report.md',
      result: 'sent',
    })
    expect(JSON.stringify(events)).not.toContain(h.workspace)
  })

  it('sends to an explicit one-to-one peer by user id', async () => {
    await succeed()
    await writeReport()
    await deliver({ recipients: [userRecipient('u-1')], files: ['report.md'] })

    expect(h.channel?.fileSends[0]?.target).toEqual({ kind: 'dm', peerUserId: 'u-1' })
    expect(summary()).toMatchObject({ state: 'done', counts: { sent: 1 } })
  })

  it('resolves a name that discovery reports exactly once', async () => {
    h.channel!.discoveryResults = [{ kind: 'dm', id: 'u-9', label: 'Alice' }]
    await succeed()
    await writeReport()
    await deliver({ recipients: [{ kind: 'user', name: 'Alice' }], files: ['report.md'] })

    expect(h.channel?.discoveries).toEqual([{ kind: 'dm', query: 'Alice' }])
    expect(h.channel?.fileSends[0]?.target).toEqual({ kind: 'dm', peerUserId: 'u-9' })
    expect(summary()).toMatchObject({
      state: 'done',
      recipients: [{ kind: 'user', label: 'Alice' }],
    })
  })

  it('counts a discovery candidate reported twice only once', async () => {
    h.channel!.discoveryResults = [
      { kind: 'dm', id: 'u-1', label: 'Alice' },
      { kind: 'dm', id: 'u-1', label: 'Alice' },
    ]
    await succeed()
    await writeReport()
    await deliver({ recipients: [{ kind: 'user', name: 'Alice' }], files: ['report.md'] })

    expect(h.channel?.fileSends).toHaveLength(1)
    expect(h.channel?.fileSends[0]?.target).toEqual({ kind: 'dm', peerUserId: 'u-1' })
    expect(summary()).toMatchObject({ state: 'done' })
  })

  it('does not let two empty-id candidates become a unique match', async () => {
    h.channel!.discoveryResults = [
      { kind: 'dm', id: '', label: 'Alice' },
      { kind: 'dm', id: '', label: 'Alice' },
    ]
    await succeed()
    await writeReport()
    await deliver({ recipients: [{ kind: 'user', name: 'Alice' }], files: ['report.md'] })

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'failed', counts: { failed: 1 } })
    expect(summary().items[0]).toMatchObject({ file: '*', state: 'failed', error: 'recipient_not_found' })
  })

  it('marks an ambiguous name failed and keeps delivering to the other recipients', async () => {
    h.channel!.discoveryResults = [
      { kind: 'dm', id: 'u-1', label: 'Alice' },
      { kind: 'dm', id: 'u-2', label: 'Alice' },
    ]
    await succeed()
    await writeReport()
    await deliver({ recipients: [{ kind: 'user', name: 'Alice' }, groupRecipient()], files: ['report.md'] })

    expect(h.channel?.fileSends).toHaveLength(1)
    expect(h.channel?.fileSends[0]?.target).toEqual({ kind: 'group', conversationId: 'cid-1' })
    const record = summary()
    expect(record).toMatchObject({ state: 'failed', counts: { sent: 1, failed: 1 } })
    const failed = record.items.find((item) => item.state === 'failed')
    expect(failed).toMatchObject({ recipient: 'Alice', kind: 'user', file: '*', error: 'recipient_ambiguous' })

    const events = deliveryAudit()
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'delivery.failed' }),
        expect.objectContaining({ type: 'delivery.sent' }),
        expect.objectContaining({
          type: 'delivery.completed',
          data: expect.objectContaining({
            state: 'failed',
            counts: { sent: 1, unknown: 0, failed: 1, gone: 0, skipped: 0 },
          }),
        }),
      ]),
    )
  })

  it('marks a name discovery does not find as recipient_not_found and keeps the other sends', async () => {
    h.channel!.discoveryResults = []
    await succeed()
    await writeReport()
    await deliver({ recipients: [{ kind: 'user', name: 'Nobody' }, groupRecipient()], files: ['report.md'] })

    expect(h.channel?.fileSends).toHaveLength(1)
    expect(summary()).toMatchObject({ state: 'failed', counts: { sent: 1, failed: 1 } })
    expect(summary().items[0]).toMatchObject({ file: '*', state: 'failed', error: 'recipient_not_found' })
  })

  it('marks a broken discovery as recipient_unresolved without losing the other sends', async () => {
    h.channel!.discoveryError = new Error('dws contact search failed')
    await succeed()
    await writeReport()
    await deliver({ recipients: [{ kind: 'group', name: '项目群' }, groupRecipient()], files: ['report.md'] })

    expect(h.channel?.fileSends).toHaveLength(1)
    expect(summary().items.map((item) => item.error)).toContain('recipient_unresolved')
    expect(summary().state).toBe('failed')
  })
})

describe('file validation is fail-closed', () => {
  it('refuses a relative path that traverses out of the workspace before any send', async () => {
    await succeed()
    await writeFile(join(h.root, 'secret.txt'), 'secret')
    await deliver({ recipients: [groupRecipient()], files: ['../secret.txt'] })

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'skipped', reason: 'delivery_unsafe_path', files: [] })
    expect(deliveryAudit()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'delivery.skipped',
          data: expect.objectContaining({ reason: 'delivery_unsafe_path' }),
        }),
      ]),
    )
  })

  it('refuses an absolute path, even when the file exists', async () => {
    await succeed()
    const outside = join(h.root, 'secret.txt')
    await writeFile(outside, 'secret')
    await deliver({ recipients: [groupRecipient()], files: [outside] })

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'skipped', reason: 'delivery_unsafe_path', files: [] })
    expect(JSON.stringify(summary())).not.toContain(h.root)
  })

  it('refuses a link that points outside the workspace', async () => {
    await succeed()
    const outside = join(h.root, 'outside')
    await mkdir(outside, { recursive: true })
    await writeFile(join(outside, 'secret.txt'), 'secret')
    try {
      // A junction works on Windows without Developer Mode; POSIX ignores the type.
      await symlink(outside, join(h.workspace, 'escape'), 'junction')
    } catch (error) {
      // A host that forbids links cannot prove this case; the other escapes cover it.
      if ((error as NodeJS.ErrnoException).code === 'EPERM') return
      throw error
    }

    await deliver({ recipients: [groupRecipient()], files: ['escape/secret.txt'] })

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'failed', reason: 'file_outside_workspace' })
  })

  it('refuses the whole run when one of several files is missing, before any discovery', async () => {
    await succeed()
    await writeReport()
    await deliver({
      recipients: [{ kind: 'user', name: 'Alice' }, groupRecipient()],
      files: ['report.md', 'missing.txt'],
    })

    expect(h.channel?.fileSends).toEqual([])
    // File validation runs first: no recipient was resolved.
    expect(h.channel?.discoveries).toEqual([])
    expect(summary()).toMatchObject({ state: 'failed', reason: 'file_missing' })
  })

  it('refuses a directory in place of a file', async () => {
    await succeed()
    await writeReport()
    await mkdir(join(h.workspace, 'folder'))
    await deliver({ recipients: [groupRecipient()], files: ['report.md', 'folder'] })

    expect(summary()).toMatchObject({ state: 'failed', reason: 'file_not_regular' })
    expect(h.channel?.fileSends).toEqual([])
  })

  it('refuses a file above the size limit', async () => {
    h.settings.patchInternal('delivery', { maxFileBytes: 1_048_576 })
    await succeed()
    await writeReport()
    await writeFile(join(h.workspace, 'big.bin'), Buffer.alloc(1_048_577))
    await deliver({ recipients: [groupRecipient()], files: ['report.md', 'big.bin'] })

    expect(summary()).toMatchObject({ state: 'failed', reason: 'file_too_large' })
    expect(h.channel?.fileSends).toEqual([])
  })
})

describe('when the run must do nothing', () => {
  it('skips every send when delivery is disabled, with one visible skipped record', async () => {
    h.settings.patchInternal('delivery', { enabled: false })
    await succeed()
    await writeReport()
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'skipped', reason: 'delivery_disabled' })
    expect(deliveryAudit().map((event) => event.type)).toContain('delivery.skipped')
  })

  it('records a manifest the parser refused as skipped, with no send', async () => {
    await succeed()
    await deliver(undefined, 'delivery_invalid_json')

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'skipped', reason: 'delivery_invalid_json' })
    expect(deliveryAudit().map((event) => event.type)).toContain('delivery.skipped')
  })

  it('does nothing at all for a task that asked for nothing', async () => {
    await succeed()
    await deliver()

    expect(h.delivery.summary(h.taskId)).toBeUndefined()
    expect(deliveryAudit()).toEqual([])
    expect(h.channel?.fileSends).toEqual([])

    // A task without a manifest is not a skipped delivery: even with the switch
    // off it writes no record.
    h.settings.patchInternal('delivery', { enabled: false })
    await deliver()
    expect(h.delivery.summary(h.taskId)).toBeUndefined()
    expect(deliveryAudit()).toEqual([])
  })

  it('waits for a channel that is not attached yet, then delivers', async () => {
    await succeed()
    await writeReport()
    const channel = h.channel
    h.channel = undefined
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })

    // The attempt was deferred, not failed: the files are still owed.
    expect(h.delivery.summary(h.taskId)).toBeUndefined()
    expect(h.effects.pending()).toEqual([expect.objectContaining({ kind: 'deliver', state: 'waiting' })])
    expect(deliveryAudit()).toEqual([])

    h.channel = channel
    h.clock.advance(DELIVERY_CHANNEL_WAIT_MS)
    await h.effects.idle()

    expect(channel?.fileSends).toHaveLength(1)
    expect(summary()).toMatchObject({ state: 'done', counts: { sent: 1 } })
  })

  it('keeps waiting while the channel never becomes available', async () => {
    await succeed()
    await writeReport()
    h.channel = undefined
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })

    // Waiting for a channel is a slow deferral, not a 1 Hz poll.
    const pending = h.effects.pending()
    expect(pending).toHaveLength(1)
    expect((pending[0]?.dueAt ?? 0) - h.clock.now().getTime()).toBe(DELIVERY_CHANNEL_WAIT_MS)

    h.clock.advance(5_000)
    await h.effects.idle()

    expect(h.delivery.summary(h.taskId)).toBeUndefined()
    expect(deliveryAudit()).toEqual([])
    expect(h.effects.pending()).toEqual([expect.objectContaining({ kind: 'deliver', state: 'waiting' })])
  })

  it('fails visibly when the assignment workspace cannot be found', async () => {
    await succeed()
    await writeReport()
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] }, undefined, 'assignment-missing')

    expect(summary()).toMatchObject({ state: 'failed', reason: 'workspace_missing' })
    expect(h.channel?.fileSends).toEqual([])
  })
})

describe('idempotency', () => {
  it('never sends the same task twice', async () => {
    await succeed()
    await writeReport()
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })
    const first = summary()

    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })

    expect(h.channel?.fileSends).toHaveLength(1)
    expect(summary()).toEqual(first)
  })

  it('never resends a slot another attempt left sending, and reports it unknown', async () => {
    await succeed()
    await writeReport()
    h.delivery.putItem(h.taskId, h.assignmentId, 0, 0, {
      state: 'sending',
      recipient: { kind: 'group', label: 'cid-1' },
      file: 'report.md',
      at: h.clock.now().toISOString(),
    })
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'failed', counts: { unknown: 1 } })
    expect(summary().items[0]).toMatchObject({
      file: 'report.md',
      state: 'unknown',
      error: 'delivery_unproven',
    })
    expect(deliveryAudit()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'delivery.unknown',
          data: expect.objectContaining({ result: 'unknown', reason: 'delivery_unproven' }),
        }),
      ]),
    )
  })

  it('never resends a slot that already failed', async () => {
    await succeed()
    await writeReport()
    h.delivery.putItem(h.taskId, h.assignmentId, 0, 0, {
      state: 'failed',
      recipient: { kind: 'group', label: 'cid-1' },
      file: 'report.md',
      at: h.clock.now().toISOString(),
      error: 'dws rejected the send',
    })
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'failed', counts: { failed: 1 } })
    expect(summary().items[0]).toMatchObject({ state: 'failed', error: 'dws rejected the send' })
  })
})

describe('dry run and per-file outcomes', () => {
  it('records a dry-run send as skipped, not as a failure', async () => {
    await succeed()
    await writeReport()
    h.channel!.fileSendResults = [{ result: 'skipped' }]
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })

    expect(summary()).toMatchObject({
      state: 'skipped',
      counts: { sent: 0, unknown: 0, failed: 0, gone: 0, skipped: 1 },
    })
    expect(summary().items[0]).toMatchObject({ state: 'skipped' })
    expect(deliveryAudit().map((event) => event.type)).toContain('delivery.skipped')
  })

  it('fails the run when one file could not be proven sent, keeping the others', async () => {
    await succeed()
    await writeReport('a.txt')
    await writeReport('b.txt')
    h.channel!.fileSendResults = [{ result: 'sent' }, { result: 'unknown', error: 'dws send timed out' }]
    await deliver({ recipients: [groupRecipient()], files: ['a.txt', 'b.txt'] })

    expect(h.channel?.fileSends).toHaveLength(2)
    expect(summary()).toMatchObject({
      state: 'failed',
      counts: { sent: 1, unknown: 1 },
    })
    expect(deliveryAudit().map((event) => event.type)).toEqual(
      expect.arrayContaining(['delivery.sent', 'delivery.unknown', 'delivery.completed']),
    )
  })

  it('treats a gone recipient as a failed delivery', async () => {
    await succeed()
    await writeReport()
    h.channel!.fileSendResults = [{ result: 'gone', error: 'chat not found' }]
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })

    expect(summary()).toMatchObject({
      state: 'failed',
      counts: { sent: 0, unknown: 0, failed: 0, gone: 1, skipped: 0 },
    })
    expect(summary().items[0]).toMatchObject({ file: 'report.md', state: 'gone' })
    const events = deliveryAudit()
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'delivery.failed',
          data: expect.objectContaining({ result: 'gone' }),
        }),
        expect.objectContaining({
          type: 'delivery.completed',
          data: expect.objectContaining({ state: 'failed', counts: expect.objectContaining({ gone: 1 }) }),
        }),
      ]),
    )
  })

  it('never stores a local path from a channel error, in any common shape', async () => {
    await succeed()
    await writeReport()
    const leaked = join(h.workspace, 'report.md')
    const slashed = leaked.replace(/\\/g, '/').toUpperCase()
    h.channel!.fileSendResults = [{ result: 'failed', error: `upload failed: path=${leaked} [ ${slashed} ]` }]
    await deliver({ recipients: [groupRecipient()], files: ['report.md'] })

    const record = summary()
    const serialized = JSON.stringify({ record, events: deliveryAudit() })
    expect(record.state).toBe('failed')
    expect(record.items[0]?.error).toContain('[path]')
    expect(record.items[0]?.error).not.toMatch(/[A-Za-z]:[\\/]/)
    expect(serialized).not.toContain(h.workspace)
  })
})

describe('defensive payloads and canonical relative paths', () => {
  const UNSAFE_FILES = ['C:\\secret.txt', '/etc/passwd', '..\\secret.txt', '\\\\server\\share\\x']

  it.each(UNSAFE_FILES)('refuses an unsafe defensive payload file %s', async (file) => {
    await succeed()
    await writeReport()
    await deliver({ recipients: [groupRecipient()], files: [file] })

    expect(h.channel?.fileSends).toEqual([])
    const record = summary()
    expect(record).toMatchObject({ state: 'skipped', reason: 'delivery_unsafe_path', files: [] })
    // The refused path is never echoed into storage or the audit.
    const serialized = JSON.stringify({ record, events: deliveryAudit() })
    expect(serialized).not.toContain(file)
    expect(serialized).not.toContain(h.workspace)
  })

  it.each(['bad\u0007name.md', `${'a'.repeat(261)}`])(
    'refuses a control-character or over-long defensive file name',
    async (file) => {
      await succeed()
      await writeReport()
      await deliver({ recipients: [groupRecipient()], files: [file] })

      expect(h.channel?.fileSends).toEqual([])
      expect(summary()).toMatchObject({ state: 'skipped', reason: 'delivery_unsafe_path', files: [] })
    },
  )

  it('refuses a defensive payload over the recipient limit', async () => {
    await succeed()
    await writeReport()
    const recipients = Array.from({ length: 6 }, (_value, index) => userRecipient(`u-${index}`))
    await deliver({ recipients, files: ['report.md'] })

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'skipped', reason: 'delivery_too_many_recipients', files: [] })
  })

  it('refuses a defensive payload over the file limit', async () => {
    await succeed()
    await writeReport()
    const files = Array.from({ length: 6 }, () => 'report.md')
    await deliver({ recipients: [groupRecipient()], files })

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'skipped', reason: 'delivery_too_many_files', files: [] })
  })

  it('refuses option-looking and control-character recipient text', async () => {
    await succeed()
    await writeReport()
    await deliver({
      recipients: [
        { kind: 'user', userId: '-rf' },
        { kind: 'group', conversationId: '--all' },
        { kind: 'user', name: 'Alice\u0007' },
        groupRecipient(),
      ],
      files: ['report.md'],
    })

    expect(h.channel?.fileSends).toEqual([])
    expect(summary()).toMatchObject({ state: 'skipped', reason: 'delivery_invalid_shape', files: [] })
  })

  it('stores a canonical relative name for ./report.md', async () => {
    await succeed()
    await writeReport()
    await deliver({ recipients: [groupRecipient()], files: ['./report.md'] })

    expect(h.channel?.fileSends).toHaveLength(1)
    expect(basename(h.channel?.fileSends[0]?.filePath ?? '')).toBe('report.md')
    expect(summary().files).toEqual(['report.md'])
    expect(summary().items[0]?.file).toBe('report.md')
    expect(JSON.stringify(summary())).not.toContain(h.workspace)
  })

  it('sends one file once when two safe names address it', async () => {
    await succeed()
    await writeReport()
    await deliver({ recipients: [groupRecipient()], files: ['report.md', './report.md'] })

    expect(h.channel?.fileSends).toHaveLength(1)
    expect(summary().files).toEqual(['report.md'])
  })

  it('keeps a refused-manifest reason to a stable code', async () => {
    await succeed()
    await deliver(undefined, 'C:\\secret.txt')

    expect(summary()).toMatchObject({ state: 'skipped', reason: 'delivery_refused' })
    expect(JSON.stringify(summary())).not.toContain('C:\\secret.txt')
  })

  it('keeps an open: prefixed id without doubling the prefix', async () => {
    await succeed()
    await writeReport()
    await deliver({ recipients: [{ kind: 'user', openDingTalkId: 'open:OD-1' }], files: ['report.md'] })

    expect(h.channel?.fileSends[0]?.target).toEqual({ kind: 'dm', peerUserId: 'open:OD-1' })
  })
})

describe('resolved-address deduplication', () => {
  it('sends once when the same person is named through different identifiers', async () => {
    h.channel!.discoveryResults = [{ kind: 'dm', id: 'u-1', label: 'Alice' }]
    await succeed()
    await writeReport('f.txt')
    await deliver({
      recipients: [
        userRecipient('u-1'),
        userRecipient('u-1'),
        { kind: 'user', openDingTalkId: 'X' },
        { kind: 'user', name: 'Alice' },
      ],
      files: ['f.txt'],
    })

    const keys = h.channel?.fileSends.map((send) => send.idempotencyKey)
    expect(keys).toEqual([
      `task-deliver:${h.taskId}:${h.assignmentId}:0:0`,
      `task-deliver:${h.taskId}:${h.assignmentId}:2:0`,
    ])
    expect(summary()).toMatchObject({ state: 'done', counts: { sent: 2 } })
    expect(summary().recipients).toHaveLength(2)
  })
})
