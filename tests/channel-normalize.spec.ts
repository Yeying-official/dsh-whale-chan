import { describe, expect, it } from 'vitest'
import type { InboundMessage } from '../src/core/model.ts'
import { normalizeEvent, summarizeRawEvent, toConversationType, toIsoTime } from '../src/channel/normalize.ts'
import type { DwsTarget } from '../src/channel/types.ts'

const ownerUserId = 'u-owner'
const atMe: DwsTarget = { kind: 'at-me', id: 'at-me', mentionOnly: true, enabled: true }
const groupTarget: DwsTarget = { kind: 'group', id: 'cid-1', mentionOnly: true, enabled: true }
const dmTarget: DwsTarget = { kind: 'dm', id: 'u-peer', mentionOnly: true, enabled: true }
const now = () => new Date('2026-11-03T00:00:00.000Z')

function normalize(raw: unknown, target: DwsTarget = atMe, extra: Record<string, unknown> = {}) {
  return normalizeEvent(raw, { ownerUserId, target, now, ...extra })
}

function asMessage(result: ReturnType<typeof normalize>): InboundMessage {
  if ('skip' in result) throw new Error(`expected a message, got skip=${result.skip}`)
  return result
}

function skipOf(result: ReturnType<typeof normalize>): string {
  if (!('skip' in result)) throw new Error('expected a skip')
  return result.skip
}

const atEvent = {
  eventType: 'user_im_message_receive_at',
  msgId: 'msg-1',
  conversationId: 'cid-1',
  conversationType: 'group',
  conversationTitle: 'AI工程师孵化中心',
  senderStaffId: 'u-alice',
  senderNick: 'Alice',
  text: '@鲸鱼酱 帮我看看',
  createAt: 1_760_000_000_000,
  atUsers: ['u-owner'],
}

describe('normalizeEvent: kinds and addressing', () => {
  it('turns an at-me event into a group-thread message addressed to the owner', () => {
    const message = asMessage(normalize(atEvent))
    expect(message.kind).toBe('at-me')
    expect(message.targetId).toBe('at-me')
    expect(message.id).toBe('msg-1')
    expect(message.threadKey).toBe('group:cid-1')
    expect(message.conversationType).toBe('group')
    expect(message.title).toBe('AI工程师孵化中心')
    expect(message.addressed).toBe(true)
    expect(message.sender).toEqual({ userId: 'u-alice', nick: 'Alice' })
    expect(message.text).toBe('@鲸鱼酱 帮我看看')
    expect(message.at).toBe('2025-10-09T08:53:20.000Z')
    expect(message.receivedAt).toBe('2026-11-03T00:00:00.000Z')
  })

  it('marks an unmentioned group message as not addressed and keeps it for the decision layer', () => {
    const result = normalize({ ...atEvent, msgId: 'msg-2', text: '大家好', atUsers: ['u-other'] }, groupTarget)
    const message = asMessage(result)
    expect(message.kind).toBe('group')
    expect(message.addressed).toBe(false)
  })

  it('treats a literal @我 in a group text as addressed when the owner nick is known', () => {
    const message = asMessage(
      normalize({ ...atEvent, text: '@我 帮忙看一下', atUsers: [] }, groupTarget, { ownerNick: '鲸鱼酱' }),
    )
    expect(message.addressed).toBe(true)
  })

  it('keeps structured atUsers as mentions and still addresses by text', () => {
    const message = asMessage(
      normalize({ ...atEvent, text: '@鲸鱼酱 帮我', atUsers: [{ userId: 'u-owner', name: '主人' }] }, groupTarget, {
        ownerNick: '鲸鱼酱',
      }),
    )
    expect(message.addressed).toBe(true)
    expect(message.mentions).toContain('u-owner')
  })

  it('always addresses a one-to-one message and keys its thread by peer', () => {
    const message = asMessage(
      normalize(
        {
          msgId: 'dm-1',
          conversationType: 'direct',
          senderStaffId: 'u-peer',
          senderNick: '张三',
          text: '在吗',
          createTime: '2026-11-02T10:00:00.000Z',
        },
        dmTarget,
      ),
    )
    expect(message.kind).toBe('dm')
    expect(message.conversationType).toBe('direct')
    expect(message.conversationId).toBe('u-peer')
    expect(message.threadKey).toBe('dm:u-peer')
    expect(message.addressed).toBe(true)
    expect(message.at).toBe('2026-11-02T10:00:00.000Z')
  })

  it('maps the DingTalk numeric conversation type onto the two domain values', () => {
    expect(toConversationType('1')).toBe('direct')
    expect(toConversationType('2')).toBe('group')
    expect(toConversationType('p2p')).toBe('direct')
    expect(toConversationType('mystery')).toBeUndefined()
    expect(toConversationType(undefined)).toBeUndefined()
  })
})

describe('normalizeEvent: skips', () => {
  it('skips a message written by the authorized account itself', () => {
    const result = normalize({ ...atEvent, senderStaffId: ownerUserId, text: 'echo' })
    expect(skipOf(result)).toBe('self')
  })

  it('skips an @所有人 broadcast when ignoreBroadcast is on', () => {
    const result = normalize({ ...atEvent, text: '@所有人 十点开会', atUsers: ['@all'] }, groupTarget)
    expect(skipOf(result)).toBe('broadcast')
  })

  it('keeps a broadcast when ignoreBroadcast is off', () => {
    const message = asMessage(
      normalize({ ...atEvent, text: '@所有人 十点开会', atUsers: ['@all'] }, groupTarget, {
        ignoreBroadcast: false,
      }),
    )
    expect(message.addressed).toBe(false)
    expect(message.mentions).toEqual(['@all', '所有人'])
  })

  it('keeps a broadcast that also mentions the owner directly', () => {
    const message = asMessage(
      normalize({ ...atEvent, text: '@所有人 @鲸鱼酱 你看', atUsers: ['@all', 'u-owner'] }, groupTarget, {
        ownerNick: '鲸鱼酱',
      }),
    )
    expect(message.addressed).toBe(true)
  })

  it('skips an empty text without media', () => {
    const result = normalize({ ...atEvent, text: '   ' }, groupTarget)
    expect(skipOf(result)).toBe('empty')
  })

  it('skips a media-only message as unsupported', () => {
    const result = normalize({ ...atEvent, msgtype: 'picture', text: undefined }, groupTarget)
    expect(result).toMatchObject({ skip: 'unsupported', detail: 'media-only' })
  })

  it('rejects a line without a stable message id', () => {
    const { msgId: _drop, ...raw } = atEvent
    expect(skipOf(normalize(raw))).toBe('malformed')
  })

  it('rejects a group line without a conversation id', () => {
    const raw = { ...atEvent, conversationId: undefined, openConversationId: undefined }
    expect(skipOf(normalize(raw, groupTarget))).toBe('malformed')
  })

  it('rejects a non-object line', () => {
    expect(skipOf(normalize('not-json'))).toBe('malformed')
    expect(skipOf(normalize([]))).toBe('malformed')
  })

  it('skips recall and system events as unsupported', () => {
    expect(skipOf(normalize({ ...atEvent, msgtype: 'revoke' }))).toBe('unsupported')
    expect(skipOf(normalize({ ...atEvent, eventType: 'system', msgId: 's-1' }))).toBe('unsupported')
  })
})

describe('normalizeEvent: the owner talking to themselves', () => {
  const selfDmTarget: DwsTarget = { kind: 'dm', id: ownerUserId, mentionOnly: true, enabled: true }
  const selfNick = '鲸鱼酱'
  // The real one-to-one flatten carries only the sender's open id.
  const selfDmEvent = {
    eventType: 'user_im_message_receive_direct',
    message_id: 'dm-self-1',
    conversation_type: 'direct',
    sender_open_dingtalk_id: ownerUserId,
    sender: selfNick,
    content: '帮我记一下：明天十点开会',
    create_time: '2026-11-02T10:00:00.000Z',
  }

  it('accepts a message the owner sends to themselves through the self dm target', () => {
    const message = asMessage(normalize(selfDmEvent, selfDmTarget, { ownerNick: selfNick }))
    expect(message.kind).toBe('dm')
    expect(message.targetId).toBe(ownerUserId)
    expect(message.sender).toEqual({ userId: ownerUserId, openDingTalkId: ownerUserId, nick: selfNick })
    expect(message.threadKey).toBe('dm:u-owner')
    expect(message.addressed).toBe(true)
  })

  it('still skips the same event on any other dm target', () => {
    expect(skipOf(normalize(selfDmEvent, dmTarget, { ownerNick: selfNick }))).toBe('self')
  })

  it('still skips the owner on at-me and group targets', () => {
    const selfGroupEvent = {
      ...atEvent,
      senderStaffId: ownerUserId,
      senderNick: selfNick,
      text: '@鲸鱼酱 自己发在群里',
    }
    expect(skipOf(normalize(selfGroupEvent, atMe, { ownerNick: selfNick }))).toBe('self')
    expect(skipOf(normalize(selfGroupEvent, groupTarget, { ownerNick: selfNick }))).toBe('self')
  })

  it('never treats a dm target as the self conversation when the owner id is empty', () => {
    const target: DwsTarget = { kind: 'dm', id: '  ', mentionOnly: true, enabled: true }
    const result = normalize({ ...selfDmEvent, sender_open_dingtalk_id: 'u-peer' }, target, {
      ownerUserId: '',
      ownerNick: selfNick,
    })
    expect(skipOf(result)).toBe('self')
  })

  it('compares the dm target id with the owner id after trimming', () => {
    const target: DwsTarget = { kind: 'dm', id: '  u-owner  ', mentionOnly: true, enabled: true }
    const message = asMessage(normalize(selfDmEvent, target, { ownerUserId: ' u-owner ', ownerNick: selfNick }))
    expect(message.threadKey).toBe('dm:u-owner')
  })

  it('keeps filtering an open-id self target because the owner open id is unknown', () => {
    const target: DwsTarget = { kind: 'dm', id: `open:${ownerUserId}`, mentionOnly: true, enabled: true }
    const result = normalize(selfDmEvent, target, { ownerNick: selfNick })
    expect(skipOf(result)).toBe('self')
  })
})

describe('normalizeEvent: field aliases', () => {
  it('accepts snake_case keys and a nested content object', () => {
    const message = asMessage(
      normalize({
        message_id: 'alias-1',
        openConversationId: 'cid-alias',
        conversation_type: '2',
        senderId: 'u-bob',
        senderName: 'Bob',
        content: { text: 'hello via content' },
        timestamp: '1760000000000',
        mentions: ['u-owner'],
      }),
    )
    expect(message.id).toBe('alias-1')
    expect(message.conversationId).toBe('cid-alias')
    expect(message.conversationType).toBe('group')
    expect(message.sender).toEqual({ userId: 'u-bob', nick: 'Bob' })
    expect(message.text).toBe('hello via content')
    expect(message.at).toBe('2025-10-09T08:53:20.000Z')
  })

  it('reads a text object carried under text.content', () => {
    const message = asMessage(normalize({ ...atEvent, text: { content: 'nested text' } }))
    expect(message.text).toBe('nested text')
  })

  it('truncates an oversized body to the configured ceiling', () => {
    const message = asMessage(
      normalize({ ...atEvent, text: 'x'.repeat(40), msgId: 'long-1' }, atMe, { maxTextChars: 10 }),
    )
    expect(message.text).toHaveLength(10)
  })

  it('parses epoch seconds, epoch milliseconds and ISO dates', () => {
    expect(toIsoTime(1_760_000_000)).toBe('2025-10-09T08:53:20.000Z')
    expect(toIsoTime(1_760_000_000_000)).toBe('2025-10-09T08:53:20.000Z')
    expect(toIsoTime('2026-01-01T00:00:00.000Z')).toBe('2026-01-01T00:00:00.000Z')
    expect(toIsoTime('not-a-date')).toBeUndefined()
  })
})

describe('summarizeRawEvent', () => {
  it('lists unknown field names but never their values', () => {
    const summary = summarizeRawEvent({
      ...atEvent,
      secretPayload: 'very sensitive body',
      senderStaffId: 'u-alice',
    })
    const serialized = JSON.stringify(summary.fields)
    expect(summary.keys).toContain('secretPayload')
    expect(serialized).not.toContain('very sensitive body')
    expect(serialized).not.toContain('u-alice')
    expect(serialized).not.toContain('msg-1')
    // Structural fields are still visible for debugging.
    expect(summary.fields.eventType).toBe('user_im_message_receive_at')
    expect(summary.fields.conversationType).toBe('group')
  })

  it('truncates and redacts the whitelisted values it does keep', () => {
    const summary = summarizeRawEvent({ ...atEvent, title: `token=abc123 ${'z'.repeat(300)}` }, 40)
    expect(summary.fields.title).not.toContain('abc123')
    expect((summary.fields.title ?? '').length).toBeLessThanOrEqual(40)
  })
})

describe('WS22 normalizeEvent: all-conversations streams', () => {
  const allTarget: DwsTarget = { kind: 'all', id: '@all', label: '全部会话', mentionOnly: true, enabled: true }

  /** The flattened shape documented for the all-group event key. */
  const allGroupEvent = {
    type: 'user_im_message_receive_group_all',
    event_id: 'evt-all-g-1',
    message_id: 'm-all-g-1',
    conversation_id: 'cid-all-1',
    sender_open_dingtalk_id: 'od-bob',
    sender: 'Bob',
    content: '大家好',
    event_time: 1793685857502,
    timestamp: 1793685857502,
    subscribe_id: 'sub-1',
  }

  /** The flattened one-to-one shape: no conversation_id and no staff id. */
  const allDmEvent = {
    type: 'user_im_message_receive_o2o_all',
    event_id: 'evt-all-d-1',
    message_id: 'm-all-d-1',
    sender_open_dingtalk_id: 'od-peer',
    sender: 'Alice',
    content: '在吗',
    event_time: 1793685857502,
    timestamp: 1793685857502,
    subscribe_id: 'sub-2',
  }

  it('normalizes an all-group event to a concrete group message sourced from @all', () => {
    const message = asMessage(normalize(allGroupEvent, allTarget, { ownerNick: '鲸鱼酱' }))
    expect(message).toMatchObject({
      id: 'm-all-g-1',
      targetId: '@all',
      kind: 'group',
      conversationType: 'group',
      conversationId: 'cid-all-1',
      threadKey: 'group:cid-all-1',
      text: '大家好',
      addressed: false,
    })
    expect(message.sender).toEqual({ userId: 'od-bob', openDingTalkId: 'od-bob', nick: 'Bob' })
    // The all row's label names the mode, never a conversation: no synthetic title.
    expect(message.title).toBeUndefined()
    expect(JSON.stringify(message)).not.toContain('全部会话')
  })

  it('normalizes an all-dm event to a concrete direct message keyed by its peer', () => {
    const message = asMessage(normalize(allDmEvent, allTarget, { ownerNick: '鲸鱼酱' }))
    expect(message).toMatchObject({
      id: 'm-all-d-1',
      targetId: '@all',
      kind: 'dm',
      conversationType: 'direct',
      conversationId: 'od-peer',
      threadKey: 'dm:od-peer',
      addressed: true,
      text: '在吗',
    })
    expect(message.sender).toEqual({ userId: 'od-peer', openDingTalkId: 'od-peer', nick: 'Alice' })
    expect(message.title).toBeUndefined()
  })

  it('addresses all-group messages only by owner nick or @我 in the text', () => {
    const nickEvent = { ...allGroupEvent, content: '@鲸鱼酱 请看下' }
    expect(asMessage(normalize(nickEvent, allTarget, { ownerNick: '鲸鱼酱' })).addressed).toBe(true)
    expect(asMessage(normalize(nickEvent, allTarget)).addressed).toBe(false)
    expect(
      asMessage(normalize({ ...allGroupEvent, content: '@我 看一下' }, allTarget, { ownerNick: '鲸鱼酱' })).addressed,
    ).toBe(true)
    // A literal @我 without a known owner nick is not proof of addressing.
    expect(asMessage(normalize({ ...allGroupEvent, content: '@我 看一下' }, allTarget)).addressed).toBe(false)
    expect(
      asMessage(normalize({ ...allGroupEvent, content: '@其他人 看一下' }, allTarget, { ownerNick: '鲸鱼酱' }))
        .addressed,
    ).toBe(false)
  })

  it('keeps every all-dm message addressed regardless of its text', () => {
    for (const content of ['在吗', '没有点名', '@所有人 通知']) {
      const message = asMessage(normalize({ ...allDmEvent, content }, allTarget, { ownerNick: '鲸鱼酱' }))
      expect(message.addressed, content).toBe(true)
    }
  })

  it('treats the owner own message on the all-dm stream as self-chat input while the all-group stream still filters self', () => {
    const ownDm = { ...allDmEvent, sender_open_dingtalk_id: ownerUserId, sender: '鲸鱼酱', content: '我自己发的' }
    // WS22-fix1: the full one-to-one stream inherits the self-chat allowance,
    // whether the owner is recognized by the equal id or by the nickname.
    const accepted = asMessage(normalize(ownDm, allTarget, { ownerNick: '鲸鱼酱' }))
    expect(accepted).toMatchObject({
      kind: 'dm',
      targetId: '@all',
      threadKey: `dm:${ownerUserId}`,
      conversationType: 'direct',
      addressed: true,
      text: '我自己发的',
    })
    expect(accepted.sender).toEqual({ userId: ownerUserId, openDingTalkId: ownerUserId, nick: '鲸鱼酱' })
    // The full group stream keeps the anti-loop self filter.
    const ownGroup = { ...allGroupEvent, sender_open_dingtalk_id: ownerUserId, sender: '鲸鱼酱', content: '@鲸鱼酱 hi' }
    expect(normalize(ownGroup, allTarget, { ownerNick: '鲸鱼酱' })).toEqual({ skip: 'self', detail: 'sender-is-owner' })
    // The ordinary explicit dm self row and explicit open:/group targets are unchanged.
    const explicitSelf: DwsTarget = { kind: 'dm', id: ownerUserId, mentionOnly: false, enabled: true }
    expect(asMessage(normalize(ownDm, explicitSelf, { ownerNick: '鲸鱼酱' }))).toMatchObject({
      kind: 'dm',
      targetId: ownerUserId,
      threadKey: `dm:${ownerUserId}`,
    })
    expect(normalize(ownGroup, groupTarget, { ownerNick: '鲸鱼酱' })).toEqual({
      skip: 'self',
      detail: 'sender-is-owner',
    })
    const explicitPeer: DwsTarget = { kind: 'dm', id: 'some-peer', mentionOnly: false, enabled: true }
    expect(normalize(ownDm, explicitPeer, { ownerNick: '鲸鱼酱' })).toEqual({ skip: 'self', detail: 'sender-is-owner' })
    const explicitOpen: DwsTarget = { kind: 'dm', id: `open:${ownerUserId}`, mentionOnly: false, enabled: true }
    expect(normalize(ownDm, explicitOpen, { ownerNick: '鲸鱼酱' })).toEqual({ skip: 'self', detail: 'sender-is-owner' })
    // A different peer is an ordinary inbound message, never a self conversation.
    const message = asMessage(normalize(allDmEvent, allTarget, { ownerNick: '鲸鱼酱' }))
    expect(message.threadKey).toBe('dm:od-peer')
  })

  it('decodes the stream from the raw type alone, without a supervisor context', () => {
    expect(asMessage(normalize({ ...allGroupEvent, type: 'user_im_message_receive_group_all' }, allTarget)).kind).toBe(
      'group',
    )
    expect(asMessage(normalize({ ...allDmEvent, type: 'user_im_message_receive_o2o_all' }, allTarget)).kind).toBe('dm')
    // The inverse cross-check: a raw dm-all event is a direct message even when it carries a conversation id.
    const withCid = asMessage(
      normalize({ ...allDmEvent, type: 'user_im_message_receive_o2o_all', conversation_id: 'cid-any' }, allTarget),
    )
    expect(withCid.kind).toBe('dm')
    expect(withCid.threadKey.startsWith('dm:')).toBe(true)
  })

  it('falls back to the context stream when the raw line carries no recognized all type', () => {
    const { type: _drop, ...untyped } = allGroupEvent
    expect(asMessage(normalize(untyped, allTarget, { stream: 'group' }))).toMatchObject({
      kind: 'group',
      threadKey: 'group:cid-all-1',
    })
    const { type: _dropDm, ...untypedDm } = allDmEvent
    expect(asMessage(normalize(untypedDm, allTarget, { stream: 'dm' }))).toMatchObject({
      kind: 'dm',
      threadKey: 'dm:od-peer',
    })
    // A matching stream hint and raw type agree.
    expect(asMessage(normalize(allGroupEvent, allTarget, { stream: 'group' })).kind).toBe('group')
    expect(asMessage(normalize(allDmEvent, allTarget, { stream: 'dm' })).kind).toBe('dm')
  })

  it('rejects a stream mismatch or an unknowable stream as malformed', () => {
    expect(normalize(allGroupEvent, allTarget, { stream: 'dm' })).toEqual({
      skip: 'malformed',
      detail: 'stream-mismatch',
    })
    expect(normalize(allDmEvent, allTarget, { stream: 'group' })).toEqual({
      skip: 'malformed',
      detail: 'stream-mismatch',
    })
    const { type: _dropGroup, ...noType } = allGroupEvent
    expect(normalize(noType, allTarget)).toEqual({ skip: 'malformed', detail: 'unknown-stream' })
    const { type: _dropDm, ...noTypeDm } = allDmEvent
    expect(normalize(noTypeDm, allTarget)).toEqual({ skip: 'malformed', detail: 'unknown-stream' })
    expect(normalize({ ...allGroupEvent, type: 'something_else' }, allTarget)).toEqual({
      skip: 'malformed',
      detail: 'unknown-stream',
    })
  })

  it('never interprets the raw type for a plain target', () => {
    const plainGroup: DwsTarget = { kind: 'group', id: 'cid-plain', label: '普通群', mentionOnly: true, enabled: true }
    const message = asMessage(
      normalize(
        {
          type: 'user_im_message_receive_o2o_all',
          message_id: 'plain-1',
          conversation_id: 'cid-plain',
          sender_staff_id: 'u-bob',
          sender: 'Bob',
          content: 'hello',
        },
        plainGroup,
      ),
    )
    // Even with an all-dm type and a mismatched context hint, a plain target keeps its old path.
    expect(message).toMatchObject({
      kind: 'group',
      targetId: 'cid-plain',
      conversationType: 'group',
      threadKey: 'group:cid-plain',
      title: '普通群',
    })
  })

  it('keeps raw titles for all events but never uses the all label as a fallback', () => {
    const groupWithTitle = asMessage(normalize({ ...allGroupEvent, groupName: '真实群名' }, allTarget))
    expect(groupWithTitle.title).toBe('真实群名')
    const dmWithTitle = asMessage(normalize({ ...allDmEvent, title: '会话标题' }, allTarget))
    expect(dmWithTitle.title).toBe('会话标题')
    expect(asMessage(normalize(allDmEvent, allTarget)).title).toBeUndefined()
  })

  it('keeps broadcast, media, empty and unsupported rules on the all streams', () => {
    expect(normalize({ ...allGroupEvent, content: '@所有人 十点开会' }, allTarget)).toEqual({
      skip: 'broadcast',
      detail: 'broadcast-mention',
    })
    expect(
      asMessage(normalize({ ...allDmEvent, content: '@所有人 十点开会' }, allTarget, { ignoreBroadcast: false }))
        .addressed,
    ).toBe(true)
    expect(normalize({ ...allGroupEvent, content: '   ' }, allTarget)).toEqual({ skip: 'empty', detail: 'empty-text' })
    expect(normalize({ ...allGroupEvent, content: undefined, msgtype: 'picture' }, allTarget)).toEqual({
      skip: 'unsupported',
      detail: 'media-only',
    })
    expect(skipOf(normalize({ ...allGroupEvent, msgtype: 'revoke' }, allTarget))).toBe('unsupported')
    expect(skipOf(normalize({ ...allGroupEvent, message_id: undefined, event_id: undefined }, allTarget))).toBe(
      'malformed',
    )
  })
})

describe('WS22 normalizeEvent: self-filter depends on owner id equality or the nickname fallback', () => {
  const allTarget: DwsTarget = { kind: 'all', id: '@all', mentionOnly: true, enabled: true }
  const ownerStaff = 'u-owner-staff'
  const ownerOpen = 'od-owner-open'
  const ownerName = '主人昵称'
  const ownDm = {
    type: 'user_im_message_receive_o2o_all',
    event_id: 'evt-self-open-1',
    message_id: 'm-self-open-1',
    sender_open_dingtalk_id: ownerOpen,
    sender: ownerName,
    content: '我自己发的单聊',
    event_time: 1793685857502,
  }
  const ownGroup = {
    type: 'user_im_message_receive_group_all',
    event_id: 'evt-self-open-2',
    message_id: 'm-self-open-2',
    conversation_id: 'cid-self-1',
    sender_open_dingtalk_id: ownerOpen,
    sender: ownerName,
    content: '我自己在群里发的',
    event_time: 1793685857502,
  }

  it('does not filter by id when ownerUserId is a staff id and the event only carries a different open id (no ownerNick)', () => {
    // This locks the namespace boundary: selfById compares ownerUserId with the
    // event sender id / open id, so different namespaces do not match. The
    // message enters normalization (here as an unaddressed all-group message).
    const dm = asMessage(normalize(ownDm, allTarget, { ownerUserId: ownerStaff, stream: 'dm' }))
    expect(dm.kind).toBe('dm')
    expect(dm.sender.userId).toBe(ownerOpen)
    expect(dm.sender.openDingTalkId).toBe(ownerOpen)
    expect(dm.targetId).toBe('@all')
    const group = asMessage(normalize(ownGroup, allTarget, { ownerUserId: ownerStaff, stream: 'group' }))
    expect(group.kind).toBe('group')
    expect(group.addressed).toBe(false)
    expect(group.targetId).toBe('@all')
  })

  it('uses the nickname fallback to recognize self-chat on all-dm, still filters all-group, and needs a match to recognize the owner at all', () => {
    // A matching ownerNick recognizes the owner on the all-dm stream: the message
    // is accepted as self-chat input (not skipped), keyed by the delivered open id.
    const acceptedDm = asMessage(
      normalize(ownDm, allTarget, { ownerUserId: ownerStaff, ownerNick: ownerName, stream: 'dm' }),
    )
    expect(acceptedDm).toMatchObject({
      id: 'm-self-open-1',
      kind: 'dm',
      targetId: '@all',
      threadKey: `dm:${ownerOpen}`,
      conversationType: 'direct',
      addressed: true,
      text: '我自己发的单聊',
    })
    expect(acceptedDm.sender).toEqual({ userId: ownerOpen, openDingTalkId: ownerOpen, nick: ownerName })
    // On the full group stream the same ownerNick only makes the message self:
    // it is still filtered and never treated as addressed input.
    expect(normalize(ownGroup, allTarget, { ownerUserId: ownerStaff, ownerNick: ownerName, stream: 'group' })).toEqual({
      skip: 'self',
      detail: 'sender-is-owner',
    })
    // A different nickname is not recognized as the owner (strict equality):
    // the all-dm message then enters as an ordinary DM from that open id.
    expect(
      asMessage(normalize(ownDm, allTarget, { ownerUserId: ownerStaff, ownerNick: '别的名字', stream: 'dm' })).id,
    ).toBe('m-self-open-1')
    // Equal ownerUserId/sender open id accepts on all-dm...
    expect(asMessage(normalize(ownDm, allTarget, { ownerUserId: ownerOpen, stream: 'dm' }))).toMatchObject({
      kind: 'dm',
      targetId: '@all',
      threadKey: `dm:${ownerOpen}`,
      text: '我自己发的单聊',
    })
    // ...while the all-group stream still filters self by the equal id.
    expect(normalize(ownGroup, allTarget, { ownerUserId: ownerOpen, stream: 'group' })).toEqual({
      skip: 'self',
      detail: 'sender-is-owner',
    })
  })
})
