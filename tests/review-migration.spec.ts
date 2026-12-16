import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Engine } from '../src/core/index.ts'
import { MIGRATIONS, SCHEMA_VERSION } from '../src/app/migration.ts'
import { Store } from '../src/app/store.ts'
import { createClock, createIds, inboundMessage } from './fixtures/domain.ts'

let root = ''
let closers: (() => void)[] = []

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'whale-chan-review-migration-'))
  closers = []
})

afterEach(async () => {
  for (const close of closers.reverse()) {
    try {
      close()
    } catch {
      // Already closed.
    }
  }
  await rm(root, { recursive: true, force: true })
})

const V2_OUTBOUND_COLUMNS =
  'id, idempotency_key, kind, target_kind, conversation_id, peer_user_id, text, status, attempts, last_error, sent_at, receipt'

/** Build a bare v2 database with the historical schema 1 and 2 steps only. */
function createV2Database(file: string): DatabaseSync {
  const db = new DatabaseSync(file)
  MIGRATIONS[0]?.(db)
  MIGRATIONS[1]?.(db)
  db.exec('PRAGMA user_version = 2')
  return db
}

function insertOutbound(
  db: DatabaseSync,
  row: {
    id: string
    key?: string
    text?: string
    status?: string
    attempts?: number
    lastError?: string | null
    sentAt?: string | null
    receipt?: string | null
    targetKind?: string
    conversationId?: string
  },
): void {
  db.prepare(
    `INSERT INTO outbound (id, idempotency_key, kind, target_kind, conversation_id, peer_user_id, text, status,
       attempts, last_error, sent_at, receipt)
     VALUES (?, ?, 'reply', ?, ?, NULL, ?, ?, ?, ?, ?, ?)`,
  ).run(
    row.id,
    row.key ?? `key-${row.id}`,
    row.targetKind ?? 'at-me',
    row.conversationId ?? 'conv-1',
    row.text ?? `正文-${row.id}`,
    row.status ?? 'sent',
    row.attempts ?? 1,
    row.lastError ?? null,
    row.sentAt === undefined ? '2026-11-02T09:00:05.000Z' : row.sentAt,
    row.receipt === undefined ? `receipt-${row.id}` : row.receipt,
  )
}

function insertTask(db: DatabaseSync, id: string, threadKey: string, updatedAt = '2026-11-02T09:00:00.000Z'): void {
  db.prepare(
    `INSERT INTO tasks (id, thread_key, requester_json, message_id, title, brief, requirements_json, status,
       approval_id, assignment_id, result_json, reason, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, '[]', 'succeeded', NULL, 'assignment-1', ?, NULL, ?, ?)`,
  ).run(
    id,
    threadKey,
    JSON.stringify({ userId: 'user-1', nick: 'Alice' }),
    `message-${id}`,
    `任务 ${id}`,
    '任务说明',
    JSON.stringify({ summary: '完成' }),
    updatedAt,
    updatedAt,
  )
}

function insertDecision(
  db: DatabaseSync,
  row: { id: string; threadKey: string; outboundId: string | null; status?: string; updatedAt?: string },
): void {
  db.prepare(
    `INSERT INTO decisions (id, message_id, thread_key, intent, status, draft_json, outbound_id, task_id, reason,
       confidence, attempts, at, updated_at)
     VALUES (?, ?, ?, 'chat', ?, ?, ?, NULL, NULL, 0.9, 0, ?, ?)`,
  ).run(
    row.id,
    `message-${row.id}`,
    row.threadKey,
    row.status ?? 'sent',
    JSON.stringify({ text: `草稿 ${row.id}`, researched: false, sources: [] }),
    row.outboundId,
    row.updatedAt ?? '2026-11-02T09:00:00.000Z',
    row.updatedAt ?? '2026-11-02T09:00:00.000Z',
  )
}

function threadKeyColumn(db: DatabaseSync): string | null {
  const columns = db.prepare('PRAGMA table_info(outbound)').all() as unknown as Record<string, unknown>[]
  const found = columns.find((column) => String(column['name']) === 'thread_key')
  return found === undefined ? null : String(found['type'])
}

describe('schema v3 shape and fresh databases', () => {
  it('creates the nullable thread_key column and its composite index on a fresh v3 database', () => {
    const store = Store.open(root)
    closers.push(() => store.close())
    expect(SCHEMA_VERSION).toBe(3)
    expect(store.schemaVersion()).toBe(3)
    expect(threadKeyColumn(store.db)).toBe('TEXT')
    const info = store.db.prepare('PRAGMA table_info(outbound)').all() as unknown as Record<string, unknown>[]
    expect(info.find((column) => column['name'] === 'thread_key')?.['notnull']).toBe(0)
    const index = store.db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'outbound_thread_sent'")
      .get() as Record<string, unknown> | undefined
    expect(String(index?.['sql'])).toContain('(thread_key, status, sent_at)')
    const statusIndex = store.db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'decisions_status_updated'")
      .get() as Record<string, unknown> | undefined
    expect(String(statusIndex?.['sql'])).toContain('decisions(status, updated_at, id)')
  })

  it('writes thread ownership on new replies and follow-ups and keeps it across reopen', async () => {
    const store = Store.open(root)
    const clock = createClock()
    const engine = new Engine({ repos: store, ids: createIds(), clock })
    const { decision } = engine.receive(inboundMessage({ id: 'message-new' }))
    engine.classify(decision.id, { intent: 'chat' })
    engine.draft(decision.id, { text: '新回复', researched: false, sources: [] })
    const reply = engine.queueReply(decision.id, {
      outboundId: 'outbound-new',
      idempotencyKey: `reply:${decision.id}`,
      text: '新回复',
      target: { kind: 'at-me', conversationId: 'conv-1' },
    })
    const followup = engine.queueFollowup({
      threadKey: decision.threadKey,
      target: { kind: 'at-me', conversationId: 'conv-1' },
      text: '任务完成',
      idempotencyKey: 'task-finish:task-new:assignment-1',
      kind: 'reply',
      outboundId: 'outbound-follow',
    })
    expect(reply.threadKey).toBe(decision.threadKey)
    expect(followup.threadKey).toBe(decision.threadKey)
    expect(store.outbound.get('outbound-new')?.threadKey).toBe(decision.threadKey)
    expect(store.outbound.get('outbound-follow')?.threadKey).toBe(decision.threadKey)
    store.close()

    const reopened = Store.open(root)
    closers.push(() => reopened.close())
    expect(reopened.outbound.get('outbound-new')?.threadKey).toBe(decision.threadKey)
    expect(reopened.outbound.get('outbound-follow')?.threadKey).toBe(decision.threadKey)
  })
})

describe('v2 → v3 migration and exact backfill', () => {
  it('preserves every v2 row and backfills only provable reply and task ownership', () => {
    const file = join(root, 'state.db')
    const raw = createV2Database(file)

    // Some unrelated durable data in every v2 table, to prove nothing is dropped or rewritten.
    raw
      .prepare(
        `INSERT INTO threads (key, target_id, kind, title, peer_json, last_message_at, created_at, counts_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'group:g1',
        'cid-1',
        'group',
        '项目群',
        JSON.stringify({ userId: 'user-1', nick: 'Alice' }),
        '2026-11-02T09:00:00.000Z',
        '2026-11-02T08:00:00.000Z',
        JSON.stringify({ inbound: 1, replied: 1, tasks: 1 }),
      )
    raw
      .prepare(
        `INSERT INTO messages (id, thread_key, target_id, kind, conversation_id, conversation_type, title,
         sender_id, sender_nick, sender_open_id, text, addressed, at, received_at, mentions_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        'message-m1',
        'group:g1',
        'cid-1',
        'group',
        'conv-1',
        'group',
        '项目群',
        'user-1',
        'Alice',
        'od-alice',
        '旧消息原文',
        1,
        '2026-11-02T08:59:00.000Z',
        '2026-11-02T09:00:00.000Z',
        '["@bot"]',
      )
    raw
      .prepare(
        `INSERT INTO approvals (id, task_id, status, requested_at, expires_at, decided_at, decided_by, note)
       VALUES (?, ?, 'pending', ?, ?, NULL, NULL, NULL)`,
      )
      .run('approval-1', 'task-1', '2026-11-02T09:00:00.000Z', '2026-11-02T10:00:00.000Z')
    raw
      .prepare(
        `INSERT INTO assignments (id, task_id, state, session_id, workspace, started_at, ended_at, outcome, error)
       VALUES (?, ?, 'ended', ?, ?, ?, ?, 'succeeded', NULL)`,
      )
      .run(
        'assignment-1',
        'task-1',
        'session-1',
        '/workspace/task-1',
        '2026-11-02T09:00:00.000Z',
        '2026-11-02T09:00:01.000Z',
      )
    raw
      .prepare(
        `INSERT INTO effects (id, kind, key, payload_json, state, attempts, due_at, last_error, created_at, updated_at, generation)
       VALUES (?, ?, ?, ?, 'waiting', 2, 1700000000000, '旧错误', 1700000000000, 1700000000001, 3)`,
      )
      .run('effect-1', 'notify', 'key-1', JSON.stringify({ reason: 'old' }))
    raw.prepare("INSERT INTO kv (k, v_json) VALUES ('k-1', ?)").run(JSON.stringify({ value: 1 }))
    raw
      .prepare("INSERT INTO events (type, at, data_json) VALUES ('reply.queued', '2026-11-02T09:00:00.000Z', ?)")
      .run(JSON.stringify({ decisionId: 'd-reply-1' }))
    raw
      .prepare(
        `INSERT INTO settings (block, value_json, revision, updated_at) VALUES ('monitor', ?, 3, '2026-11-02T09:00:00.000Z')`,
      )
      .run(JSON.stringify({ paused: true }))
    raw
      .prepare(
        `INSERT INTO settings_history (block, value_json, revision, source, saved_at) VALUES ('monitor', ?, 3, 'owner', '2026-11-02T09:00:00.000Z')`,
      )
      .run(JSON.stringify({ paused: true }))
    raw.prepare("UPDATE settings_meta SET revision = 3, updated_at = '2026-11-02T09:00:00.000Z' WHERE id = 1").run()

    // Replies: exact decision.outbound_id ownership.
    insertDecision(raw, { id: 'd-reply-1', threadKey: 'group:g1', outboundId: 'o-reply-1' })
    insertOutbound(raw, { id: 'o-reply-1', text: '回复原文  保留', status: 'sent', receipt: 'rcpt-1', attempts: 2 })
    insertDecision(raw, {
      id: 'd-reply-2',
      threadKey: 'at-me:target-2:conv-2',
      outboundId: 'o-reply-2',
      status: 'send_unknown',
    })
    insertOutbound(raw, { id: 'o-reply-2', text: '未知回执', status: 'unknown', sentAt: null, receipt: null })
    // Two decisions that agree on the same thread still prove one owner.
    insertDecision(raw, { id: 'd-same-a', threadKey: 'group:same', outboundId: 'o-same' })
    insertDecision(raw, { id: 'd-same-b', threadKey: 'group:same', outboundId: 'o-same' })
    insertOutbound(raw, { id: 'o-same', text: '同一个线程' })
    // Two decisions that disagree leave the row unknown (NULL).
    insertDecision(raw, { id: 'd-amb-a', threadKey: 'group:a', outboundId: 'o-ambiguous' })
    insertDecision(raw, { id: 'd-amb-b', threadKey: 'group:b', outboundId: 'o-ambiguous' })
    insertOutbound(raw, { id: 'o-ambiguous', text: '歧义归属' })
    // Blank decision thread key proves nothing.
    insertDecision(raw, { id: 'd-blank', threadKey: '', outboundId: 'o-blank' })
    insertOutbound(raw, { id: 'o-blank', text: '空线程' })
    // No decision references this one: keep NULL even though its text matches another reply.
    insertOutbound(raw, { id: 'o-orphan', text: '回复原文  保留', key: 'reply:missing-decision' })

    // Task follow-ups: the key must resolve to exactly one existing task.
    insertTask(raw, 'task-1', 'group:task-1')
    insertTask(raw, 'task:2', 'group:task-2')
    insertTask(raw, 'task-a', 'group:task-a')
    insertTask(raw, 'task-a:b', 'group:task-a-b')
    insertTask(raw, 'task-blank', '')
    insertOutbound(raw, { id: 'o-task-1', key: 'task-finish:task-1:assignment-1', text: '任务一完成' })
    insertOutbound(raw, { id: 'o-task-colon', key: 'task-finish:task:2:assign-9', text: '冒号任务' })
    insertOutbound(raw, { id: 'o-task-amb', key: 'task-finish:task-a:b:assign-1', text: '可解析到两个任务' })
    insertOutbound(raw, { id: 'o-task-unknown', key: 'task-finish:missing-task:assign-1', text: '任务已不存在' })
    insertOutbound(raw, { id: 'o-task-no-assignment', key: 'task-finish:task-1:', text: '缺少 assignment' })
    insertOutbound(raw, { id: 'o-task-bare', key: 'task-finish:task-1', text: '只有前缀' })
    insertOutbound(raw, { id: 'o-task-wrong-prefix', key: 'x-task-finish:task-1:assign-1', text: '不是任务前缀' })
    insertOutbound(raw, { id: 'o-task-blank-thread', key: 'task-finish:task-blank:assign-1', text: '任务无线程' })
    // A key that starts like a task prefix but no tasks row matches it exactly is unknown.
    insertOutbound(raw, { id: 'o-task-prefix-only', key: 'task-finish::assign-1', text: '空任务 id' })
    insertOutbound(raw, { id: 'o-plain', key: 'notice:something', text: '普通通知' })

    const originalColumns: Record<string, string> = {
      messages: '*',
      threads: '*',
      decisions: '*',
      tasks: '*',
      approvals: '*',
      assignments: '*',
      effects: '*',
      events: '*',
      kv: '*',
      settings: '*',
      settings_history: '*',
      settings_meta: '*',
    }
    const before: Record<string, unknown[]> = {
      outbound: raw.prepare(`SELECT ${V2_OUTBOUND_COLUMNS} FROM outbound ORDER BY rowid`).all(),
    }
    for (const [table, columns] of Object.entries(originalColumns)) {
      before[table] = raw.prepare(`SELECT ${columns} FROM ${table} ORDER BY rowid`).all()
    }
    raw.close()

    const store = Store.open(root)
    closers.push(() => store.close())
    expect(store.schemaVersion()).toBe(3)
    const outbounds = store.db.prepare('SELECT id, thread_key FROM outbound').all() as unknown as Record<
      string,
      unknown
    >[]
    const ownership = Object.fromEntries(outbounds.map((row) => [String(row['id']), row['thread_key']]))
    expect(ownership).toEqual({
      'o-reply-1': 'group:g1',
      'o-reply-2': 'at-me:target-2:conv-2',
      'o-same': 'group:same',
      'o-ambiguous': null,
      'o-blank': null,
      'o-orphan': null,
      'o-task-1': 'group:task-1',
      'o-task-colon': 'group:task-2',
      'o-task-amb': null,
      'o-task-unknown': null,
      'o-task-no-assignment': null,
      'o-task-bare': null,
      'o-task-wrong-prefix': null,
      'o-task-blank-thread': null,
      'o-task-prefix-only': null,
      'o-plain': null,
    })

    // Every original column of every row is byte-for-byte what v2 stored.
    const outboundAfter = store.db.prepare(`SELECT ${V2_OUTBOUND_COLUMNS} FROM outbound ORDER BY rowid`).all()
    expect(outboundAfter).toEqual(before['outbound'])
    for (const [table, columns] of Object.entries(originalColumns)) {
      const after = store.db.prepare(`SELECT ${columns} FROM ${table} ORDER BY rowid`).all()
      expect(after, table).toEqual(before[table])
    }
    // Keep the exact persisted text/status/receipt shapes visible in this assertion too.
    expect(store.outbound.get('o-reply-1')).toMatchObject({
      threadKey: 'group:g1',
      text: '回复原文  保留',
      status: 'sent',
      receipt: 'rcpt-1',
      attempts: 2,
      sentAt: '2026-11-02T09:00:05.000Z',
    })
    expect(store.outbound.get('o-reply-2')).toMatchObject({
      threadKey: 'at-me:target-2:conv-2',
      status: 'unknown',
      sentAt: null,
      receipt: null,
      lastError: null,
    })
    expect(store.outbound.get('o-orphan')?.threadKey).toBeUndefined()
    expect(store.db.prepare('PRAGMA user_version').get()).toMatchObject({ user_version: 3 })
  })

  it('reopens a migrated v3 database without re-running backfill or rewriting rows', () => {
    const file = join(root, 'state.db')
    const raw = createV2Database(file)
    insertDecision(raw, { id: 'd-1', threadKey: 'group:reopen', outboundId: 'o-1' })
    insertOutbound(raw, {
      id: 'o-1',
      text: '重开前的文本',
      status: 'failed',
      attempts: 3,
      lastError: 'boom',
      sentAt: null,
      receipt: null,
    })
    raw.close()

    const first = Store.open(root)
    expect(first.outbound.get('o-1')?.threadKey).toBe('group:reopen')
    // The migration step itself is safe to invoke twice on an already-v3 shape.
    MIGRATIONS[2]?.(first.db)
    MIGRATIONS[2]?.(first.db)
    expect(first.outbound.get('o-1')?.threadKey).toBe('group:reopen')

    // Deliberately clear one proven ownership on the v3 file. Reopening v3 must
    // not run the backfill again, so the row stays NULL and nothing else changes.
    first.db.prepare("UPDATE outbound SET thread_key = NULL WHERE id = 'o-1'").run()
    const snapshot = first.db.prepare('SELECT * FROM outbound ORDER BY rowid').all()
    first.close()

    const second = Store.open(root)
    closers.push(() => second.close())
    expect(second.schemaVersion()).toBe(3)
    expect(second.outbound.get('o-1')?.threadKey).toBeUndefined()
    expect(second.db.prepare('SELECT * FROM outbound ORDER BY rowid').all()).toEqual(snapshot)
    // Both v3 indexes survive the reopen without being rebuilt into different shapes.
    const indexNames = second.db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' ORDER BY name")
      .all()
      .map((row) => String(row['name']))
    expect(indexNames).toEqual(expect.arrayContaining(['outbound_thread_sent', 'decisions_status_updated']))
    const statusIndex = second.db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'decisions_status_updated'")
      .get() as Record<string, unknown> | undefined
    expect(String(statusIndex?.['sql'])).toContain('decisions(status, updated_at, id)')
  })

  it('rolls the whole v2 → v3 migration back when backfill fails, and succeeds on retry', () => {
    const file = join(root, 'state.db')
    const raw = createV2Database(file)
    insertDecision(raw, { id: 'd-1', threadKey: 'group:atomic', outboundId: 'o-1' })
    insertOutbound(raw, { id: 'o-1', text: '不能半迁移' })
    raw.close()
    const triggerDb = new DatabaseSync(file)
    triggerDb.exec(`
      CREATE TRIGGER refuse_thread_key BEFORE UPDATE OF thread_key ON outbound
      WHEN NEW.thread_key IS NOT NULL
      BEGIN
        SELECT RAISE(ABORT, 'forced migration failure');
      END
    `)
    triggerDb.close()

    expect(() => Store.open(root)).toThrow()
    const check = new DatabaseSync(file)
    expect(Number((check.prepare('PRAGMA user_version').get() as Record<string, unknown>)['user_version'])).toBe(2)
    expect(threadKeyColumn(check)).toBeNull()
    expect((check.prepare('SELECT COUNT(*) AS n FROM outbound').get() as Record<string, unknown>)['n']).toBe(1)
    check.exec('DROP TRIGGER refuse_thread_key')
    check.close()

    const migrated = Store.open(root)
    closers.push(() => migrated.close())
    expect(migrated.schemaVersion()).toBe(3)
    expect(migrated.outbound.get('o-1')?.threadKey).toBe('group:atomic')
    expect(migrated.outbound.get('o-1')?.text).toBe('不能半迁移')
  })
})
