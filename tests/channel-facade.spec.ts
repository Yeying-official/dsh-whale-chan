import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import type { InboundMessage } from '../src/core/model.ts'
import type { Outbound } from '../src/core/model.ts'
import { SettingsSchema, type Settings } from '../src/shared/settings.ts'
import { DingTalkChannel } from '../src/channel/index.ts'
import { DingTalkChannelRuntime } from '../src/app/dingtalk-channel.ts'
import type { ChannelLogger, DwsTarget } from '../src/channel/types.ts'

const fakeDws = fileURLToPath(new URL('./fixtures/fake-dws.mjs', import.meta.url))
const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
  }
})

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'ws2-facade-'))
  tempDirs.push(dir)
  return dir
}

function settings(overrides: Record<string, unknown> = {}): Settings {
  return SettingsSchema.parse(overrides)
}

function logger(): ChannelLogger {
  return { debug: () => undefined, info: () => undefined, warn: () => undefined, error: () => undefined }
}

function writeJson(directory: string, name: string, value: unknown): string {
  const file = join(directory, name)
  writeFileSync(file, JSON.stringify(value), 'utf8')
  return file
}

async function waitFor(predicate: () => boolean, timeoutMs = 5_000, stepMs = 10): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('waitFor timed out')
    await new Promise<void>((resolve) => setTimeout(resolve, stepMs))
  }
}

const atMe: DwsTarget = { kind: 'at-me', id: 'at-me', mentionOnly: true, enabled: true }

const eventLine = {
  type: 'user_im_message_receive_group',
  event_id: 'evt-m-1',
  message_id: 'm-1',
  conversation_id: 'cid-1',
  sender: 'Alice',
  sender_open_dingtalk_id: 'od-alice',
  content: '@鲸鱼酱 hi',
  create_time: '2026-11-03 14:04:17',
  event_time: 1793685857502,
}

function channel(provider: () => Settings | Promise<Settings>, extraEnv: Record<string, string> = {}): DingTalkChannel {
  return new DingTalkChannel({
    settingsProvider: provider,
    logger: logger(),
    ownerUserId: 'u-owner',
    command: process.execPath,
    baseArgs: [fakeDws],
    env: { ...process.env, ...extraEnv },
  })
}

describe('DingTalkChannel startup rules', () => {
  it('starts nothing while monitoring is paused', async () => {
    const events: InboundMessage[] = []
    const instance = channel(() => settings({ monitor: { paused: true } }))
    const health = await instance.start([atMe], (message) => {
      events.push(message)
    })
    expect(health).toEqual({ state: 'stopped', running: false, targets: [] })
    expect(events).toEqual([])
    await instance.stop()
  })

  it('starts nothing when monitoring is disabled', async () => {
    const instance = channel(() => settings({ monitor: { enabled: false } }))
    await expect(instance.start([atMe], () => undefined)).resolves.toMatchObject({ state: 'stopped' })
    await instance.stop()
  })

  it('stays idle with an empty target list', async () => {
    const instance = channel(() => settings())
    await expect(instance.start([], () => undefined)).resolves.toMatchObject({ state: 'stopped' })
    await instance.stop()
  })

  it('refuses a second start and a missing sink', async () => {
    const directory = tempDir()
    const eventsFile = writeJson(directory, 'events.json', [eventLine])
    const instance = channel(() => settings(), { FAKE_DWS_EVENTS: eventsFile })
    await expect(instance.start([atMe])).rejects.toMatchObject({ code: 'invalid-state' })
    await instance.start([atMe], () => undefined)
    await expect(instance.start([atMe], () => undefined)).rejects.toMatchObject({ code: 'invalid-state' })
    await instance.stop()
  })
})

describe('DingTalkChannel lifecycle and operations', () => {
  it('delivers events through the facade and stops cleanly', async () => {
    const directory = tempDir()
    const eventsFile = writeJson(directory, 'events.json', [eventLine])
    const received: InboundMessage[] = []
    const instance = channel(() => settings(), { FAKE_DWS_EVENTS: eventsFile })
    await instance.start([atMe], (message) => {
      received.push(message)
    })
    await waitFor(() => instance.health().state === 'ready')
    await waitFor(() => received.length === 1)
    expect(received[0]?.targetId).toBe('at-me')
    expect(received[0]?.addressed).toBe(true)
    await instance.stop()
    expect(instance.health()).toEqual({ state: 'stopped', running: false, targets: [] })
  })

  it('refuses to send while dry run is enabled and never spawns dws', async () => {
    const ledger = join(tempDir(), 'ledger.jsonl')
    const instance = channel(() => settings({ advanced: { dryRun: true } }), { FAKE_DWS_LEDGER: ledger })
    const outbound: Outbound = {
      id: 'out-1',
      idempotencyKey: 'key-1',
      kind: 'reply',
      target: { kind: 'group', conversationId: 'cid-1' },
      text: 'hello',
      status: 'pending',
      attempts: 0,
      lastError: null,
      sentAt: null,
      receipt: null,
    }
    await expect(instance.send(outbound)).resolves.toBe('skipped')
    expect(existsSync(ledger)).toBe(false)
  })

  it('sends through the same settings source', async () => {
    const ledger = join(tempDir(), 'ledger.jsonl')
    const instance = channel(() => settings(), { FAKE_DWS_LEDGER: ledger })
    const result = await instance.send({
      id: 'out-1',
      idempotencyKey: 'key-1',
      kind: 'reply',
      target: { kind: 'dm', conversationId: 'u-peer', peerUserId: 'u-peer' },
      text: 'hello',
      status: 'pending',
      attempts: 0,
      lastError: null,
      sentAt: null,
      receipt: null,
    })
    expect(result).toBe('sent')
    expect(existsSync(ledger)).toBe(true)
  })

  it('forwards a file send through the same facade', async () => {
    const directory = tempDir()
    const ledger = join(directory, 'ledger.jsonl')
    const instance = channel(() => settings(), { FAKE_DWS_LEDGER: ledger })
    const detail = await instance.sendFile({
      target: { kind: 'group', conversationId: 'cid-1' },
      filePath: join(directory, 'report.md'),
      idempotencyKey: 'file-key-1',
    })
    expect(detail).toMatchObject({ result: 'sent' })
    expect(detail.receipt).toBeTruthy()
    expect(existsSync(ledger)).toBe(true)
  })

  it('exposes discovery, validation and auth through the facade', async () => {
    const chats = writeJson(tempDir(), 'chats.json', {
      groups: [{ name: 'AI工程师孵化中心', openConversationId: 'cid-1' }],
    })
    const contacts = writeJson(tempDir(), 'contacts.json', {
      result: [{ name: '张三', nick: '张三', userId: 'u-1', openDingTalkId: 'DO2-1', title: '' }],
    })
    const instance = channel(() => settings(), { FAKE_DWS_CHATS: chats, FAKE_DWS_CONTACTS: contacts })
    await expect(instance.discoverGroups('AI')).resolves.toEqual([
      { kind: 'group', id: 'cid-1', label: 'AI工程师孵化中心', source: 'chat-search' },
    ])
    await expect(instance.discoverPeers('张')).resolves.toEqual([
      {
        kind: 'dm',
        id: 'u-1',
        label: '张三',
        description: 'userId: u-1 · openDingTalkId: DO2-1',
        source: 'contact-search',
      },
    ])
    await expect(instance.validateTarget(atMe)).resolves.toEqual({ valid: true })
    await expect(instance.probeAuth()).resolves.toMatchObject({ available: true, authenticated: true })
    expect(instance.ownerUserId()).toBe('u-owner')
  })
})

describe('WS22 DingTalkChannel all-conversations facade', () => {
  const allRow = { kind: 'all', id: '@all', label: '全部会话', mentionOnly: true, enabled: true }

  it('starts both all streams from the persisted row and aggregates one health entry', async () => {
    const directory = tempDir()
    const eventsFile = writeJson(directory, 'events.json', [
      {
        type: 'user_im_message_receive_group_all',
        event_id: 'evt-g',
        message_id: 'm-g',
        conversation_id: 'cid-all-1',
        sender: 'Bob',
        sender_open_dingtalk_id: 'od-bob',
        content: '群消息不点名',
      },
      {
        type: 'user_im_message_receive_o2o_all',
        event_id: 'evt-d',
        message_id: 'm-d',
        sender: 'Alice',
        sender_open_dingtalk_id: 'od-alice',
        content: '单聊消息',
      },
    ])
    const trace = join(directory, 'trace.jsonl')
    const received: InboundMessage[] = []
    let providerSettings = settings({ targets: { rows: [allRow] } })
    const instance = channel(() => providerSettings, { FAKE_DWS_EVENTS: eventsFile, FAKE_DWS_TRACE: trace })
    const health = await instance.start(undefined, (message) => {
      received.push(message)
    })
    expect(health.targets).toHaveLength(1)
    expect(health.targets[0]).toMatchObject({ targetId: '@all', kind: 'all', label: '全部会话' })
    await waitFor(() => instance.health().state === 'ready')
    await waitFor(() => received.length === 2)
    expect(new Set(received.map((message) => message.id))).toEqual(new Set(['m-g', 'm-d']))
    expect(received.find((message) => message.id === 'm-g')).toMatchObject({
      kind: 'group',
      targetId: '@all',
      threadKey: 'group:cid-all-1',
    })
    expect(received.find((message) => message.id === 'm-d')).toMatchObject({
      kind: 'dm',
      targetId: '@all',
      threadKey: 'dm:od-alice',
    })
    const starts = readFileSync(trace, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line) as { phase: string; argv?: string[] })
      .filter((row) => row.phase === 'start' && row.argv?.[0] === 'event')
    expect(starts).toHaveLength(2)
    expect(starts.map((row) => row.argv?.[2]).sort()).toEqual([
      'user_im_message_receive_group_all',
      'user_im_message_receive_o2o_all',
    ])
    // A disabled all row starts nothing at all.
    await instance.stop()
    providerSettings = settings({ targets: { rows: [{ ...allRow, enabled: false }] } })
    await expect(instance.start(undefined, () => undefined)).resolves.toEqual({
      state: 'stopped',
      running: false,
      targets: [],
    })
    await instance.stop()
  })

  it('discovers no candidates for all and validates a normalized @all id with two dry-runs', async () => {
    const directory = tempDir()
    const trace = join(directory, 'trace.jsonl')
    const instance = channel(() => settings(), { FAKE_DWS_TRACE: trace })
    const runtime = new DingTalkChannelRuntime(instance)
    await expect(runtime.discover('all')).resolves.toEqual([])
    await expect(runtime.discover('all', 'anything')).resolves.toEqual([])
    await expect(runtime.validate({ kind: 'all', id: 'not-the-marker', label: '备注' })).resolves.toEqual({
      target: { kind: 'all', id: '@all', label: '备注' },
      valid: true,
    })
    const dryRuns = readFileSync(trace, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line) as { argv?: string[] })
      .map((row) => row.argv ?? [])
      .filter((argv) => argv.includes('--dry-run'))
    expect(dryRuns).toHaveLength(2)
    expect(dryRuns.map((argv) => argv[2]).sort()).toEqual([
      'user_im_message_receive_group_all',
      'user_im_message_receive_o2o_all',
    ])
    for (const argv of dryRuns) {
      expect(argv).not.toContain('not-the-marker')
      expect(argv).not.toContain('--group')
      expect(argv).not.toContain('--user')
    }
    // A refused dry-run surfaces as invalid with the failing stream prefix.
    const refusedTrace = join(directory, 'refused.jsonl')
    const refusing = channel(() => settings(), { FAKE_DWS_DRY_RUN_EXIT: '3', FAKE_DWS_TRACE: refusedTrace })
    const outcome = await new DingTalkChannelRuntime(refusing).validate({ kind: 'all', id: '@all' })
    expect(outcome.valid).toBe(false)
    expect(outcome.error).toMatch(/^group_all: dws --dry-run exited 3/)
    expect(
      readFileSync(refusedTrace, 'utf8')
        .split(/\r?\n/)
        .filter((line) => line.includes('--dry-run')),
    ).toHaveLength(2)
  })
})
