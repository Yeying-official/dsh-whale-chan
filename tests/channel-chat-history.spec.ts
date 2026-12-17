import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  CHAT_HISTORY_TIMEOUT_MS,
  ChannelError,
  DingTalkChannel,
  buildChatHistoryArgs,
  parseChatHistoryPayload,
  parseChatHistoryTime,
  recentChatMessages,
} from '../src/channel/index.ts'
import type {
  ChannelLogger,
  ChatHistoryMessage,
  ChatHistoryTarget,
  CommandResult,
  CommandRunner,
  CommandRunOptions,
} from '../src/channel/index.ts'
import { SettingsSchema } from '../src/shared/settings.ts'

function settings(overrides: Record<string, unknown> = {}) {
  return SettingsSchema.parse(overrides)
}

const logger: ChannelLogger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
}
const tempDirs: string[] = []

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
})

function group(conversationId: string): ChatHistoryTarget {
  return { kind: 'group', conversationId }
}

function dm(peer: string, conversationId?: string): ChatHistoryTarget {
  return { kind: 'dm', peer, ...(conversationId === undefined ? {} : { conversationId }) }
}

function baseResult(overrides: Partial<CommandResult> = {}): CommandResult {
  return { code: 0, signal: null, stdout: '', stderr: '', timedOut: false, ...overrides }
}

function scriptedRunner(
  result: Partial<CommandResult> | (() => Promise<CommandResult>),
  calls: { args: string[]; options?: CommandRunOptions }[] = [],
): CommandRunner {
  return {
    async run(args, options) {
      calls.push({ args: [...args], ...(options === undefined ? {} : { options }) })
      if (typeof result === 'function') return await result()
      return baseResult(result)
    },
  }
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

/** Build one local wall-clock createTime and its expected ISO instant. */
function localTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
): { raw: string; iso: string } {
  return {
    raw: `${year}-${pad(month)}-${pad(day)} ${pad(hour)}:${pad(minute)}:${pad(second)}`,
    iso: new Date(year, month - 1, day, hour, minute, second).toISOString(),
  }
}

function rawMessage(
  conversationId: string,
  id: string,
  createTime: unknown,
  text: unknown,
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    conversationId,
    createTime,
    messageId: id,
    messageType: 'text',
    sender: `Sender ${id}`,
    senderId: `sender-${id}`,
    text,
    ...extra,
  }
}

function jsonResult(payload: unknown): Partial<CommandResult> {
  return { stdout: JSON.stringify(payload) }
}

describe('channel chat history command contract', () => {
  it('builds the exact read-only group argv with profile and a wider desc limit', () => {
    expect(buildChatHistoryArgs(group('cid-1'), 5, settings())).toEqual([
      'chat',
      '+chat-messages',
      '--group',
      'cid-1',
      '--limit',
      '50',
      '--order',
      'desc',
      '--no-reactions',
      '--format',
      'json',
    ])
    expect(buildChatHistoryArgs(group('cid-1'), 20, settings({ dws: { profile: 'work' } }))).toEqual([
      'chat',
      '+chat-messages',
      '--group',
      'cid-1',
      '--limit',
      '100',
      '--order',
      'desc',
      '--no-reactions',
      '--format',
      'json',
      '--profile',
      'work',
    ])
  })

  it('builds dm argv with --open-dingtalk-id or --user and never --group', () => {
    const openArgs = buildChatHistoryArgs(dm('open:DO2-fictional-open-id', 'DO2-stored-peer-id'), 5, settings())
    expect(openArgs).toEqual([
      'chat',
      '+chat-messages',
      '--open-dingtalk-id',
      'DO2-fictional-open-id',
      '--limit',
      '50',
      '--order',
      'desc',
      '--no-reactions',
      '--format',
      'json',
    ])
    expect(openArgs).not.toContain('--group')
    expect(openArgs).not.toContain('DO2-stored-peer-id')

    const userArgs = buildChatHistoryArgs(dm('user-123', 'cid-mixed-stored-context'), 3, settings())
    expect(userArgs).toEqual([
      'chat',
      '+chat-messages',
      '--user',
      'user-123',
      '--limit',
      '50',
      '--order',
      'desc',
      '--no-reactions',
      '--format',
      'json',
    ])
    expect(userArgs).not.toContain('--group')
    expect(userArgs).not.toContain('--open-dingtalk-id')
    expect(userArgs).not.toContain('cid-mixed-stored-context')
  })

  it('refuses empty/dash/dm-unusable targets or an out-of-range limit before spawning', async () => {
    const calls: { args: string[] }[] = []
    const runner = scriptedRunner({}, calls)
    const badTargets: unknown[] = [
      group(''),
      group('   '),
      group('-cid'),
      dm(''),
      dm('   '),
      dm('-user'),
      dm('open:'),
      dm('open:-abc'),
      dm('cid-looks-like-a-conversation'),
      { kind: 'other', conversationId: 'cid-1' },
      null,
    ]
    for (const target of badTargets) {
      await expect(
        recentChatMessages(target as ChatHistoryTarget, 5, settings(), { runner }),
        JSON.stringify(target),
      ).rejects.toBeInstanceOf(ChannelError)
      await expect(
        recentChatMessages(target as ChatHistoryTarget, 5, settings(), { runner }),
        JSON.stringify(target),
      ).rejects.toMatchObject({ code: 'invalid-target' })
    }
    for (const limit of [0, -1, 51, 1.5, Number.NaN]) {
      await expect(recentChatMessages(group('cid-1'), limit, settings(), { runner })).rejects.toMatchObject({
        code: 'invalid-target',
      })
    }
    expect(calls).toEqual([])
  })

  it('passes the configured 4s timeout and returns only the caller newest slice', async () => {
    const calls: { args: string[]; options?: CommandRunOptions }[] = []
    const runner = scriptedRunner(jsonResult({ messages: [] }), calls)
    const target = group('cid-1')
    await expect(recentChatMessages(target, 5, settings(), { runner })).resolves.toEqual([])
    expect(calls).toHaveLength(1)
    expect(calls[0]?.args).toEqual(buildChatHistoryArgs(target, 5, settings()))
    expect(calls[0]?.options?.timeoutMs).toBe(CHAT_HISTORY_TIMEOUT_MS)
    expect(CHAT_HISTORY_TIMEOUT_MS).toBe(4_000)
  })
})

describe('channel chat history decoding', () => {
  it('supports local/zoned/epoch times and rejects impossible dates', () => {
    const time = localTime(2026, 12, 16, 13, 41, 40)
    expect(parseChatHistoryTime(time.raw)).toBe(time.iso)
    expect(parseChatHistoryTime(`${time.raw.replace(' ', 'T')}.250`)).toBe(
      new Date(2026, 11, 16, 13, 41, 40, 250).toISOString(),
    )
    expect(parseChatHistoryTime('2026-12-16T05:41:40Z')).toBe('2026-12-16T05:41:40.000Z')
    expect(parseChatHistoryTime('2026-12-16T13:41:40+08:00')).toBe('2026-12-16T05:41:40.000Z')
    const seconds = 1_793_681_720
    const millis = seconds * 1_000
    const expected = new Date(millis).toISOString()
    expect(parseChatHistoryTime(seconds)).toBe(expected)
    expect(parseChatHistoryTime(millis)).toBe(expected)
    expect(parseChatHistoryTime(String(seconds))).toBe(expected)
    expect(parseChatHistoryTime(String(millis))).toBe(expected)
    expect(parseChatHistoryTime(` ${String(seconds)} `)).toBe(expected)
    for (const invalid of [
      undefined,
      null,
      true,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      '',
      'not-a-time',
      '2026-02-31 10:00:00',
      '2026-02-31T10:00:00Z',
      '2026-02-31T10:00:00+08:00',
      '2026-13-01 10:00:00',
      '2026-12-16 25:00:00',
      '2026-12-16 13:41',
      '2026-12-16 13:41:40 not-zone',
      '2026-12-16T10:00:00+25:00',
      '123abc',
    ]) {
      expect(parseChatHistoryTime(invalid), String(invalid)).toBeUndefined()
    }
  })

  it('parses newest-first DWS output into latest 5 ascending with AI flag and duplicates', async () => {
    const cid = 'cid-target'
    const times = Array.from({ length: 8 }, (_, index) => localTime(2026, 12, 16, 10, 0, index))
    // DWS returns newest first: m7 ... m0.
    const messages = times
      .map((time, index) => {
        const id = `m-${index}`
        if (index === 5 || index === 6) {
          return rawMessage(cid, id, time.raw, '重复文本', {
            messageAiSendFlag: 'DWS',
            senderId: 'bot-1',
            sender: '鲸鱼酱',
          })
        }
        return rawMessage(cid, id, time.raw, `消息 ${index}`)
      })
      .reverse()
    const calls: { args: string[]; options?: CommandRunOptions }[] = []
    const runner = scriptedRunner(
      jsonResult({
        messages,
        count: messages.length,
        hasMore: true,
        complete: false,
        partial: false,
        truncated: false,
        failedCount: 0,
        failures: [],
      }),
      calls,
    )

    const result = await recentChatMessages(group(cid), 5, settings(), { runner })
    expect(calls).toHaveLength(1)
    expect(calls[0]?.args).toEqual(buildChatHistoryArgs(group(cid), 5, settings()))
    expect(result).toHaveLength(5)
    // Latest five of m0..m7, oldest → newest.
    expect(result.map((message) => message.id)).toEqual(['m-3', 'm-4', 'm-5', 'm-6', 'm-7'])
    expect(result.map((message) => message.at)).toEqual(times.slice(3).map((time) => time.iso))
    expect(result.every((message) => message.conversationId === cid)).toBe(true)
    expect(result[0]).toEqual({
      id: 'm-3',
      conversationId: cid,
      senderId: 'sender-m-3',
      senderName: 'Sender m-3',
      text: '消息 3',
      at: times[3]!.iso,
      outgoing: false,
    } satisfies ChatHistoryMessage)
    expect(result[2]).toMatchObject({
      id: 'm-5',
      text: '重复文本',
      outgoing: true,
      at: times[5]?.iso,
    })
    expect(result[3]).toMatchObject({ id: 'm-6', text: '重复文本', outgoing: true })
    expect(result[4]).toMatchObject({ id: 'm-7', text: '消息 7', outgoing: false })
    // Duplicate texts are distinct messages and survive; empty AI flags are incoming.
    expect(result.filter((message) => message.text === '重复文本')).toHaveLength(2)
  })

  it('accepts a legal short list, zero messages and complete:false', async () => {
    const cid = 'cid-short'
    const first = localTime(2026, 12, 16, 9, 0, 0)
    const second = localTime(2026, 12, 16, 9, 1, 0)
    const short = await recentChatMessages(group(cid), 5, settings(), {
      runner: scriptedRunner(
        jsonResult({
          messages: [
            rawMessage(cid, 'b', second.raw, '二'),
            rawMessage(cid, 'a', first.raw, '一', { messageAiSendFlag: '' }),
          ],
          complete: false,
          hasMore: true,
          nextPageToken: 'fictional-next-page',
          failedCount: 0,
          failures: [],
        }),
      ),
    })
    expect(short.map((message) => [message.id, message.outgoing])).toEqual([
      ['a', false],
      ['b', false],
    ])
    expect(short.map((message) => message.at)).toEqual([first.iso, second.iso])

    const empty = await recentChatMessages(group(cid), 5, settings(), {
      runner: scriptedRunner(jsonResult({ messages: [], complete: false, failedCount: 0, failures: [] })),
    })
    expect(empty).toEqual([])
  })

  it('keeps DWS desc raw order within one second instead of sorting by message id', async () => {
    const cid = 'cid-ties'
    const time = localTime(2026, 12, 16, 8, 30, 0)
    const result = await recentChatMessages(group(cid), 5, settings(), {
      runner: scriptedRunner(
        jsonResult({
          messages: [
            // Newest first per the DWS desc contract: m-b newest, m-c oldest.
            rawMessage(cid, 'm-b', time.raw, '同样的话'),
            rawMessage(cid, 'm-a', time.raw, '同样的话'),
            rawMessage(cid, 'm-c', time.raw, '同样的话'),
          ],
        }),
      ),
    })
    expect(result.map((message) => message.id)).toEqual(['m-c', 'm-a', 'm-b'])
    expect(result.map((message) => message.text)).toEqual(['同样的话', '同样的话', '同样的话'])
  })

  it('selects the true newest five by raw desc order when same-second messages cross the boundary', async () => {
    const cid = 'cid-same-second'
    const t0 = localTime(2026, 12, 16, 17, 58, 35)
    const t1 = localTime(2026, 12, 16, 17, 28, 39)
    const t2 = localTime(2026, 12, 16, 16, 58, 34)
    const t3 = localTime(2026, 12, 16, 16, 28, 34)
    const result = await recentChatMessages(group(cid), 5, settings(), {
      runner: scriptedRunner(
        jsonResult({
          // Raw desc newest → oldest: ordinal 0 is newest even when ids disagree.
          messages: [
            rawMessage(cid, 'z', t0.raw, '同秒较新 z'),
            rawMessage(cid, 'a', t0.raw, '同秒较旧 a'),
            rawMessage(cid, 'm', t1.raw, '前一条 m'),
            rawMessage(cid, 'y', t2.raw, '较早同秒较新 y'),
            rawMessage(cid, 'b', t2.raw, '较早同秒较旧 b'),
            rawMessage(cid, 'drop-old', t3.raw, '超出最新五条应丢弃'),
          ],
        }),
      ),
    })
    // Oldest → newest with same-second order taken from the raw desc order,
    // never from message id: b then y, and a then z; drop-old is not selected.
    expect(result.map((message) => message.id)).toEqual(['b', 'y', 'm', 'a', 'z'])
    expect(result.map((message) => message.at)).toEqual([t2.iso, t2.iso, t1.iso, t0.iso, t0.iso])
  })

  it('skips legal media/system rows without readable text and still returns the latest five readable', async () => {
    const cid = 'cid-media'
    const t = Array.from({ length: 11 }, (_, index) => localTime(2026, 12, 16, 11, 0, 20 - index))
    const messages = [
      rawMessage(cid, 'r7', t[0]!.raw, '可读 r7'),
      rawMessage(cid, 'media-null', t[1]!.raw, null, { messageType: 'image', sender: { id: 'u-media' } }),
      rawMessage(cid, 'media-empty', t[2]!.raw, '', { messageType: 'file' }),
      rawMessage(cid, 'r6', t[3]!.raw, '可读 r6', {
        sender: { userId: 'u-6', nick: '用户六' },
        senderId: undefined,
      }),
      rawMessage(cid, 'media-blank', t[4]!.raw, '   ', { messageType: 'system' }),
      rawMessage(cid, 'r5', t[5]!.raw, '可读 r5', {
        senderId: undefined,
        sender: undefined,
        messageAiSendFlag: 'DWS',
      }),
      rawMessage(cid, 'r4', t[6]!.raw, '可读 r4'),
      rawMessage(cid, 'r3', t[7]!.raw, '可读 r3'),
      rawMessage(cid, 'r2', t[8]!.raw, '可读 r2 应被最新五条裁掉'),
      rawMessage(cid, 'media-old-null', t[9]!.raw, null, { messageType: 'image' }),
      rawMessage(cid, 'r1', t[10]!.raw, '可读 r1 更早'),
    ]
    const result = await recentChatMessages(group(cid), 5, settings(), {
      runner: scriptedRunner(jsonResult({ messages, hasMore: true, complete: false })),
    })
    expect(result.map((message) => message.id)).toEqual(['r3', 'r4', 'r5', 'r6', 'r7'])
    expect(result.map((message) => message.text)).toEqual(['可读 r3', '可读 r4', '可读 r5', '可读 r6', '可读 r7'])
    expect(result.find((message) => message.id === 'r5')).toMatchObject({ outgoing: true })
    expect(result.find((message) => message.id === 'r6')).toEqual({
      id: 'r6',
      conversationId: cid,
      senderId: 'u-6',
      senderName: '用户六',
      text: '可读 r6',
      at: t[3]!.iso,
      outgoing: false,
    })
    expect(result.map((message) => message.at)).toEqual([t[7]!.iso, t[6]!.iso, t[5]!.iso, t[3]!.iso, t[0]!.iso])

    // A conversation whose returned rows are all legal media/system rows has
    // an empty readable history, not a failed history.
    await expect(
      recentChatMessages(group(cid), 5, settings(), {
        runner: scriptedRunner(
          jsonResult({
            messages: [
              rawMessage(cid, 'm1', t[0]!.raw, null),
              rawMessage(cid, 'm2', t[1]!.raw, ''),
              rawMessage(cid, 'm3', t[2]!.raw, '  '),
            ],
          }),
        ),
      }),
    ).resolves.toEqual([])
  })

  it('decodes sender object/name aliases, epoch times and AI flag true/false values', () => {
    const cid = 'cid-shapes'
    const start = 1_793_681_720
    const messages = [
      rawMessage(cid, 'true-bool', start * 1_000, '布尔 true', {
        senderId: undefined,
        sender: { userId: 'u-true', name: '用户 True' },
        messageAiSendFlag: true,
      }),
      rawMessage(cid, 'dws-string', String(start + 1), '字符串 DWS', {
        senderId: 'u-dws',
        sender: 'DWS 用户',
        messageAiSendFlag: 'DWS',
      }),
      rawMessage(cid, 'false-bool', '2026-12-16T05:41:40Z', '布尔 false', {
        senderId: undefined,
        sender: { openDingTalkId: 'open-2', nickname: '对象昵称' },
        messageAiSendFlag: false,
      }),
      rawMessage(cid, 'string-false', localTime(2026, 12, 16, 12, 0, 0).raw, '字符串 false', {
        senderId: 'u-pure',
        sender: '纯姓名',
        messageAiSendFlag: 'false',
      }),
      rawMessage(cid, 'zero-string', String(start + 2), '字符串 0', {
        senderId: undefined,
        sender: { staffId: 'staff-3', displayName: '显示名' },
        messageAiSendFlag: '0',
      }),
      rawMessage(cid, 'no-string', start + 3, '字符串 NO', {
        senderId: undefined,
        sender: { id: 'u-no', userName: '用户名' },
        messageAiSendFlag: 'NO',
      }),
      rawMessage(cid, 'empty-flag', start + 4, '空字符串旗标', {
        senderId: 'u-empty',
        sender: '空旗标',
        messageAiSendFlag: '',
      }),
    ]
    const parsed = parseChatHistoryPayload({ messages }, group(cid))
    const byId = new Map(parsed.map((message) => [message.id, message]))
    expect(byId.get('true-bool')).toMatchObject({
      senderId: 'u-true',
      senderName: '用户 True',
      outgoing: true,
      at: new Date(start * 1_000).toISOString(),
    })
    expect(byId.get('dws-string')).toMatchObject({
      senderId: 'u-dws',
      senderName: 'DWS 用户',
      outgoing: true,
      at: new Date((start + 1) * 1_000).toISOString(),
    })
    expect(byId.get('false-bool')).toMatchObject({
      senderId: 'open-2',
      senderName: '对象昵称',
      outgoing: false,
      at: '2026-12-16T05:41:40.000Z',
    })
    expect(byId.get('string-false')).toMatchObject({
      senderId: 'u-pure',
      senderName: '纯姓名',
      outgoing: false,
      at: new Date(2026, 11, 16, 12, 0, 0).toISOString(),
    })
    expect(byId.get('zero-string')).toMatchObject({
      senderId: 'staff-3',
      senderName: '显示名',
      outgoing: false,
      at: new Date((start + 2) * 1_000).toISOString(),
    })
    expect(byId.get('no-string')).toMatchObject({
      senderId: 'u-no',
      senderName: '用户名',
      outgoing: false,
      at: new Date((start + 3) * 1_000).toISOString(),
    })
    expect(byId.get('empty-flag')).toMatchObject({ outgoing: false })
  })

  it('accepts a dm response whose actual conversationId differs from the stored target conversationId', async () => {
    const actualCid = 'cidRkV-fictional-actual-dm'
    const storedCid = 'DO2-fictional-stored-peer'
    const messages = [
      rawMessage(actualCid, 'dm-new', '2026-12-16 13:41:40', '单聊最新', {
        messageAiSendFlag: 'DWS',
        senderId: undefined,
        sender: undefined,
      }),
      rawMessage(actualCid, 'dm-old', '2026-12-16 13:40:00', '单聊较早'),
    ]
    const calls: { args: string[]; options?: CommandRunOptions }[] = []
    const runner = scriptedRunner(jsonResult({ messages }), calls)
    const target = dm('open:DO2-fictional-open-id', storedCid)
    const result = await recentChatMessages(target, 5, settings(), { runner })
    expect(calls[0]?.args).toEqual(buildChatHistoryArgs(target, 5, settings()))
    expect(calls[0]?.args).not.toContain('--group')
    expect(result.map((message) => message.id)).toEqual(['dm-old', 'dm-new'])
    expect(result.every((message) => message.conversationId === actualCid)).toBe(true)
    expect(result[1]).toMatchObject({ outgoing: true, text: '单聊最新' })

    // DM rows must all agree on one non-empty returned conversationId.
    for (const bad of [
      [
        rawMessage(actualCid, 'a', '2026-12-16 13:41:40', '一'),
        rawMessage('other-cid', 'b', '2026-12-16 13:40:00', '二'),
      ],
      [
        rawMessage(actualCid, 'a', '2026-12-16 13:41:40', '一'),
        { ...rawMessage(actualCid, 'b', '2026-12-16 13:40:00', '二'), conversationId: '' },
      ],
    ]) {
      await expect(
        recentChatMessages(target, 5, settings(), { runner: scriptedRunner(jsonResult({ messages: bad })) }),
      ).rejects.toMatchObject({ code: 'dws-output' })
    }
  })

  it('fails closed on non-zero exit, timeout, spawn error, runner rejection and non-JSON output', async () => {
    const target = group('cid-fail')
    await expect(
      recentChatMessages(target, 5, settings(), {
        runner: scriptedRunner({ code: 3, stderr: 'conversation not found' }),
      }),
    ).rejects.toMatchObject({ name: 'ChannelError', code: 'dws-failed' })
    await expect(
      recentChatMessages(target, 5, settings(), {
        runner: scriptedRunner({ code: null, timedOut: true }),
      }),
    ).rejects.toMatchObject({ code: 'dws-timeout' })
    await expect(
      recentChatMessages(target, 5, settings(), {
        runner: scriptedRunner({ code: null, error: 'spawn dws ENOENT' }),
      }),
    ).rejects.toMatchObject({ code: 'dws-missing' })
    await expect(
      recentChatMessages(target, 5, settings(), {
        runner: scriptedRunner(async () => {
          throw new Error('runner exploded with token secret')
        }),
      }),
    ).rejects.toMatchObject({ code: 'dws-failed' })
    for (const stdout of ['', 'not json', '{"messages": [', '[]']) {
      await expect(
        recentChatMessages(target, 5, settings(), { runner: scriptedRunner({ stdout }) }),
        stdout,
      ).rejects.toBeInstanceOf(ChannelError)
    }
  })

  it('fails closed on partial/truncated/failed payloads and structurally malformed rows', () => {
    const cid = 'cid-check'
    const target = group(cid)
    const time = localTime(2026, 12, 16, 7, 0, 0).raw
    const valid = rawMessage(cid, 'ok', time, '正常')
    const payloads: unknown[] = [
      null,
      [],
      {},
      { messages: 'not-array' },
      { messages: [null] },
      { messages: ['text'] },
      { messages: [valid], partial: true },
      { messages: [valid], truncated: true },
      { messages: [valid], failedCount: 1 },
      { messages: [valid], failedCount: '0' },
      { messages: [valid], failures: ['conversation failed'] },
      { messages: [valid], failures: {} },
      { messages: [rawMessage('other-cid', 'wrong', time, '别处')] },
      { messages: [rawMessage(cid, '', time, '空 id')] },
      { messages: [rawMessage(cid, '   ', time, '空 id')] },
      { messages: [{ ...valid, messageId: 42 }] },
      { messages: [{ ...valid, text: 42 }] },
      { messages: [{ ...valid, createTime: 'not-a-time' }] },
      { messages: [{ ...valid, createTime: '2026-02-31 10:00:00' }] },
      { messages: [{ ...valid, createTime: '2026-02-31T10:00:00Z' }] },
      { messages: [{ ...valid, createTime: undefined }] },
      { messages: [{ ...valid, senderId: '' }] },
      { messages: [{ ...valid, senderId: undefined }] },
      { messages: [{ ...valid, sender: '' }] },
      { messages: [{ ...valid, sender: undefined }] },
      { messages: [{ ...valid, senderId: 7 }] },
      { messages: [{ ...valid, sender: { nick: '无身份' }, senderId: undefined }] },
      { messages: [{ ...valid, sender: {}, senderId: undefined }] },
      // Legal unreadable rows do not hide corrupt structural fields.
      { messages: [{ ...valid, text: null, createTime: 'not-a-time' }] },
      { messages: [{ ...valid, text: null, messageId: '' }] },
      { messages: [{ ...valid, text: null, conversationId: 'other-cid' }] },
      { messages: [{ ...valid, text: '   ', messageId: '   ' }] },
    ]
    for (const payload of payloads) {
      expect(() => parseChatHistoryPayload(payload, target), JSON.stringify(payload)).toThrowError(ChannelError)
      expect(() => parseChatHistoryPayload(payload, target), JSON.stringify(payload)).toThrowError(
        expect.objectContaining({ code: 'dws-output' }),
      )
    }
    // A valid outgoing message may omit sender fields; incoming may not.
    expect(
      parseChatHistoryPayload(
        { messages: [{ ...valid, messageAiSendFlag: 'DWS', senderId: undefined, sender: undefined }] },
        target,
      ),
    ).toEqual([
      {
        id: 'ok',
        conversationId: cid,
        senderId: '',
        senderName: '',
        text: '正常',
        at: localTime(2026, 12, 16, 7, 0, 0).iso,
        outgoing: true,
      },
    ])
    // Null/missing/blank text alone is a legal skipped row, not a failure.
    for (const text of [null, undefined, '', '   ']) {
      expect(parseChatHistoryPayload({ messages: [{ ...valid, text }] }, target)).toEqual([])
    }
  })

  it('rejects a payload with any malformed row even beyond the caller window', async () => {
    const cid = 'cid-deep'
    const messages = Array.from({ length: 20 }, (_, index) =>
      rawMessage(cid, `m-${index}`, localTime(2026, 12, 16, 6, 0, index).raw, `消息 ${index}`),
    )
    // The bad older row sits below the newest five the caller keeps.
    messages[19] = {
      ...rawMessage(cid, 'm-19', localTime(2026, 12, 16, 6, 0, 19).raw, '坏时间行', { text: null }),
      createTime: 'not-a-time',
    }
    await expect(
      recentChatMessages(group(cid), 5, settings(), { runner: scriptedRunner(jsonResult({ messages })) }),
    ).rejects.toMatchObject({ code: 'dws-output' })
  })
})

describe('DingTalkChannel.recentMessages facade', () => {
  it('delegates through the channel runner and returns the target history', async () => {
    const cid = 'cid-facade'
    const time = localTime(2026, 12, 16, 14, 0, 0)
    const payload = {
      messages: [rawMessage(cid, 'facade-1', time.raw, '来自 DWS 的真实历史')],
      complete: false,
      failedCount: 0,
      failures: [],
    }
    const dir = mkdtempSync(join(tmpdir(), 'whale-chan-chat-history-'))
    tempDirs.push(dir)
    const script = join(dir, 'fake-dws.mjs')
    writeFileSync(script, `process.stdout.write(${JSON.stringify(JSON.stringify(payload))})\n`, 'utf8')
    const channel = new DingTalkChannel({
      settingsProvider: () => settings({ dws: { profile: 'facade-profile' } }),
      logger,
      command: process.execPath,
      baseArgs: [script],
      env: process.env,
    })
    const messages = await channel.recentMessages(group(cid), 5)
    expect(messages).toEqual([
      {
        id: 'facade-1',
        conversationId: cid,
        senderId: 'sender-facade-1',
        senderName: 'Sender facade-1',
        text: '来自 DWS 的真实历史',
        at: time.iso,
        outgoing: false,
      },
    ])
  })
})
