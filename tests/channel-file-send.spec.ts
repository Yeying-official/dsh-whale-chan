import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SettingsSchema, type Settings } from '../src/shared/settings.ts'
import { DingTalkChannel } from '../src/channel/index.ts'
import { buildFileSendArgs, sendFile, sendFileDetailed } from '../src/channel/file-send.ts'
import type { CommandResult, CommandRunner, FileSendRequest } from '../src/channel/types.ts'
import type { ChannelLogger } from '../src/channel/types.ts'

const fakeDws = fileURLToPath(new URL('./fixtures/fake-dws.mjs', import.meta.url))

function settings(overrides: Record<string, unknown> = {}): Settings {
  return SettingsSchema.parse(overrides)
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), 'ws19-file-send-'))
}

function request(patch: Partial<FileSendRequest> = {}): FileSendRequest {
  return {
    target: { kind: 'group', conversationId: 'cid-1' },
    filePath: join(tempDir(), 'report.md'),
    idempotencyKey: 'key-1',
    ...patch,
  }
}

function logger(): ChannelLogger {
  return { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined }
}

function result(patch: Partial<CommandResult>): CommandResult {
  return { code: 0, signal: null, stdout: '', stderr: '', timedOut: false, ...patch }
}

interface RecordedCall {
  readonly args: readonly string[]
  readonly options?: { readonly timeoutMs?: number; readonly cwd?: string }
}

function recordingRunner(outcome: CommandResult): { runner: CommandRunner; calls: RecordedCall[] } {
  const calls: RecordedCall[] = []
  return {
    calls,
    runner: {
      async run(args, options) {
        calls.push({ args, ...(options === undefined ? {} : { options }) })
        return outcome
      },
    },
  }
}

function ledgerEntries(file: string): Array<{ argv: string[] }> {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as { argv: string[] })
}

const COMMON_ARGS = [
  'chat',
  '+messages-send',
  '--as',
  'user',
  '--ai-tag',
  '--idempotency-key',
  'key-1',
  '-f',
  'json',
  '--yes',
  '--msg-type',
  'file',
  '--file',
  'report.md',
]

describe('buildFileSendArgs', () => {
  it('builds the documented group file send, without --wait-delivery', () => {
    const args = buildFileSendArgs(request(), settings())
    expect(args).toEqual([...COMMON_ARGS, '--chat-id', 'cid-1'])
    expect(args).not.toContain('--wait-delivery')
    expect(args).not.toContain('--markdown')
  })

  it('addresses a one-to-one peer by user id', () => {
    const args = buildFileSendArgs(request({ target: { kind: 'dm', peerUserId: 'u-peer' } }), settings())
    expect(args.slice(-2)).toEqual(['--user', 'u-peer'])
    expect(args).not.toContain('--chat-id')
  })

  it('uses the open id flag for a prefixed peer id and adds the profile last', () => {
    const args = buildFileSendArgs(
      request({ target: { kind: 'dm', peerUserId: 'open:od-1' } }),
      settings({ dws: { profile: 'work' } }),
    )
    expect(args.slice(-4)).toEqual(['--open-dingtalk-id', 'od-1', '--profile', 'work'])
  })

  it('passes only the basename so a directory never becomes part of the argument', () => {
    const directory = tempDir()
    const args = buildFileSendArgs(request({ filePath: join(directory, 'out', '纪要.md') }), settings())
    expect(args[args.indexOf('--file') + 1]).toBe('纪要.md')
    expect(args.join('\u0000')).not.toContain(directory)
  })

  it('refuses a missing key, a relative path and unusable targets', () => {
    expect(() => buildFileSendArgs(request({ idempotencyKey: '  ' }), settings())).toThrow(/idempotency/i)
    expect(() => buildFileSendArgs(request({ filePath: 'report.md' }), settings())).toThrow(/absolute/i)
    expect(() => buildFileSendArgs(request({ target: { kind: 'group', conversationId: '  ' } }), settings())).toThrow(
      /conversation id/i,
    )
    expect(() => buildFileSendArgs(request({ target: { kind: 'dm', peerUserId: '  ' } }), settings())).toThrow(
      /target id is empty/i,
    )
    // A conversation id names a chat, not a person.
    expect(() => buildFileSendArgs(request({ target: { kind: 'dm', peerUserId: 'cid-1' } }), settings())).toThrow(
      /conversation id/i,
    )
    // A target value that starts with `-` can never become a flag.
    expect(() => buildFileSendArgs(request({ target: { kind: 'group', conversationId: '-x' } }), settings())).toThrow(
      /dash/i,
    )
    expect(() => buildFileSendArgs(request({ target: { kind: 'dm', peerUserId: '-rf' } }), settings())).toThrow(/dash/i)
  })

  it('refuses a path that names a directory', () => {
    const directory = tempDir()
    expect(() => buildFileSendArgs(request({ filePath: `${directory}\\` }), settings())).toThrow(/directory/i)
    expect(() => buildFileSendArgs(request({ filePath: `${directory}/` }), settings())).toThrow(/directory/i)
  })

  it('refuses a file name that could be parsed as a flag', () => {
    const directory = tempDir()
    expect(() => buildFileSendArgs(request({ filePath: join(directory, '-report.md') }), settings())).toThrow(/dash/i)
  })
})

describe('sendFileDetailed', () => {
  it('runs dws inside the file directory and passes the basename', async () => {
    const directory = tempDir()
    const filePath = join(directory, 'report.md')
    const { runner, calls } = recordingRunner(result({ stdout: '{"success":true,"messageId":"m-9"}' }))
    const detail = await sendFileDetailed(request({ filePath }), settings(), { runner })

    expect(detail).toMatchObject({ result: 'sent', receipt: 'm-9' })
    expect(calls).toHaveLength(1)
    expect(calls[0]?.options?.cwd).toBe(directory)
    expect(calls[0]?.options?.cwd).toBe(dirname(filePath))
    expect(calls[0]?.options?.timeoutMs).toBe(180_000)
    expect(calls[0]?.args[calls[0].args.indexOf('--file') + 1]).toBe('report.md')
  })

  it('defaults the timeout and honours a test override', async () => {
    const { runner, calls } = recordingRunner(result({ stdout: '{"success":true,"messageId":"m-1"}' }))
    await sendFileDetailed(request(), settings(), { runner, timeoutMs: 1234 })
    expect(calls[0]?.options?.timeoutMs).toBe(1234)
  })

  it('classifies a confirming receipt as sent', async () => {
    const { runner } = recordingRunner(result({ stdout: '{"success":true,"messageId":"m-1"}' }))
    await expect(sendFileDetailed(request(), settings(), { runner })).resolves.toMatchObject({ result: 'sent' })
  })

  it('classifies a timeout as unknown, never as a retryable failure', async () => {
    const { runner } = recordingRunner(result({ code: null, timedOut: true }))
    await expect(sendFileDetailed(request(), settings(), { runner })).resolves.toMatchObject({
      result: 'unknown',
    })
    await expect(sendFile(request(), settings(), { runner })).resolves.toBe('unknown')
  })

  it('classifies an ENOENT spawn failure as failed', async () => {
    const { runner } = recordingRunner(result({ code: null, error: 'spawn dws ENOENT' }))
    const detail = await sendFileDetailed(request(), settings(), { runner })
    expect(detail.result).toBe('failed')
    expect(detail.error).toMatch(/ENOENT/)
  })

  it('classifies a missing conversation as gone and a rejection as failed', async () => {
    const gone = recordingRunner(result({ code: 1, stdout: '{"success":false,"errorCode":"chat_not_found"}' }))
    await expect(sendFileDetailed(request(), settings(), { runner: gone.runner })).resolves.toMatchObject({
      result: 'gone',
    })

    const rejected = recordingRunner(result({ code: 1, stdout: '{"success":false,"message":"invalid request"}' }))
    await expect(sendFileDetailed(request(), settings(), { runner: rejected.runner })).resolves.toMatchObject({
      result: 'failed',
    })
  })

  it('never spawns when the argument array cannot be built', async () => {
    const { runner, calls } = recordingRunner(result({ stdout: '{"success":true}' }))
    const detail = await sendFileDetailed(request({ idempotencyKey: '' }), settings(), { runner })
    expect(detail.result).toBe('failed')
    expect(calls).toEqual([])
  })
})

describe('DingTalkChannel.sendFile', () => {
  it('skips a dry-run file send without spawning dws', async () => {
    const ledger = join(tempDir(), 'ledger.jsonl')
    const instance = new DingTalkChannel({
      settingsProvider: () => settings({ advanced: { dryRun: true } }),
      logger: logger(),
      command: process.execPath,
      baseArgs: [fakeDws],
      env: { ...process.env, FAKE_DWS_LEDGER: ledger },
    })
    await expect(instance.sendFile(request())).resolves.toEqual({ result: 'skipped' })
    expect(existsSync(ledger)).toBe(false)
  })

  it('sends a file through the real command shape and records it in the ledger', async () => {
    const directory = tempDir()
    mkdirSync(directory, { recursive: true })
    const ledger = join(directory, 'ledger.jsonl')
    const instance = new DingTalkChannel({
      settingsProvider: () => settings(),
      logger: logger(),
      command: process.execPath,
      baseArgs: [fakeDws],
      env: { ...process.env, FAKE_DWS_LEDGER: ledger },
    })
    const detail = await instance.sendFile({
      target: { kind: 'dm', peerUserId: 'u-1' },
      filePath: join(directory, 'report.md'),
      idempotencyKey: 'file-key-1',
    })
    expect(detail.result).toBe('sent')
    const argv = ledgerEntries(ledger)[0]?.argv ?? []
    expect(argv[argv.indexOf('--msg-type') + 1]).toBe('file')
    expect(argv[argv.indexOf('--file') + 1]).toBe('report.md')
    expect(argv[argv.indexOf('--user') + 1]).toBe('u-1')
    expect(argv).not.toContain('--wait-delivery')
  })
})
