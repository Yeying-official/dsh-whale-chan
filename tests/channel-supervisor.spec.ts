import { EventEmitter } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import type { ChildProcess } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { InboundMessage } from '../src/core/model.ts'
import { SettingsSchema, type Settings } from '../src/shared/settings.ts'
import { ChannelSupervisor } from '../src/channel/supervisor.ts'
import type { SpawnFn } from '../src/channel/process.ts'
import type { ChannelLogger, DwsTarget } from '../src/channel/types.ts'

const fakeDws = fileURLToPath(new URL('./fixtures/fake-dws.mjs', import.meta.url))

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'ws2-supervisor-'))
}

function env(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { ...process.env, ...extra }
}

function settings(): Settings {
  return SettingsSchema.parse({ monitor: { intervalSeconds: 15 } })
}

function writeJson(directory: string, name: string, value: unknown): string {
  const file = join(directory, name)
  writeFileSync(file, JSON.stringify(value), 'utf8')
  return file
}

function readTrace(file: string): Array<{ phase: string; reason?: string }> {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as { phase: string; reason?: string })
}

async function waitFor(predicate: () => boolean, timeoutMs = 5_000, stepMs = 10): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('waitFor timed out')
    await new Promise<void>((resolve) => setTimeout(resolve, stepMs))
  }
}

function captureLogger(): { logger: ChannelLogger; lines: string[] } {
  const lines: string[] = []
  const push = (level: string) => (message: string) => lines.push(`${level}:${message}`)
  return { lines, logger: { debug: push('debug'), info: push('info'), warn: push('warn'), error: push('error') } }
}

const atMe: DwsTarget = { kind: 'at-me', id: 'at-me', mentionOnly: true, enabled: true }
const group: DwsTarget = { kind: 'group', id: 'cid-1', label: '测试群', mentionOnly: true, enabled: true }
const ownerUserId = 'u-owner'

/** The structured rejection `dws` prints on stdout when a subscription is refused. */
const serverError = (retryAfterSeconds?: number) => ({
  error: {
    category: 'api',
    cause: 'SYSTEM_ERROR: subscribeUser failed: registerToEventCenter failed',
    code: 1,
    message: 'event consume --as user: SYSTEM_ERROR: subscribeUser failed: registerToEventCenter failed',
    reason: 'personal_subscription_unknown',
    server_error_code: 'SYSTEM_ERROR',
    ...(retryAfterSeconds === undefined ? {} : { retry_after_seconds: retryAfterSeconds }),
  },
})

// The real T3 shape: snake_case, no conversationType, no atUsers.
const atEvent = {
  type: 'user_im_message_receive_at',
  event_id: 'evt-at-1',
  message_id: 'm-at',
  conversation_id: 'cid-1',
  sender: 'Alice',
  sender_open_dingtalk_id: 'od-alice',
  content: '@鲸鱼酱 hi',
  create_time: '2026-11-03 14:04:17',
  event_time: 1793685857502,
}
function groupLine(messageId: string, content: string) {
  return {
    type: 'user_im_message_receive_group',
    event_id: `evt-${messageId}`,
    message_id: messageId,
    conversation_id: 'cid-1',
    sender: 'Bob',
    sender_open_dingtalk_id: 'od-bob',
    content,
    event_time: 1793685857502,
  }
}

const groupEvent = groupLine('m-group', '@我 在吗')

function createSupervisor(
  targets: readonly DwsTarget[],
  sink: (message: InboundMessage) => void | Promise<void>,
  extraEnv: Record<string, string>,
  options: { backoff?: { baseMs?: number; maxMs?: number }; spawn?: SpawnFn } = {},
) {
  const directory = tempDir()
  const traceFile = join(directory, 'trace.jsonl')
  const { logger, lines } = captureLogger()
  const supervisor = new ChannelSupervisor({
    settings: settings(),
    logger,
    ownerUserId,
    command: process.execPath,
    baseArgs: [fakeDws],
    env: env({ ...extraEnv, FAKE_DWS_TRACE: traceFile }),
    graceMs: 2_000,
    termMs: 500,
    ...options,
  })
  supervisor.start(targets, sink)
  return { supervisor, lines, traceFile, directory }
}

describe('ChannelSupervisor lifecycle', () => {
  it('subscribes each enabled target and tags events with its target id', async () => {
    const received: InboundMessage[] = []
    const directory = tempDir()
    const eventsFile = writeJson(directory, 'events.json', [atEvent, groupEvent])
    const { supervisor } = createSupervisor(
      [atMe, group],
      (message) => {
        received.push(message)
      },
      {
        FAKE_DWS_EVENTS: eventsFile,
      },
    )
    expect(await supervisor.whenReady(3_000)).toBe(true)
    expect(supervisor.health().state).toBe('ready')
    expect(supervisor.health().targets.map((target) => target.state)).toEqual(['ready', 'ready'])
    expect(supervisor.health().targets[0]?.subscribeId).toMatch(/^sub-/)

    await waitFor(() => received.some((message) => message.targetId === 'at-me'))
    await waitFor(() => received.some((message) => message.targetId === 'cid-1'))
    const targetIds = new Set(received.map((message) => message.targetId))
    expect(targetIds).toEqual(new Set(['at-me', 'cid-1']))
    await supervisor.stop()
    expect(supervisor.health()).toEqual({ state: 'stopped', running: false, targets: [] })
  })

  it('delivers events to a slow sink in arrival order', async () => {
    const directory = tempDir()
    const eventsFile = writeJson(directory, 'events.json', [
      groupLine('m-1', 'one'),
      groupLine('m-2', 'two'),
      groupLine('m-3', 'three'),
      groupLine('m-4', 'four'),
    ])
    const received: string[] = []
    const { supervisor } = createSupervisor(
      [atMe],
      async (message) => {
        // The first delivery is slow; later events must still queue behind it.
        if (message.id === 'm-1') await new Promise<void>((resolve) => setTimeout(resolve, 40))
        received.push(message.id)
      },
      { FAKE_DWS_EVENTS: eventsFile },
    )
    expect(await supervisor.whenReady(3_000)).toBe(true)
    await waitFor(() => received.length === 4)
    expect(received).toEqual(['m-1', 'm-2', 'm-3', 'm-4'])
    await supervisor.stop()
  })

  it('isolates a throwing sink and keeps delivering', async () => {
    const directory = tempDir()
    const eventsFile = writeJson(directory, 'events.json', [groupLine('m-1', 'one'), groupLine('m-2', 'two')])
    const received: string[] = []
    const { supervisor, lines } = createSupervisor(
      [atMe],
      (message) => {
        if (message.id === 'm-1') throw new Error('sink failed')
        received.push(message.id)
      },
      { FAKE_DWS_EVENTS: eventsFile },
    )
    expect(await supervisor.whenReady(3_000)).toBe(true)
    await waitFor(() => received.includes('m-2'))
    expect(lines.some((line) => line.startsWith('warn:') && line.includes('sink failed'))).toBe(true)
    await supervisor.stop()
  })

  it('counts malformed lines and forwards duplicates (the domain deduplicates by id)', async () => {
    const directory = tempDir()
    const eventsFile = writeJson(directory, 'events.json', [atEvent, 'this is not json', atEvent])
    const received: InboundMessage[] = []
    const { supervisor } = createSupervisor(
      [atMe],
      (message) => {
        received.push(message)
      },
      {
        FAKE_DWS_EVENTS: eventsFile,
      },
    )
    expect(await supervisor.whenReady(3_000)).toBe(true)
    await waitFor(() => received.length === 2)
    expect(received.map((message) => message.id)).toEqual(['m-at', 'm-at'])
    await waitFor(() => (supervisor.health().targets[0]?.malformed ?? 0) === 1)
    await supervisor.stop()
  })

  it('stops one target without disturbing the other', async () => {
    const { supervisor } = createSupervisor([atMe, group], () => undefined, {})
    expect(await supervisor.whenReady(3_000)).toBe(true)
    await supervisor.stopTarget('cid-1')
    const health = supervisor.health()
    expect(health.targets.find((target) => target.targetId === 'cid-1')?.state).toBe('stopped')
    expect(health.targets.find((target) => target.targetId === 'at-me')?.state).toBe('ready')
    expect(health.state).toBe('degraded')
    await supervisor.stop()
  })
})

/** A child that reports ready and never exits; the `event stop` call closes cleanly. */
function readyStubSpawn(spawns: string[][]): SpawnFn {
  return (_command, args) => {
    spawns.push([...args])
    const stdout = Object.assign(new EventEmitter(), { setEncoding: () => undefined })
    const stderr = Object.assign(new EventEmitter(), { setEncoding: () => undefined })
    const stdin = Object.assign(new EventEmitter(), { end: () => undefined, write: () => undefined })
    const child = Object.assign(new EventEmitter(), {
      pid: 777,
      stdout,
      stderr,
      stdin,
      kill: () => true,
    }) as unknown as ChildProcess
    if (args.includes('stop')) {
      setImmediate(() => (child as unknown as EventEmitter).emit('close', 0, null))
    } else {
      setImmediate(() =>
        stderr.emit(
          'data',
          `[event] ready event_key=user_im_message_receive_at bus_pid=777 subscribe_id=sub-cleanup${String.fromCharCode(10)}`,
        ),
      )
    }
    return child
  }
}

/**
 * A child that rejects every consume attempt before it can report ready.
 *
 * Real `dws` prints no ready line when the server refuses the subscription, so
 * every restart starts from a fresh process with no successful ready.
 */
function rejectingSpawn(spawns: string[][]): SpawnFn {
  return (_command, args) => {
    spawns.push([...args])
    const stdout = Object.assign(new EventEmitter(), { setEncoding: () => undefined })
    const stderr = Object.assign(new EventEmitter(), { setEncoding: () => undefined })
    const stdin = Object.assign(new EventEmitter(), { end: () => undefined, write: () => undefined })
    const child = Object.assign(new EventEmitter(), {
      pid: 778,
      stdout,
      stderr,
      stdin,
      kill: () => true,
    }) as unknown as ChildProcess
    if (args.includes('stop')) {
      setImmediate(() => (child as unknown as EventEmitter).emit('close', 0, null))
    } else {
      setImmediate(() => {
        stdout.emit('data', `${JSON.stringify(serverError())}${String.fromCharCode(10)}`)
        setImmediate(() => (child as unknown as EventEmitter).emit('close', 1, null))
      })
    }
    return child
  }
}

describe('ChannelSupervisor recovery', () => {
  it('surfaces a server rejection and postpones the restart by its retry hint', async () => {
    const directory = tempDir()
    const eventsFile = writeJson(directory, 'events.json', [serverError(2)])
    const received: InboundMessage[] = []
    const { supervisor, lines } = createSupervisor(
      [atMe],
      (message) => {
        received.push(message)
      },
      { FAKE_DWS_EVENTS: eventsFile, FAKE_DWS_EXIT: '1' },
    )
    await waitFor(() => lines.some((line) => line.startsWith('info:') && /restarting .* in \d+ms/.test(line)), 3_000)
    expect(received).toEqual([])
    const target = supervisor.health().targets[0]
    expect(target?.lastError).toContain('subscribeUser failed')
    // A server verdict is not a malformed event.
    expect(target?.malformed).toBe(0)
    expect(lines.some((line) => line.startsWith('warn:') && line.includes('subscribeUser failed'))).toBe(true)
    const restart = lines.find((line) => line.startsWith('info:') && /restarting .* in \d+ms/.test(line)) ?? ''
    expect(Number(/in (\d+)ms/.exec(restart)?.[1])).toBeGreaterThanOrEqual(2_000)
    await supervisor.stop()
  })

  it('stops restarting after three server rejections without a retry hint', async () => {
    const directory = tempDir()
    const eventsFile = writeJson(directory, 'events.json', [serverError(), serverError(), serverError()])
    const { supervisor, traceFile, lines } = createSupervisor(
      [atMe],
      () => undefined,
      { FAKE_DWS_EVENTS: eventsFile, FAKE_DWS_EXIT: '1' },
      { backoff: { baseMs: 20, maxMs: 60 } },
    )
    await waitFor(() => readTrace(traceFile).filter((entry) => entry.phase === 'exit').length >= 1, 6_000)
    // The third rejection is terminal: no later start may appear.
    await new Promise<void>((resolve) => setTimeout(resolve, 300))
    expect(readTrace(traceFile).filter((entry) => entry.phase === 'start')).toHaveLength(1)
    const target = supervisor.health().targets[0]
    expect(target?.state).toBe('failed')
    expect(target?.lastError).toContain('subscribeUser failed')
    expect(target?.restarts).toBe(0)
    expect(lines.some((line) => line.startsWith('error:') && line.includes('not restarting'))).toBe(true)
    await supervisor.stop()
  })

  it('counts rejections across restarts and stops after the third attempt', async () => {
    const spawns: string[][] = []
    const { supervisor, lines } = createSupervisor(
      [atMe],
      () => undefined,
      {},
      {
        spawn: rejectingSpawn(spawns),
        backoff: { baseMs: 20, maxMs: 60 },
      },
    )
    const consumes = (): string[][] => spawns.filter((args) => !args.includes('stop'))
    await waitFor(() => consumes().length >= 3, 5_000)
    // Give a fourth restart the chance to appear before asserting the stop.
    await new Promise<void>((resolve) => setTimeout(resolve, 200))
    expect(consumes()).toHaveLength(3)
    const target = supervisor.health().targets[0]
    expect(target?.state).toBe('failed')
    expect(target?.lastError).toContain('subscribeUser failed')
    // Two restarts were scheduled; the terminal third rejection adds none.
    expect(target?.restarts).toBe(2)
    expect(supervisor.health().state).toBe('degraded')
    expect(lines.some((line) => line.startsWith('error:') && line.includes('not restarting'))).toBe(true)
    await supervisor.stop()
  })

  it('restarts a crashing subscription with bounded exponential backoff and never overlaps', async () => {
    const { supervisor, traceFile, lines } = createSupervisor(
      [atMe],
      () => undefined,
      { FAKE_DWS_EXIT: '2' },
      {
        backoff: { baseMs: 20, maxMs: 60 },
      },
    )
    await waitFor(() => readTrace(traceFile).filter((entry) => entry.phase === 'start').length >= 4, 6_000)
    expect(supervisor.health().targets[0]?.restarts).toBeGreaterThanOrEqual(3)
    expect(lines.some((line) => line.startsWith('warn:') && line.includes('exit code=2'))).toBe(true)
    await supervisor.stop()

    let open = false
    let starts = 0
    for (const entry of readTrace(traceFile)) {
      if (entry.phase === 'start') {
        expect(open, 'a new process started while the previous one was still open').toBe(false)
        open = true
        starts += 1
      } else if (entry.phase === 'exit') {
        expect(open, 'an exit was recorded without a matching start').toBe(true)
        open = false
      }
    }
    expect(starts).toBeGreaterThanOrEqual(4)
  })

  it('marks an invalid target failed without scheduling a restart', async () => {
    const invalid: DwsTarget = { kind: 'dm', id: 'open:', mentionOnly: true, enabled: true }
    const { supervisor } = createSupervisor([invalid], () => undefined, {})
    await waitFor(() => supervisor.health().targets[0]?.state === 'failed')
    const health = supervisor.health().targets[0]
    expect(health?.restarts).toBe(0)
    expect(health?.lastError).toContain('invalid-target')
    expect(supervisor.health().state).toBe('degraded')
    expect(await supervisor.whenReady(100)).toBe(false)
    await supervisor.stop()
  })

  it('converges every child on stop without SIGKILL', async () => {
    const { supervisor, traceFile } = createSupervisor([atMe, group], () => undefined, {})
    expect(await supervisor.whenReady(3_000)).toBe(true)
    await supervisor.stop()
    expect(supervisor.running).toBe(false)
    expect(supervisor.health().targets).toEqual([])
    const trace = readTrace(traceFile)
    const exits = trace.filter((entry) => entry.phase === 'exit')
    expect(exits.length).toBeGreaterThanOrEqual(2)
    expect(exits.every((entry) => entry.reason === 'stdin-end')).toBe(true)
    expect(trace.some((entry) => entry.phase === 'signal')).toBe(false)
  })

  it('requests best-effort subscription cleanup when a process is orphaned', async () => {
    const spawns: string[][] = []
    const { logger } = captureLogger()
    const supervisor = new ChannelSupervisor({
      settings: settings(),
      logger,
      ownerUserId,
      command: 'unused',
      spawn: readyStubSpawn(spawns),
      graceMs: 20,
      termMs: 20,
    })
    supervisor.start([atMe], () => undefined)
    await waitFor(() => supervisor.health().targets[0]?.state === 'ready')
    await supervisor.stopTarget('at-me')
    expect(supervisor.health().targets[0]?.state).toBe('orphaned')
    await waitFor(() => spawns.some((args) => args.includes('stop')))
    const cleanup = spawns.find((args) => args.includes('stop'))
    expect(cleanup).toEqual(['event', 'stop', 'sub-cleanup', '--yes'])
    await supervisor.stop()
  })
})

/** Full trace rows (the older helper narrows to phase/reason only). */
function readTraceRows(file: string): Array<Record<string, unknown>> {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Record<string, unknown>)
}

const allTarget: DwsTarget = { kind: 'all', id: '@all', label: '全部会话', mentionOnly: true, enabled: true }

/** Two all-conversations events sharing the fake stream: each process reads both lines. */
function allLine(kind: 'group' | 'dm', messageId: string, content: string) {
  if (kind === 'group') {
    return {
      type: 'user_im_message_receive_group_all',
      event_id: `evt-${messageId}`,
      message_id: messageId,
      conversation_id: 'cid-all-1',
      sender: 'Bob',
      sender_open_dingtalk_id: 'od-bob',
      content,
      event_time: 1793685857502,
    }
  }
  return {
    type: 'user_im_message_receive_o2o_all',
    event_id: `evt-${messageId}`,
    message_id: messageId,
    sender: 'Alice',
    sender_open_dingtalk_id: 'od-alice',
    content,
    event_time: 1793685857502,
  }
}

describe('WS22 ChannelSupervisor: all-conversations logical target', () => {
  it('spawns two single-key processes and reports one aggregated ready entry', async () => {
    const { supervisor, traceFile } = createSupervisor([allTarget], () => undefined, {})
    expect(await supervisor.whenReady(3_000)).toBe(true)
    const health = supervisor.health()
    expect(health.state).toBe('ready')
    expect(health.targets).toHaveLength(1)
    const entry = health.targets[0]
    expect(entry).toMatchObject({ targetId: '@all', kind: 'all', label: '全部会话', state: 'ready' })
    expect(entry?.restarts).toBe(0)
    expect(entry?.pending).toBe(0)
    expect(entry?.malformed).toBe(0)
    expect(entry?.subscribeId).toBeUndefined()
    expect(typeof entry?.readyAt).toBe('string')

    const starts = readTraceRows(traceFile).filter((row) => row['phase'] === 'start')
    const consumes = starts.map((row) => row['argv'] as string[]).filter((argv) => argv[0] === 'event')
    expect(consumes).toHaveLength(2)
    expect(consumes.map((argv) => argv[2]).sort()).toEqual([
      'user_im_message_receive_group_all',
      'user_im_message_receive_o2o_all',
    ])
    for (const argv of consumes) {
      expect(argv).toEqual(expect.arrayContaining(['event', 'consume', '--flatten', '-f', 'ndjson', '--ttl', '24h']))
      for (const flag of ['--group', '--user', '--open-dingtalk-id']) expect(argv).not.toContain(flag)
      expect(argv).not.toContain('@all')
    }
    const ready = readTraceRows(traceFile).filter((row) => row['phase'] === 'ready')
    expect(ready).toHaveLength(2)
    expect(new Set(ready.map((row) => row['pid'])).size).toBe(2)
    await supervisor.stop()
    expect(supervisor.health()).toEqual({ state: 'stopped', running: false, targets: [] })
  })

  it('delivers concrete group and dm messages from the matching stream only', async () => {
    const directory = tempDir()
    const eventsFile = writeJson(directory, 'events.json', [
      allLine('group', 'm-all-g', '群里随便聊聊'),
      allLine('dm', 'm-all-d', '单聊问一下'),
    ])
    const received: InboundMessage[] = []
    const { supervisor } = createSupervisor(
      [allTarget],
      (message) => {
        received.push(message)
      },
      { FAKE_DWS_EVENTS: eventsFile },
    )
    expect(await supervisor.whenReady(3_000)).toBe(true)
    await waitFor(() => received.length === 2)
    const byId = new Map(received.map((message) => [message.id, message]))
    expect(byId.get('m-all-g')).toMatchObject({
      targetId: '@all',
      kind: 'group',
      conversationType: 'group',
      threadKey: 'group:cid-all-1',
      addressed: false,
    })
    expect(byId.get('m-all-d')).toMatchObject({
      targetId: '@all',
      kind: 'dm',
      conversationType: 'direct',
      threadKey: 'dm:od-alice',
      addressed: true,
    })
    // Each process also reads the other stream's line; those cross-stream lines
    // are rejected as malformed and never delivered.
    await waitFor(() => (supervisor.health().targets[0]?.malformed ?? 0) === 2)
    await supervisor.stop()
  })

  it('stops both children via the logical id and via a physical key without touching the other stream', async () => {
    const first = createSupervisor([allTarget], () => undefined, {})
    expect(await first.supervisor.whenReady(3_000)).toBe(true)
    const readyBefore = readTraceRows(first.traceFile)
      .filter((row) => row['phase'] === 'ready')
      .map((row) => row['pid'] as number)
    await first.supervisor.stopTarget('@all')
    const afterLogical = first.supervisor.health()
    expect(afterLogical.targets).toHaveLength(1)
    expect(afterLogical.targets[0]?.state).toBe('stopped')
    expect(afterLogical.targets[0]?.subscribeId).toBeUndefined()
    const exitPids = new Set(
      readTraceRows(first.traceFile)
        .filter((row) => row['phase'] === 'exit' && row['reason'] === 'stdin-end')
        .map((row) => row['pid'] as number),
    )
    for (const pid of readyBefore) expect(exitPids.has(pid)).toBe(true)
    await first.supervisor.stop()
    expect(first.supervisor.health().targets).toEqual([])

    const second = createSupervisor([allTarget], () => undefined, {})
    expect(await second.supervisor.whenReady(3_000)).toBe(true)
    await second.supervisor.stopTarget('all:@all#dm')
    // Only the dm stream stopped; the group stream stays ready internally, and
    // the mixed ready+stopped aggregate is reported as stopped by the rule.
    await waitFor(() => second.supervisor.health().targets[0]?.state === 'stopped')
    const stillRunning = readTraceRows(second.traceFile).filter(
      (row) => row['phase'] === 'ready' && row['eventKey'] === 'user_im_message_receive_group_all',
    )
    expect(stillRunning).toHaveLength(1)
    // The dm child exits; the group child (a different pid) does not.
    await waitFor(() => readTraceRows(second.traceFile).filter((row) => row['phase'] === 'exit').length === 1)
    const exits = readTraceRows(second.traceFile).filter((row) => row['phase'] === 'exit')
    expect(exits[0]?.pid).not.toBe(stillRunning[0]?.['pid'])
    await second.supervisor.stop()
  })

  it('keeps one failing stream independent: the other stays ready and the aggregate carries a tagged error', async () => {
    const { supervisor, traceFile, lines } = createSupervisor(
      [allTarget],
      () => undefined,
      {
        FAKE_DWS_FAIL_EVENT_KEY: 'user_im_message_receive_o2o_all',
      },
      { backoff: { baseMs: 60_000, maxMs: 60_000 } },
    )
    await waitFor(() => {
      const health = supervisor.health().targets[0]
      return health?.state === 'failed' && (health.restarts ?? 0) >= 1
    })
    const health = supervisor.health()
    expect(health.state).toBe('degraded')
    expect(health.targets).toHaveLength(1)
    const entry = health.targets[0]
    expect(entry?.state).toBe('failed')
    expect(entry?.restarts).toBe(1)
    expect(entry?.subscribeId).toBeUndefined()
    expect(entry?.readyAt).toBeUndefined()
    expect(entry?.lastError).toMatch(/^o2o_all: /)
    expect(entry?.lastError).not.toContain('group_all:')
    expect(await supervisor.whenReady(100)).toBe(false)

    const rows = readTraceRows(traceFile)
    // The group stream became ready once and was never restarted; only the dm
    // stream failed and was scheduled for one retry.
    expect(
      rows.filter((row) => row['phase'] === 'ready' && row['eventKey'] === 'user_im_message_receive_group_all'),
    ).toHaveLength(1)
    expect(rows.filter((row) => row['phase'] === 'exit' && row['reason'] === 'forced-key')).toHaveLength(1)
    expect(lines.some((line) => line.startsWith('warn:') && line.includes('all-dm subscription failed'))).toBe(true)
    await supervisor.stop()
    expect(supervisor.health().targets).toEqual([])
  })

  it('aggregates orphaned children and requests cleanup for each subscribe id', async () => {
    const spawns: string[][] = []
    const { logger } = captureLogger()
    let nextPid = 500
    const stubbornSpawn: SpawnFn = (_command, args) => {
      spawns.push([...args])
      const stdout = Object.assign(new EventEmitter(), { setEncoding: () => undefined })
      const stderr = Object.assign(new EventEmitter(), { setEncoding: () => undefined })
      const stdin = Object.assign(new EventEmitter(), { end: () => undefined, write: () => undefined })
      const child = Object.assign(new EventEmitter(), {
        pid: (nextPid += 1),
        stdout,
        stderr,
        stdin,
        kill: () => true,
      }) as unknown as ChildProcess
      if (args.includes('stop')) {
        setImmediate(() => (child as unknown as EventEmitter).emit('close', 0, null))
        return child
      }
      const key = args[2] ?? ''
      const tag = key === 'user_im_message_receive_group_all' ? 'group' : 'o2o'
      setImmediate(() =>
        stderr.emit(
          'data',
          `[event] ready event_key=${key} bus_pid=1 subscribe_id=sub-${tag}${String.fromCharCode(10)}`,
        ),
      )
      return child
    }
    const supervisor = new ChannelSupervisor({
      settings: settings(),
      logger,
      ownerUserId,
      command: 'unused',
      spawn: stubbornSpawn,
      graceMs: 20,
      termMs: 20,
    })
    supervisor.start([allTarget], () => undefined)
    await waitFor(() => supervisor.health().targets[0]?.state === 'ready')
    await supervisor.stopTarget('@all')
    const entry = supervisor.health().targets[0]
    expect(entry?.state).toBe('orphaned')
    expect(entry?.lastError).toMatch(/^group_all: .*SIGTERM \| o2o_all: .*SIGTERM$/)
    await waitFor(() => spawns.filter((args) => args.includes('stop')).length === 2)
    const cleanups = spawns.filter((args) => args.includes('stop')).map((args) => args.slice(0, 4))
    expect(cleanups).toEqual([
      ['event', 'stop', 'sub-group', '--yes'],
      ['event', 'stop', 'sub-o2o', '--yes'],
    ])
    await supervisor.stop()
  })
})
