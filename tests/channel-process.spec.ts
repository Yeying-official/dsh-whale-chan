import { EventEmitter } from 'node:events'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import type { ChildProcess, SpawnOptions } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import {
  createLineSplitter,
  createRunner,
  DwsProcess,
  parseReadyLine,
  runOnce,
  type DwsExitInfo,
  type ReadyInfo,
  type SpawnFn,
} from '../src/channel/process.ts'
import type { CommandRunner } from '../src/channel/types.ts'

const fakeDws = fileURLToPath(new URL('./fixtures/fake-dws.mjs', import.meta.url))

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'ws2-process-'))
}

function env(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return { ...process.env, ...extra }
}

function writeJson(directory: string, name: string, value: unknown): string {
  const file = join(directory, name)
  writeFileSync(file, JSON.stringify(value), 'utf8')
  return file
}

interface TraceEntry {
  phase: string
  signal?: string
  reason?: string
}

function readTrace(file: string): TraceEntry[] {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as TraceEntry)
}

async function waitFor(predicate: () => boolean, timeoutMs = 4000, stepMs = 10): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('waitFor timed out')
    await new Promise<void>((resolve) => setTimeout(resolve, stepMs))
  }
}

interface StubChild {
  readonly child: ChildProcess
  readonly kills: readonly string[]
  readonly stdinEnds: readonly unknown[][]
  readonly stdinEnded: () => boolean
  readonly stdinDestroyed: () => boolean
  emitStdout(chunk: string): void
  emitStderr(chunk: string): void
  emitStdinError(error: Error): void
  emitClose(code?: number | null, signal?: string | null): void
}

/** A child that never exits on its own; it records stop and input attempts deterministically. */
function stubChild(options: { endError?: Error; endResult?: unknown } = {}): StubChild {
  const kills: string[] = []
  const stdinEnds: unknown[][] = []
  let stdinEnded = false
  let stdinDestroyed = false
  const stdout = Object.assign(new EventEmitter(), { setEncoding: () => undefined })
  const stderr = Object.assign(new EventEmitter(), { setEncoding: () => undefined })
  const stdin = Object.assign(new EventEmitter(), {
    destroyed: false,
    end: (...args: unknown[]) => {
      stdinEnded = true
      stdinEnds.push(args)
      if (options.endError) throw options.endError
      return options.endResult
    },
    destroy: () => {
      stdinDestroyed = true
      stdin.destroyed = true
      return stdin
    },
  })
  const child = Object.assign(new EventEmitter(), {
    pid: 4242,
    stdout,
    stderr,
    stdin,
    kill: (signal: string) => {
      kills.push(signal)
      return true
    },
  })
  return {
    child: child as unknown as ChildProcess,
    kills,
    stdinEnds,
    stdinEnded: () => stdinEnded,
    stdinDestroyed: () => stdinDestroyed,
    emitStdout: (chunk: string) => stdout.emit('data', chunk),
    emitStderr: (chunk: string) => stderr.emit('data', chunk),
    emitStdinError: (error: Error) => stdin.emit('error', error),
    emitClose: (code = 0, signal = null) => child.emit('close', code, signal),
  }
}

function noopSpawn(child: ChildProcess): SpawnFn {
  return (_command: string, _args: readonly string[], _options: SpawnOptions) => child
}

interface SpawnCall {
  readonly command: string
  readonly args: readonly string[]
  readonly options: SpawnOptions
}

/** Record spawn arguments while still returning the deterministic stub child. */
function captureSpawn(child: ChildProcess): { spawn: SpawnFn; calls: SpawnCall[] } {
  const calls: SpawnCall[] = []
  return {
    calls,
    spawn: (command, args, options) => {
      calls.push({ command, args, options })
      return child
    },
  }
}

describe('ready line parsing', () => {
  it('reads event key, bus pid and subscribe id', () => {
    expect(parseReadyLine('[event] ready event_key=user_im_message_receive_at bus_pid=42 subscribe_id=sub-1')).toEqual({
      eventKey: 'user_im_message_receive_at',
      subscribeId: 'sub-1',
      busPid: '42',
    })
  })

  it('rejects a ready line without a subscribe id or any other line', () => {
    expect(parseReadyLine('[event] ready event_key=k bus_pid=42')).toBeUndefined()
    expect(parseReadyLine('some unrelated stderr')).toBeUndefined()
  })
})

describe('line splitting', () => {
  it('keeps partial chunks, strips CRLF and flushes the last line', () => {
    const lines: string[] = []
    const splitter = createLineSplitter((line) => lines.push(line))
    splitter.push('one\ntw')
    splitter.push('o\r\n\r\nthree')
    splitter.flush()
    expect(lines).toEqual(['one', 'two', 'three'])
  })
})

describe('DwsProcess with the fake executable', () => {
  it('reports ready, forwards NDJSON lines and stops through stdin', async () => {
    const directory = tempDir()
    const traceFile = join(directory, 'trace.jsonl')
    const eventsFile = writeJson(directory, 'events.json', [
      { type: 'user_im_message_receive_at', event_id: 'e-1', message_id: 'm-1', content: 'one' },
      { type: 'user_im_message_receive_at', event_id: 'e-2', message_id: 'm-2', content: 'two' },
    ])
    const lines: string[] = []
    const ready: ReadyInfo[] = []
    const exits: DwsExitInfo[] = []
    const subscription = new DwsProcess({
      command: process.execPath,
      baseArgs: [fakeDws],
      args: ['event', 'consume', 'user_im_message_receive_at', '--flatten', '-f', 'ndjson', '--ttl', '1h'],
      env: env({ FAKE_DWS_EVENTS: eventsFile, FAKE_DWS_TRACE: traceFile }),
      graceMs: 2_000,
      onLine: (line) => lines.push(line),
      onStderrLine: () => undefined,
      onExit: (exit) => exits.push(exit),
      onReady: (info) => ready.push(info),
    })
    subscription.start()
    await waitFor(() => ready.length === 1)
    await waitFor(() => lines.length === 2)

    expect(ready[0]?.eventKey).toBe('user_im_message_receive_at')
    expect(ready[0]?.subscribeId).toMatch(/^sub-/)
    expect(lines.map((line) => JSON.parse(line).message_id)).toEqual(['m-1', 'm-2'])

    await expect(subscription.stop()).resolves.toBe('stopped')
    expect(exits).toHaveLength(1)
    expect(exits[0]?.expected).toBe(true)
    const trace = readTrace(traceFile)
    expect(trace.some((entry) => entry.phase === 'exit' && entry.reason === 'stdin-end')).toBe(true)
    // stdin end was enough; no signal was needed and certainly no SIGKILL.
    expect(trace.some((entry) => entry.phase === 'signal')).toBe(false)
  })

  it('reports an unexpected exit with expected=false', async () => {
    const directory = tempDir()
    const traceFile = join(directory, 'trace.jsonl')
    const exits: DwsExitInfo[] = []
    const subscription = new DwsProcess({
      command: process.execPath,
      baseArgs: [fakeDws],
      args: ['event', 'consume', 'user_im_message_receive_at', '--flatten', '-f', 'ndjson', '--ttl', '1h'],
      env: env({ FAKE_DWS_EXIT: '7', FAKE_DWS_TRACE: traceFile }),
      onLine: () => undefined,
      onStderrLine: () => undefined,
      onExit: (exit) => exits.push(exit),
    })
    subscription.start()
    await waitFor(() => exits.length === 1)
    expect(exits[0]).toMatchObject({ code: 7, expected: false })
  })

  it('runs the same command with --dry-run and collects a failing exit code', async () => {
    const subscription = new DwsProcess({
      command: process.execPath,
      baseArgs: [fakeDws],
      args: ['event', 'consume', 'user_im_message_receive_at', '--flatten', '-f', 'ndjson', '--ttl', '1h'],
      env: env({ FAKE_DWS_DRY_RUN_EXIT: '3' }),
      onLine: () => undefined,
      onStderrLine: () => undefined,
      onExit: () => undefined,
    })
    const result = await subscription.dryRun(2_000)
    expect(result.code).toBe(3)
    expect(result.timedOut).toBe(false)
  })
})

describe('DwsProcess stop semantics', () => {
  it('ends stdin, then sends SIGTERM, and never SIGKILL when the child ignores both', async () => {
    const stub = stubChild()
    const exits: DwsExitInfo[] = []
    const subscription = new DwsProcess({
      command: 'unused',
      args: [],
      spawn: noopSpawn(stub.child),
      graceMs: 30,
      termMs: 30,
      onLine: () => undefined,
      onStderrLine: () => undefined,
      onExit: (exit) => exits.push(exit),
    })
    subscription.start()
    const outcome = await subscription.stop()
    expect(outcome).toBe('orphaned')
    expect(stub.stdinEnded()).toBe(true)
    expect(stub.kills).toEqual(['SIGTERM'])
    expect(stub.kills).not.toContain('SIGKILL')
    expect(subscription.orphaned).toBe(true)
    // The child is still considered live; no exit was fabricated.
    expect(exits).toHaveLength(0)
  })

  it('settles as stopped when the child exits during the grace window', async () => {
    const stub = stubChild()
    const exits: DwsExitInfo[] = []
    const subscription = new DwsProcess({
      command: 'unused',
      args: [],
      spawn: noopSpawn(stub.child),
      graceMs: 1_000,
      termMs: 1_000,
      onLine: () => undefined,
      onStderrLine: () => undefined,
      onExit: (exit) => exits.push(exit),
    })
    subscription.start()
    const stopping = subscription.stop()
    stub.emitClose(0, null)
    await expect(stopping).resolves.toBe('stopped')
    expect(stub.kills).toEqual([])
    expect(exits[0]?.expected).toBe(true)
  })

  it('is idempotent and resolves stopped before start', async () => {
    const subscription = new DwsProcess({
      command: 'unused',
      args: [],
      spawn: noopSpawn(stubChild().child),
      graceMs: 10,
      termMs: 10,
      onLine: () => undefined,
      onStderrLine: () => undefined,
      onExit: () => undefined,
    })
    await expect(subscription.stop()).resolves.toBe('stopped')

    const stub = stubChild()
    const started = new DwsProcess({
      command: 'unused',
      args: [],
      spawn: noopSpawn(stub.child),
      graceMs: 10,
      termMs: 10,
      onLine: () => undefined,
      onStderrLine: () => undefined,
      onExit: () => undefined,
    })
    started.start()
    const first = started.stop()
    const second = started.stop()
    expect(first).toBe(second)
    stub.emitClose(0, null)
    await expect(first).resolves.toBe('stopped')
  })
})

describe('runOnce', () => {
  it('times out a hanging command, sends SIGTERM and reports timedOut without SIGKILL', async () => {
    const stub = stubChild()
    const result = await runOnce({
      command: 'unused',
      args: [],
      spawn: noopSpawn(stub.child),
      timeoutMs: 40,
      graceMs: 40,
    })
    expect(result.timedOut).toBe(true)
    expect(result.code).toBeNull()
    expect(result.signal).toBe('SIGTERM')
    expect(stub.kills).toEqual(['SIGTERM'])
    expect(stub.kills).not.toContain('SIGKILL')
  })

  it('reports a spawn failure as a typed error instead of throwing', async () => {
    const result = await runOnce({
      command: join(tempDir(), 'definitely-not-a-binary'),
      args: ['--version'],
      timeoutMs: 2_000,
    })
    expect(result.code).toBeNull()
    expect(result.error).toBeTruthy()
  })
})

describe('runOnce stdin seam', () => {
  it('keeps stdin ignored when no input is given and captures output as before', async () => {
    const stub = stubChild()
    const captured = captureSpawn(stub.child)
    const pending = runOnce({
      command: process.execPath,
      args: ['--version'],
      spawn: captured.spawn,
      timeoutMs: 1_000,
      graceMs: 1_000,
    })
    expect(captured.calls).toHaveLength(1)
    expect(captured.calls[0]?.options.stdio).toEqual(['ignore', 'pipe', 'pipe'])
    expect(stub.stdinEnds).toEqual([])
    expect(stub.stdinDestroyed()).toBe(false)
    stub.emitStdout('dws 1.0.0\n')
    stub.emitClose(0, null)
    await expect(pending).resolves.toEqual({
      code: 0,
      signal: null,
      stdout: 'dws 1.0.0\n',
      stderr: '',
      timedOut: false,
    })
    expect(stub.stdinEnds).toEqual([])
    expect(stub.stdinDestroyed()).toBe(false)
  })

  it('distinguishes an empty stdin string from omitted stdin', async () => {
    const stub = stubChild()
    const captured = captureSpawn(stub.child)
    const pending = runOnce({
      command: process.execPath,
      args: [],
      spawn: captured.spawn,
      stdin: '',
      timeoutMs: 1_000,
      graceMs: 1_000,
    })
    expect(captured.calls[0]?.options.stdio).toEqual(['pipe', 'pipe', 'pipe'])
    expect(stub.stdinEnds).toEqual([['', 'utf8']])
    stub.emitClose(0, null)
    await expect(pending).resolves.toMatchObject({ code: 0, timedOut: false })
  })

  it('keeps an EPIPE stdin error out of result.error and classifies by exit status', async () => {
    const stub = stubChild()
    const pending = runOnce({
      command: 'unused',
      args: [],
      spawn: noopSpawn(stub.child),
      stdin: '正文',
      timeoutMs: 1_000,
      graceMs: 1_000,
    })
    expect(stub.stdinEnds).toEqual([['正文', 'utf8']])
    stub.emitStdinError(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }))
    stub.emitStdout('partial stdout')
    stub.emitStderr('partial stderr')
    stub.emitClose(1, null)
    const result = await pending
    expect(result).toEqual({
      code: 1,
      signal: null,
      stdout: 'partial stdout',
      stderr: 'partial stderr',
      timedOut: false,
    })
    expect('error' in result).toBe(false)

    // Late input errors and a second close after settlement must stay harmless.
    stub.emitStdinError(Object.assign(new Error('write after end'), { code: 'ERR_STREAM_DESTROYED' }))
    stub.emitClose(9, 'SIGKILL')
    await Promise.resolve()
    expect(result.code).toBe(1)
    expect(result.timedOut).toBe(false)
  })

  it('swallows a synchronous stdin write failure and settles from close', async () => {
    const stub = stubChild({
      endError: Object.assign(new Error('write after end'), { code: 'ERR_STREAM_DESTROYED' }),
    })
    const pending = runOnce({
      command: 'unused',
      args: [],
      spawn: noopSpawn(stub.child),
      stdin: '正文',
      timeoutMs: 1_000,
      graceMs: 1_000,
    })
    stub.emitClose(0, null)
    const result = await pending
    expect(result).toMatchObject({ code: 0, signal: null, timedOut: false })
    expect(result.error).toBeUndefined()
  })

  it('swallows a rejected thenable returned by stdin.end and settles from close', async () => {
    const rejections: unknown[] = []
    const onUnhandled = (reason: unknown): void => {
      rejections.push(reason)
    }
    process.on('unhandledRejection', onUnhandled)
    try {
      const stub = stubChild({ endResult: Promise.reject(new Error('custom stream end failed')) })
      const pending = runOnce({
        command: 'unused',
        args: [],
        spawn: noopSpawn(stub.child),
        stdin: '正文',
        timeoutMs: 1_000,
        graceMs: 1_000,
      })
      await new Promise<void>((resolve) => setImmediate(resolve))
      expect(rejections).toEqual([])
      stub.emitStdout('partial')
      stub.emitClose(3, null)
      const result = await pending
      expect(result).toEqual({ code: 3, signal: null, stdout: 'partial', stderr: '', timedOut: false })
      await new Promise<void>((resolve) => setImmediate(resolve))
      expect(rejections).toEqual([])
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  it('swallows a rejected thenable returned by stdin.end and still settles on timeout', async () => {
    const rejections: unknown[] = []
    const onUnhandled = (reason: unknown): void => {
      rejections.push(reason)
    }
    process.on('unhandledRejection', onUnhandled)
    try {
      const stub = stubChild({ endResult: Promise.reject(new Error('custom stream end failed')) })
      const pending = runOnce({
        command: 'unused',
        args: [],
        spawn: noopSpawn(stub.child),
        stdin: '正文',
        timeoutMs: 40,
        graceMs: 40,
      })
      const result = await pending
      expect(result).toEqual({ code: null, signal: 'SIGTERM', stdout: '', stderr: '', timedOut: true })
      await new Promise<void>((resolve) => setImmediate(resolve))
      expect(rejections).toEqual([])
      expect(stub.stdinDestroyed()).toBe(true)
      expect(stub.kills).toEqual(['SIGTERM'])
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  it('destroys the write end on timeout, sends SIGTERM only and reports timedOut', async () => {
    const stub = stubChild()
    const pending = runOnce({
      command: 'unused',
      args: [],
      spawn: noopSpawn(stub.child),
      stdin: '子进程不读的正文',
      timeoutMs: 40,
      graceMs: 40,
    })
    const result = await pending
    expect(result).toEqual({
      code: null,
      signal: 'SIGTERM',
      stdout: '',
      stderr: '',
      timedOut: true,
    })
    expect('error' in result).toBe(false)
    expect(stub.stdinEnds).toEqual([['子进程不读的正文', 'utf8']])
    expect(stub.stdinDestroyed()).toBe(true)
    expect(stub.kills).toEqual(['SIGTERM'])
    expect(stub.kills).not.toContain('SIGKILL')

    // The child ignores SIGTERM; its late events must not settle a second time.
    stub.emitStdinError(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }))
    stub.emitClose(0, null)
    expect(stub.kills).toEqual(['SIGTERM'])
  })

  it('clears timers on close and ignores late errors and closes', async () => {
    vi.useFakeTimers()
    try {
      const stub = stubChild()
      const pending = runOnce({
        command: 'unused',
        args: [],
        spawn: noopSpawn(stub.child),
        stdin: '正文',
        timeoutMs: 1_000,
        graceMs: 1_000,
      })
      stub.emitStdout('ok')
      stub.emitStdinError(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }))
      stub.emitClose(0, null)
      const result = await pending
      expect(result).toEqual({ code: 0, signal: null, stdout: 'ok', stderr: '', timedOut: false })
      expect(vi.getTimerCount()).toBe(0)

      stub.emitStdinError(Object.assign(new Error('write after end'), { code: 'ERR_STREAM_DESTROYED' }))
      stub.emitClose(2, null)
      await vi.advanceTimersByTimeAsync(5_000)
      expect(stub.kills).toEqual([])
      expect(result).toEqual({ code: 0, signal: null, stdout: 'ok', stderr: '', timedOut: false })
    } finally {
      vi.useRealTimers()
    }
  })

  it('still caps output and sends SIGTERM when stdin is supplied', async () => {
    const stub = stubChild()
    const pending = runOnce({
      command: 'unused',
      args: [],
      spawn: noopSpawn(stub.child),
      stdin: '正文',
      timeoutMs: 1_000,
      graceMs: 1_000,
      maxOutputBytes: 4,
    })
    stub.emitStdout('abcd')
    stub.emitStderr('wxyz')
    expect(stub.kills).toEqual([])
    stub.emitStdout('overflow')
    stub.emitStderr('overflow')
    expect(stub.kills).toEqual(['SIGTERM', 'SIGTERM'])
    stub.emitClose(null, 'SIGTERM')
    const result = await pending
    expect(result).toEqual({
      code: null,
      signal: 'SIGTERM',
      stdout: 'abcd',
      stderr: 'wxyz',
      timedOut: false,
    })
    expect(stub.stdinEnds).toEqual([['正文', 'utf8']])
  })
})

describe('runOnce stdin with a real child', () => {
  const echoStdin = 'process.stdin.pipe(process.stdout)'

  it('delivers multiline Chinese text with blank lines, a leading dash and no trailing newline verbatim', async () => {
    const text = '第一行中文\n\n- 前导破折号\n  - 嵌套缩进\r\n结尾没有换行'
    const result = await runOnce({
      command: process.execPath,
      args: ['-e', echoStdin],
      stdin: text,
      timeoutMs: 10_000,
    })
    expect(result).toEqual({
      code: 0,
      signal: null,
      stdout: text,
      stderr: '',
      timedOut: false,
    })
  })

  it('opens stdin and delivers EOF for the empty string', async () => {
    const result = await runOnce({
      command: process.execPath,
      args: ['-e', echoStdin],
      stdin: '',
      timeoutMs: 10_000,
    })
    expect(result).toEqual({
      code: 0,
      signal: null,
      stdout: '',
      stderr: '',
      timedOut: false,
    })
  })

  it('delivers a body larger than the stream high-water mark through EOF without deadlock', async () => {
    const big = `${'鲸鱼正文\n'.repeat(50_000)}- 末尾没有换行`
    expect(Buffer.byteLength(big, 'utf8')).toBeGreaterThan(256 * 1024)
    const result = await runOnce({
      command: process.execPath,
      args: ['-e', echoStdin],
      stdin: big,
      timeoutMs: 10_000,
      maxOutputBytes: 2_000_000,
    })
    expect(result).toEqual({
      code: 0,
      signal: null,
      stdout: big,
      stderr: '',
      timedOut: false,
    })
  })

  it('resolves with code 5 when the child exits without reading a large stdin', async () => {
    const result = await runOnce({
      command: process.execPath,
      args: ['-e', 'process.exit(5)'],
      stdin: '子进程不会读取的正文\n'.repeat(20_000),
      timeoutMs: 10_000,
    })
    expect(result).toEqual({
      code: 5,
      signal: null,
      stdout: '',
      stderr: '',
      timedOut: false,
    })
  })

  it('times out a child that never reads a large stdin and reports no input error', async () => {
    const result = await runOnce({
      command: process.execPath,
      args: ['-e', 'setTimeout(() => {}, 60000)'],
      stdin: '子进程不读的正文\n'.repeat(50_000),
      timeoutMs: 150,
      graceMs: 250,
    })
    expect(result).toEqual({
      code: null,
      signal: 'SIGTERM',
      stdout: '',
      stderr: '',
      timedOut: true,
    })
  })

  it('caps streaming stdout and stderr from a real child when stdin is supplied', async () => {
    const maxOutputBytes = 256
    const floodScript =
      'const out=String.fromCharCode(120).repeat(512),err=String.fromCharCode(121).repeat(512);' +
      'process.stdin.resume();' +
      'process.stdout.write(out+out);process.stderr.write(err+err);' +
      'setInterval(()=>{process.stdout.write(out);process.stderr.write(err)},5)'
    const result = await runOnce({
      command: process.execPath,
      args: ['-e', floodScript],
      stdin: '正文',
      timeoutMs: 10_000,
      maxOutputBytes,
    })
    expect(result.code).toBeNull()
    expect(result.signal).toBe('SIGTERM')
    expect(result.timedOut).toBe(false)
    expect(result.error).toBeUndefined()
    expect(result.stdout.length).toBeGreaterThanOrEqual(maxOutputBytes)
    expect(result.stderr.length).toBeGreaterThanOrEqual(maxOutputBytes)
    expect(result.stdout.length).toBeLessThan(128 * 1024)
    expect(result.stderr.length).toBeLessThan(128 * 1024)
    expect(result.stdout).toMatch(/^x+$/)
    expect(result.stderr).toMatch(/^y+$/)
  })
})

describe('createRunner stdin support', () => {
  it('implements runWithInput alongside run and forwards args, cwd, env, spawn and stdin', async () => {
    const envValue = { ...process.env, STDIN_SEAM_TEST: '1' }
    const inputStub = stubChild()
    const inputSpawn = captureSpawn(inputStub.child)
    const runner = createRunner({
      command: process.execPath,
      baseArgs: ['-e', 'process.stdin.pipe(process.stdout)'],
      cwd: 'runner-cwd',
      timeoutMs: 5_000,
      env: envValue,
      spawn: inputSpawn.spawn,
    })
    expect(runner.runWithInput).toBeTypeOf('function')
    if (!runner.runWithInput) throw new Error('createRunner must implement runWithInput')
    const pending = runner.runWithInput(['extra'], { stdin: '正文\n第二行', cwd: 'call-cwd', timeoutMs: 123 })
    expect(inputSpawn.calls).toHaveLength(1)
    expect(inputSpawn.calls[0]).toMatchObject({
      command: process.execPath,
      args: ['-e', 'process.stdin.pipe(process.stdout)', 'extra'],
      options: { cwd: 'call-cwd', windowsHide: true, env: envValue },
    })
    expect(inputSpawn.calls[0]?.options.stdio).toEqual(['pipe', 'pipe', 'pipe'])
    expect(inputStub.stdinEnds).toEqual([['正文\n第二行', 'utf8']])
    inputStub.emitClose(0, null)
    await expect(pending).resolves.toMatchObject({ code: 0, timedOut: false })

    const plainStub = stubChild()
    const plainSpawn = captureSpawn(plainStub.child)
    const plainRunner = createRunner({
      command: process.execPath,
      cwd: 'runner-cwd',
      timeoutMs: 7_000,
      env: envValue,
      spawn: plainSpawn.spawn,
    })
    const plainPending = plainRunner.run(['--version'])
    expect(plainSpawn.calls[0]?.args).toEqual(['--version'])
    expect(plainSpawn.calls[0]?.options.cwd).toBe('runner-cwd')
    expect(plainSpawn.calls[0]?.options.stdio).toEqual(['ignore', 'pipe', 'pipe'])
    expect(plainStub.stdinEnds).toEqual([])
    plainStub.emitClose(0, null)
    await expect(plainPending).resolves.toMatchObject({ code: 0, timedOut: false })
  })

  it('honours the per-call timeoutMs for input runs', async () => {
    vi.useFakeTimers()
    try {
      const stub = stubChild()
      const captured = captureSpawn(stub.child)
      const runner = createRunner({
        command: process.execPath,
        timeoutMs: 60_000,
        spawn: captured.spawn,
      })
      if (!runner.runWithInput) throw new Error('createRunner must implement runWithInput')
      const pending = runner.runWithInput(['--version'], { stdin: '正文', timeoutMs: 123 })
      await vi.advanceTimersByTimeAsync(122)
      expect(stub.kills).toEqual([])
      await vi.advanceTimersByTimeAsync(1)
      expect(stub.kills).toEqual(['SIGTERM'])
      expect(stub.stdinDestroyed()).toBe(true)
      stub.emitClose(null, 'SIGTERM')
      await expect(pending).resolves.toEqual({
        code: null,
        signal: 'SIGTERM',
        stdout: '',
        stderr: '',
        timedOut: true,
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('falls back to the runner cwd and timeout for runWithInput when per-call values are omitted', async () => {
    vi.useFakeTimers()
    try {
      const stub = stubChild()
      const captured = captureSpawn(stub.child)
      const runner = createRunner({
        command: process.execPath,
        cwd: 'runner-cwd',
        timeoutMs: 200,
        spawn: captured.spawn,
      })
      if (!runner.runWithInput) throw new Error('createRunner must implement runWithInput')
      const pending = runner.runWithInput(['--version'], { stdin: '正文' })
      expect(captured.calls[0]?.options.cwd).toBe('runner-cwd')
      expect(captured.calls[0]?.options.stdio).toEqual(['pipe', 'pipe', 'pipe'])
      expect(stub.stdinEnds).toEqual([['正文', 'utf8']])
      await vi.advanceTimersByTimeAsync(199)
      expect(stub.kills).toEqual([])
      await vi.advanceTimersByTimeAsync(1)
      expect(stub.kills).toEqual(['SIGTERM'])
      expect(stub.stdinDestroyed()).toBe(true)
      stub.emitClose(null, 'SIGTERM')
      await expect(pending).resolves.toEqual({
        code: null,
        signal: 'SIGTERM',
        stdout: '',
        stderr: '',
        timedOut: true,
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps a legacy test double that implements only run source-compatible', async () => {
    const legacy: CommandRunner = {
      run: async () => ({ code: 0, signal: null, stdout: 'ok', stderr: '', timedOut: false }),
    }
    await expect(legacy.run(['--version'])).resolves.toMatchObject({ stdout: 'ok' })
    expect(legacy.runWithInput).toBeUndefined()
  })
})
