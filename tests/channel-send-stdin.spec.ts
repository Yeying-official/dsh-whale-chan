/**
 * S2 transport regression: outbound text travels verbatim over stdin while argv
 * carries only `--body-stdin --markdown -`. These tests use the real runner and
 * the dependency-free fake dws, including a real Windows `.cmd` shim.
 */
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import type { Outbound } from '../src/core/model.ts'
import { SettingsSchema, type Settings } from '../src/shared/settings.ts'
import { createRunner } from '../src/channel/process.ts'
import { sendDetailed } from '../src/channel/sender.ts'
import type { CommandRunner } from '../src/channel/types.ts'

const fakeDws = fileURLToPath(new URL('./fixtures/fake-dws.mjs', import.meta.url))
const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
  }
})

interface LedgerEntry {
  readonly argv: string[]
  readonly at: number
  readonly stdin?: string
}

function settings(overrides: Record<string, unknown> = {}): Settings {
  return SettingsSchema.parse(overrides)
}

function outbound(patch: Partial<Outbound> = {}): Outbound {
  return {
    id: 'out-stdin-1',
    idempotencyKey: 'key-stdin-1',
    kind: 'reply',
    target: { kind: 'group', conversationId: 'cid-1' },
    text: 'hello',
    status: 'pending',
    attempts: 0,
    lastError: null,
    sentAt: null,
    receipt: null,
    ...patch,
  }
}

function newTempDir(prefix = 'ws2-send-stdin-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function ledgerEntries(file: string): LedgerEntry[] {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as LedgerEntry)
}

function fakeRunner(extraEnv: Record<string, string> = {}): {
  readonly runner: CommandRunner
  readonly ledger: string
  readonly dir: string
} {
  const dir = newTempDir()
  const ledger = join(dir, 'ledger.jsonl')
  const runner = createRunner({
    command: process.execPath,
    baseArgs: [fakeDws],
    env: { ...process.env, FAKE_DWS_LEDGER: ledger, ...extraEnv },
  })
  return { runner, ledger, dir }
}

function expectedArgs(key: string, profile?: string): string[] {
  return [
    'chat',
    '+messages-send',
    '--as',
    'user',
    '--ai-tag',
    '--idempotency-key',
    key,
    '--wait-delivery',
    '-f',
    'json',
    '--yes',
    '--chat-id',
    'cid-1',
    '--body-stdin',
    '--markdown',
    '-',
    ...(profile ? ['--profile', profile] : []),
  ]
}

const BODY_CASES = [
  { name: '多行中文', text: '第一行中文\n第二行中文 🐳\n第三行中文' },
  { name: '空行与保留的空格', text: '开头一行\n\n\n中间空行后有空格的  \n\n结尾一行' },
  { name: '首字符破折号与类 flag 的行', text: '- 首行以破折号开头\n--markdown\n--body-stdin\n--yes\n- 末行' },
  { name: 'CRLF 与 LF 混合', text: 'CRLF 行\r\n第二行\n\r\n第四行\r结尾不换行' },
  { name: '前导与尾随换行', text: '\n  前导空白  \n正文\n尾随换行保留\n\n' },
  {
    name: 'emoji 与多字节 Unicode',
    text: '🐳 鲸鱼酱 🫧✨\n👩‍👩‍👧‍👦 家庭组合 emoji\n𠀀 CJK 扩展 B\n— “弯引号”\t制表符\né e\u0301',
  },
].map((item, index) => ({ ...item, key: `matrix-key-${index + 1}` }))

/** Deterministic multiline body above 128 KiB and below dws's documented 256 KiB ceiling. */
function largeBody(): string {
  const lines: string[] = ['- 以破折号开头的大正文（首行）\n']
  let bytes = Buffer.byteLength(lines[0] ?? '', 'utf8')
  let index = 0
  while (bytes < 128 * 1024) {
    const ending = index % 13 === 0 ? '\r\n' : index % 7 === 0 ? '\n\n' : '\n'
    const line = `第${index}行：鲸鱼酱的钉钉回复原文 🐳 — 未裁剪、未转义、未重排。${ending}`
    lines.push(line)
    bytes += Buffer.byteLength(line, 'utf8')
    index += 1
  }
  lines.push('尾随换行保留\n\n')
  return lines.join('')
}

describe('outbound text over stdin (real runner + fake dws)', () => {
  it.each(BODY_CASES)('delivers $name verbatim and keeps it out of argv', async ({ key, text }) => {
    const { runner, ledger } = fakeRunner()
    const detail = await sendDetailed(outbound({ idempotencyKey: key, text }), settings(), { runner })

    expect(detail.result).toBe('sent')
    expect(detail.receipt).toMatch(/^msg0\/fake-\d+$/)

    const entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
    const entry = entries[0]
    expect(entry?.argv).toEqual(expectedArgs(key))
    expect(entry?.stdin).toBe(text)
    expect(Buffer.from(entry?.stdin ?? '', 'utf8').equals(Buffer.from(text, 'utf8'))).toBe(true)
    expect(entry?.argv).not.toContain(text)
    expect(JSON.stringify(entry?.argv ?? [])).not.toContain(JSON.stringify(text))
    expect(entry?.argv.every((argument) => !argument.includes('\n') && !argument.includes('\r'))).toBe(true)
  })

  it('delivers a >128 KiB multiline Chinese body through the real stream path without deadlock', async () => {
    const text = largeBody()
    expect(Buffer.byteLength(text, 'utf8')).toBeGreaterThanOrEqual(128 * 1024)
    expect(Buffer.byteLength(text, 'utf8')).toBeLessThan(256 * 1024)

    const { runner, ledger } = fakeRunner()
    const key = 'large-body-key'
    const detail = await sendDetailed(outbound({ idempotencyKey: key, text }), settings(), {
      runner,
      timeoutMs: 20_000,
    })

    expect(detail.result).toBe('sent')
    expect(detail.receipt).toMatch(/^msg0\/fake-\d+$/)

    const entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
    const entry = entries[0]
    expect(entry?.argv).toEqual(expectedArgs(key))
    expect(entry?.stdin).toBe(text)
    expect(Buffer.from(entry?.stdin ?? '', 'utf8').equals(Buffer.from(text, 'utf8'))).toBe(true)
    expect(entry?.argv).not.toContain(text)
    expect(JSON.stringify(entry?.argv ?? [])).not.toContain(JSON.stringify(text))
    expect(entry?.argv.every((argument) => !argument.includes('\n') && !argument.includes('\r'))).toBe(true)
  })

  it('refuses missing keys, blank text and invalid targets before calling either runner method', async () => {
    const runCalls: Array<readonly string[]> = []
    const inputCalls: Array<{ readonly args: readonly string[]; readonly stdin: string }> = []
    const runner: CommandRunner = {
      run: async (args) => {
        runCalls.push(args)
        return {
          code: 0,
          signal: null,
          stdout: '{"success":true,"messageId":"unexpected"}',
          stderr: '',
          timedOut: false,
        }
      },
      runWithInput: async (args, options) => {
        inputCalls.push({ args, stdin: options.stdin })
        return {
          code: 0,
          signal: null,
          stdout: '{"success":true,"messageId":"unexpected"}',
          stderr: '',
          timedOut: false,
        }
      },
    }
    const cases: Array<{ readonly name: string; readonly message: Outbound; readonly error: RegExp }> = [
      {
        name: 'missing key',
        message: outbound({ idempotencyKey: '   ', text: 'SECRET-BODY\n第二行' }),
        error: /idempotency/i,
      },
      { name: 'blank text', message: outbound({ text: ' \n\t ' }), error: /no text/i },
      {
        name: 'empty group target',
        message: outbound({ target: { kind: 'group', conversationId: '   ' }, text: 'SECRET-BODY\n第二行' }),
        error: /conversation id/i,
      },
      {
        name: 'dm conversation id',
        message: outbound({
          target: { kind: 'dm', conversationId: 'cid-abc=', peerUserId: 'cid-abc=' },
          text: 'SECRET-BODY\n第二行',
        }),
        error: /conversation id cannot address/i,
      },
    ]

    for (const item of cases) {
      const detail = await sendDetailed(item.message, settings(), { runner })
      expect(detail.result, item.name).toBe('failed')
      expect(detail.error ?? '', item.name).toMatch(item.error)
      expect(detail.error ?? '', item.name).not.toContain('SECRET-BODY')
      expect(detail.error ?? '', item.name).not.toContain('第二行')
    }
    expect(runCalls).toEqual([])
    expect(inputCalls).toEqual([])
  })

  it('hands args and untouched stdin to runWithInput with the 30 s default timeout and never calls run', async () => {
    const text = '自定义 runner 正文\n- 第二行 🐳\n'
    const runCalls: Array<readonly string[]> = []
    const inputCalls: Array<{
      readonly args: readonly string[]
      readonly stdin: string
      readonly timeoutMs?: number
      readonly cwd?: string
    }> = []
    const runner: CommandRunner = {
      run: async (args) => {
        runCalls.push(args)
        return { code: 1, signal: null, stdout: '', stderr: 'run must not be used', timedOut: false }
      },
      runWithInput: async (args, options) => {
        inputCalls.push({ args, stdin: options.stdin, timeoutMs: options.timeoutMs, cwd: options.cwd })
        return {
          code: 0,
          signal: null,
          stdout: '{"success":true,"openMessageId":"m-custom-1"}',
          stderr: '',
          timedOut: false,
        }
      },
    }

    const detail = await sendDetailed(outbound({ text }), settings(), { runner })

    expect(detail).toEqual({ result: 'sent', receipt: 'm-custom-1' })
    expect(runCalls).toEqual([])
    expect(inputCalls).toEqual([{ args: expectedArgs('key-stdin-1'), stdin: text, timeoutMs: 30_000, cwd: undefined }])
  })

  it('fails closed before spawning when the runner has no runWithInput and never calls run or leaks the body', async () => {
    const text = 'SECRET-BODY-第一行\nSECRET-BODY-第二行 🐳'
    const runCalls: Array<readonly string[]> = []
    const runner: CommandRunner = {
      run: async (args) => {
        runCalls.push(args)
        return {
          code: 0,
          signal: null,
          stdout: '{"success":true,"messageId":"must-not-be-used"}',
          stderr: '',
          timedOut: false,
        }
      },
    }

    const detail = await sendDetailed(outbound({ text }), settings(), { runner })

    expect(detail.result).toBe('failed')
    expect(detail.error).toMatch(/runWithInput/)
    expect(detail.error).toMatch(/not sent/i)
    expect(detail.error).not.toContain('SECRET-BODY')
    expect(detail.error).not.toContain('第一行')
    expect(detail.error).not.toContain('🐳')
    expect(detail.receipt).toBeUndefined()
    expect(runCalls).toEqual([])
  })

  it('treats exit 0 without a receipt as unknown, records the exact body once, and does not resend', async () => {
    const text = '第一行中文\n第二行 🐳\n'
    const message = outbound({ idempotencyKey: 'no-receipt-key', text })
    const { runner, ledger } = fakeRunner({ FAKE_DWS_SEND_RESULT: 'no-receipt' })

    const detail = await sendDetailed(message, settings(), { runner })

    expect(detail.result).toBe('unknown')
    expect(detail.error).toBe('dws send returned no confirming receipt')
    let entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.argv).toEqual(expectedArgs('no-receipt-key'))
    expect(entries[0]?.stdin).toBe(text)

    const retry = await sendDetailed(message, settings(), { runner })
    expect(retry.result).toBe('unknown')
    expect(retry.error).toMatch(/duplicate idempotency key/i)
    entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
  })

  it('times out a large stdin send as unknown, records one attempt, and never resends on retry', async () => {
    const text = largeBody()
    const message = outbound({ idempotencyKey: 'timeout-key', text })
    const { runner, ledger } = fakeRunner({ FAKE_DWS_SEND_RESULT: 'unknown', FAKE_DWS_SEND_SLEEP_MS: '60000' })

    const started = Date.now()
    const detail = await sendDetailed(message, settings(), { runner, timeoutMs: 2_000 })
    expect(detail.result).toBe('unknown')
    expect(detail.error).toMatch(/timed out/i)
    expect(Date.now() - started).toBeLessThan(8_000)

    let entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.argv).toEqual(expectedArgs('timeout-key'))
    expect(entries[0]?.stdin).toBe(text)
    expect(JSON.stringify(entries[0]?.argv ?? [])).not.toContain(JSON.stringify(text))

    const retry = await sendDetailed(message, settings(), { runner, timeoutMs: 10_000 })
    expect(retry.result).toBe('unknown')
    expect(retry.error).toMatch(/duplicate idempotency key/i)
    entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
  })

  it('classifies a child that ignores stdin as unknown, records no body, and never resends', async () => {
    const text = largeBody()
    const message = outbound({ idempotencyKey: 'ignored-stdin-key', text })
    const { runner, ledger } = fakeRunner({ FAKE_DWS_STDIN_MODE: 'ignore' })

    const started = Date.now()
    const detail = await sendDetailed(message, settings(), { runner, timeoutMs: 10_000 })
    expect(detail.result).toBe('unknown')
    expect(detail.error).toMatch(/no confirming receipt/i)
    expect(Date.now() - started).toBeLessThan(8_000)

    let entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.argv).toEqual(expectedArgs('ignored-stdin-key'))
    expect(entries[0]?.stdin).toBeUndefined()
    expect(entries[0]?.argv).not.toContain(text)
    expect(JSON.stringify(entries[0]?.argv ?? [])).not.toContain(JSON.stringify(text))

    const retry = await sendDetailed(message, settings(), { runner, timeoutMs: 10_000 })
    expect(retry.result).toBe('unknown')
    expect(retry.error).toMatch(/duplicate idempotency key/i)
    entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
  })

  it('does not crash when the child exits before reading a large stdin (exit 0, no output -> unknown)', async () => {
    const text = largeBody()
    const { runner, ledger } = fakeRunner({ FAKE_DWS_STDIN_MODE: 'early-exit' })

    const detail = await sendDetailed(outbound({ idempotencyKey: 'early-empty-key', text }), settings(), {
      runner,
      timeoutMs: 15_000,
    })

    expect(detail).toEqual({ result: 'unknown', error: 'dws send returned no confirming receipt' })
    expect(ledgerEntries(ledger)).toEqual([])
  })

  it('does not crash on an early exit with a classified rejection (failed) and keeps the body out of errors', async () => {
    const text = largeBody()
    const { runner, ledger } = fakeRunner({
      FAKE_DWS_STDIN_MODE: 'early-exit',
      FAKE_DWS_EARLY_EXIT_CODE: '1',
      FAKE_DWS_EARLY_STDERR: '{"success":false,"errorCode":"invalid_request","message":"invalid request"}',
    })

    const detail = await sendDetailed(outbound({ idempotencyKey: 'early-failed-key', text }), settings(), {
      runner,
      timeoutMs: 15_000,
    })

    expect(detail.result).toBe('failed')
    expect(detail.error).toMatch(/invalid request/i)
    expect(detail.error).not.toContain('鲸鱼酱')
    expect(detail.error).not.toContain('🐳')
    expect(ledgerEntries(ledger)).toEqual([])
  })

  it('classifies an early exit with an unclassified non-zero exit as unknown', async () => {
    const text = largeBody()
    const { runner, ledger } = fakeRunner({
      FAKE_DWS_STDIN_MODE: 'early-exit',
      FAKE_DWS_EARLY_EXIT_CODE: '7',
      FAKE_DWS_EARLY_STDERR: 'unexpected explosion',
    })

    const detail = await sendDetailed(outbound({ idempotencyKey: 'early-unknown-key', text }), settings(), {
      runner,
      timeoutMs: 15_000,
    })

    expect(detail.result).toBe('unknown')
    expect(detail.error).toMatch(/unexpected explosion/)
    expect(ledgerEntries(ledger)).toEqual([])
  })
})

describe('fake dws stdin contract', () => {
  it('still accepts a legacy argv-body send without reading stdin', async () => {
    const { runner, ledger } = fakeRunner()
    const result = await runner.run(
      [
        'chat',
        '+messages-send',
        '--as',
        'user',
        '--ai-tag',
        '--idempotency-key',
        'legacy-key',
        '--wait-delivery',
        '-f',
        'json',
        '--yes',
        '--chat-id',
        'cid-1',
        '--markdown',
        'legacy 单行正文',
      ],
      { timeoutMs: 10_000 },
    )

    expect(result.code).toBe(0)
    expect(result.stdout).toContain('"deliveryStatus":"delivered"')
    const entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
    expect(entries[0]?.argv[entries[0].argv.indexOf('--markdown') + 1]).toBe('legacy 单行正文')
    expect(entries[0]?.stdin).toBeUndefined()
  })

  it('rejects --body-stdin unless its body flag is the "-" sentinel without reading stdin or writing a ledger row', async () => {
    const { runner, ledger } = fakeRunner()
    expect(runner.runWithInput).toBeTypeOf('function')
    if (!runner.runWithInput) throw new Error('createRunner must implement runWithInput')
    const result = await runner.runWithInput(
      [
        'chat',
        '+messages-send',
        '--as',
        'user',
        '--ai-tag',
        '--idempotency-key',
        'bad-combo',
        '--wait-delivery',
        '-f',
        'json',
        '--yes',
        '--chat-id',
        'cid-1',
        '--body-stdin',
        '--markdown',
        'literal-argv-body-must-not-be-sent',
      ],
      { stdin: 'stdin-body-must-not-be-sent', timeoutMs: 10_000 },
    )

    expect(result.code).toBe(3)
    expect(result.timedOut).toBe(false)
    expect(result.stderr).toContain('invalid_argument')
    expect(result.stderr).not.toContain('literal-argv-body-must-not-be-sent')
    expect(result.stderr).not.toContain('stdin-body-must-not-be-sent')
    expect(ledgerEntries(ledger)).toEqual([])
  })
})

/** Create a real `.cmd` shim (npm-style wrapper) in a temp directory whose path contains spaces. */
function writeCmdShim(): { readonly cmd: string; readonly ledger: string; readonly dir: string } {
  const dir = newTempDir('ws2 cmd stdin ')
  const tools = join(dir, 'fake tools with space')
  mkdirSync(tools, { recursive: true })
  const script = join(tools, 'fake-dws.mjs')
  copyFileSync(fakeDws, script)
  const cmd = join(dir, 'fake dws.cmd')
  writeFileSync(cmd, ['@ECHO off', `"${process.execPath}" "${script}" %*`, ''].join('\r\n'), 'utf8')
  const ledger = join(dir, 'ledger.jsonl')
  return { cmd, ledger, dir }
}

describe.runIf(process.platform === 'win32')('Windows .cmd shim regression', () => {
  it('delivers a large multiline Chinese body verbatim through a real .cmd wrapper via createRunner/runWithInput', async () => {
    const { cmd, ledger } = writeCmdShim()
    const text = largeBody()
    expect(Buffer.byteLength(text, 'utf8')).toBeGreaterThanOrEqual(128 * 1024)
    expect(Buffer.byteLength(text, 'utf8')).toBeLessThan(256 * 1024)

    const profile = 'work profile'
    const key = 'win-cmd-stdin-key'
    const runner = createRunner({ command: cmd, env: { ...process.env, FAKE_DWS_LEDGER: ledger } })
    const detail = await sendDetailed(outbound({ idempotencyKey: key, text }), settings({ dws: { profile } }), {
      runner,
      timeoutMs: 30_000,
    })

    expect(detail.result).toBe('sent')
    expect(detail.receipt).toMatch(/^msg0\/fake-\d+$/)

    const entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
    const entry = entries[0]
    expect(entry?.argv).toEqual(expectedArgs(key, profile))
    expect(entry?.stdin).toBe(text)
    expect(Buffer.from(entry?.stdin ?? '', 'utf8').equals(Buffer.from(text, 'utf8'))).toBe(true)
    const argvJson = JSON.stringify(entry?.argv ?? [])
    expect(argvJson).not.toContain(JSON.stringify(text))
    expect(argvJson).not.toContain('鲸鱼酱')
    expect(argvJson).not.toContain('🐳')
    expect(entry?.argv).not.toContain(text)
    expect(entry?.argv.every((argument) => !argument.includes('\n') && !argument.includes('\r'))).toBe(true)
  })

  it('control: the same .cmd wrapper truncates a legacy multiline --markdown argv value', async () => {
    const { cmd, ledger } = writeCmdShim()
    const legacyText = '第一行中文\n第二行中文 🐳\n- 第三行'
    const runner = createRunner({ command: cmd, env: { ...process.env, FAKE_DWS_LEDGER: ledger } })
    const result = await runner.run(
      [
        'chat',
        '+messages-send',
        '--as',
        'user',
        '--ai-tag',
        '--idempotency-key',
        'win-cmd-legacy-key',
        '--wait-delivery',
        '-f',
        'json',
        '--yes',
        '--chat-id',
        'cid-1',
        '--markdown',
        legacyText,
      ],
      { timeoutMs: 30_000 },
    )

    // The shim still exits 0 with a delivery receipt, yet only the first line reaches argv.
    expect(result.code).toBe(0)
    expect(result.stdout).toContain('"deliveryStatus":"delivered"')
    const entries = ledgerEntries(ledger)
    expect(entries).toHaveLength(1)
    const argv = entries[0]?.argv ?? []
    const receivedLegacyBody = argv[argv.indexOf('--markdown') + 1]
    expect(receivedLegacyBody).toBe('第一行中文')
    expect(receivedLegacyBody).not.toBe(legacyText)
    expect(argv).not.toContain(legacyText)
    expect(entries[0]?.stdin).toBeUndefined()
  })
})
