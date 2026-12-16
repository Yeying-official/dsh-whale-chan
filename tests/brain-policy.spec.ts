import { describe, expect, it } from 'vitest'
import {
  approvalModeFor,
  earlyGateForGroup,
  findTargetRow,
  gateReply,
  isQuietHour,
  targetLookupOf,
  type TargetLookup,
} from '../src/brain/policy.ts'
import type { GateInput } from '../src/brain/types.ts'
import type { Settings } from '../src/shared/settings.ts'
import { makeGateInput, makeSettings, makeTarget, localTime, settingsWithTarget } from './fixtures/brain.ts'

describe('gateReply', () => {
  it('allows an automatic reply to an ordinary direct message', () => {
    expect(gateReply(makeGateInput())).toEqual({ act: true, mode: 'auto', reason: 'allowed' })
  })

  it('turns everything off when monitoring is disabled or paused', () => {
    expect(gateReply(makeGateInput({ settings: settingsWithTarget({ monitor: { enabled: false } }) }))).toEqual({
      act: false,
      reason: 'monitor_disabled',
    })
    // A hard stop outranks the target's own mode.
    const paused = settingsWithTarget({ monitor: { paused: true } }, { replyMode: 'off' })
    expect(gateReply(makeGateInput({ settings: paused }))).toEqual({ act: false, reason: 'monitor_paused' })
  })

  it('refuses a conversation that is not a configured target', () => {
    const settings = settingsWithTarget()
    expect(gateReply(makeGateInput({ settings, thread: { targetId: 'other-target' } }))).toEqual({
      act: false,
      reason: 'target_missing',
    })
    const disabled = settingsWithTarget({}, { enabled: false })
    expect(gateReply(makeGateInput({ settings: disabled }))).toEqual({ act: false, reason: 'target_disabled' })
  })

  it('lets a target force off or review, never loosen an off', () => {
    expect(gateReply(makeGateInput({ settings: settingsWithTarget({}, { replyMode: 'off' }) }))).toEqual({
      act: false,
      reason: 'target_off',
    })
    expect(gateReply(makeGateInput({ settings: settingsWithTarget({}, { replyMode: 'review' }) }))).toEqual({
      act: true,
      mode: 'review',
      reason: 'target_review',
    })
  })

  it('honours the sender allow list and block list by user id', () => {
    const blocked = settingsWithTarget({ reply: { blockedSenders: ['user-1'] } })
    expect(gateReply(makeGateInput({ settings: blocked }))).toEqual({ act: false, reason: 'sender_blocked' })

    const allowedOther = settingsWithTarget({ reply: { allowedSenders: ['user-2'] } })
    expect(gateReply(makeGateInput({ settings: allowedOther }))).toEqual({
      act: false,
      reason: 'sender_not_allowed',
    })

    const allowed = settingsWithTarget({ reply: { allowedSenders: [' user-1 '] } })
    expect(gateReply(makeGateInput({ settings: allowed }))).toEqual({ act: true, mode: 'auto', reason: 'allowed' })
  })

  it('never authorizes by display name, so a rename cannot borrow an identity', () => {
    // The same display name as the allow-listed person, but a different user id.
    const allowed = settingsWithTarget({ reply: { allowedSenders: ['user-1'] } })
    const impostor = makeGateInput({
      settings: allowed,
      message: { senderId: 'user-9', senderName: '小明' },
    })
    expect(gateReply(impostor)).toEqual({ act: false, reason: 'sender_not_allowed' })

    // A name in the block list is not an id either: it matches nobody.
    const blockedByName = settingsWithTarget({ reply: { blockedSenders: ['小明'] } })
    expect(gateReply(makeGateInput({ settings: blockedByName }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
  })

  it('requires a mention in groups unless the owner turned that off', () => {
    const settings = settingsWithTarget()
    const unaddressed = makeGateInput({ settings, message: { kind: 'group', conversationType: 'group' } })
    expect(gateReply(unaddressed)).toEqual({ act: false, reason: 'not_addressed' })

    const addressed = makeGateInput({
      settings,
      message: { kind: 'group', conversationType: 'group', addressed: true },
    })
    expect(gateReply(addressed)).toEqual({ act: true, mode: 'auto', reason: 'allowed' })

    const lenient = settingsWithTarget({ reply: { requireMentionInGroups: false } }, { mentionOnly: false })
    expect(
      gateReply(makeGateInput({ settings: lenient, message: { kind: 'group', conversationType: 'group' } })),
    ).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
  })

  it('ignores broadcasts unless the owner accepts them', () => {
    expect(gateReply(makeGateInput({ message: { broadcast: true } }))).toEqual({ act: false, reason: 'broadcast' })
    const lenient = settingsWithTarget({ reply: { ignoreBroadcast: false } })
    expect(gateReply(makeGateInput({ settings: lenient, message: { broadcast: true } }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
  })

  it('downgrades to review inside a same-day quiet window', () => {
    const settings = settingsWithTarget({
      monitor: { quietHours: { enabled: true, start: '12:00', end: '14:00' } },
    })
    expect(gateReply(makeGateInput({ settings, now: localTime(13) }))).toEqual({
      act: true,
      mode: 'review',
      reason: 'quiet_hours',
    })
    expect(gateReply(makeGateInput({ settings, now: localTime(15) }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
  })

  it('downgrades to review across midnight', () => {
    const settings = settingsWithTarget({
      monitor: { quietHours: { enabled: true, start: '22:00', end: '08:00' } },
    })
    for (const hour of [22, 23, 0, 7]) {
      expect(gateReply(makeGateInput({ settings, now: localTime(hour) })), String(hour)).toEqual({
        act: true,
        mode: 'review',
        reason: 'quiet_hours',
      })
    }
    for (const hour of [8, 12, 21]) {
      expect(gateReply(makeGateInput({ settings, now: localTime(hour) })), String(hour)).toEqual({
        act: true,
        mode: 'auto',
        reason: 'allowed',
      })
    }
  })

  it('keeps a quiet-hours reply at review so nothing can be queued automatically', () => {
    const settings = settingsWithTarget({
      monitor: { quietHours: { enabled: true, start: '22:00', end: '08:00' } },
    })
    // `review` carries no send authority: the caller may only store a draft, and
    // the owner decides in the panel whether to send it. Quiet hours ending later
    // cannot turn this decision into an `auto` send, because the gate does not run
    // again for a message that was already decided.
    for (const hour of [22, 23, 0, 3, 7]) {
      expect(gateReply(makeGateInput({ settings, now: localTime(hour) })), String(hour)).toStrictEqual({
        act: true,
        mode: 'review',
        reason: 'quiet_hours',
      })
    }
  })

  it('lets the owner reply during quiet hours or turn the window off', () => {
    const permissive = settingsWithTarget({
      monitor: { quietHours: { enabled: true, start: '22:00', end: '08:00' }, replyDuringQuiet: true },
    })
    expect(gateReply(makeGateInput({ settings: permissive, now: localTime(23) }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })

    const disabled = settingsWithTarget({
      monitor: { quietHours: { enabled: false, start: '22:00', end: '08:00' } },
    })
    expect(gateReply(makeGateInput({ settings: disabled, now: localTime(23) }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
  })

  it('downgrades to review when automatic replies are off', () => {
    const settings = settingsWithTarget({ reply: { autoReply: false } })
    expect(gateReply(makeGateInput({ settings }))).toEqual({ act: true, mode: 'review', reason: 'auto_reply_off' })
  })

  it('downgrades to review at the hourly cap and inside the minimum gap', () => {
    const settings = settingsWithTarget({ reply: { maxPerConversationPerHour: 3, minGapSeconds: 8 } })
    expect(gateReply(makeGateInput({ settings, counters: { hour: 3 } }))).toEqual({
      act: true,
      mode: 'review',
      reason: 'rate_limited',
    })
    expect(gateReply(makeGateInput({ settings, counters: { gapMs: 7_999 } }))).toEqual({
      act: true,
      mode: 'review',
      reason: 'min_gap',
    })
    expect(gateReply(makeGateInput({ settings, counters: { gapMs: 8_000 } }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
  })

  it('stops a conversation after three assistant messages in a row', () => {
    expect(gateReply(makeGateInput({ loop: { consecutiveAiReplies: 2 } }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
    expect(gateReply(makeGateInput({ loop: { consecutiveAiReplies: 3 } }))).toEqual({
      act: false,
      reason: 'loop_guard',
    })
  })

  it('reports the most authoritative reason when several rules would fire', () => {
    const settings = settingsWithTarget({
      reply: { blockedSenders: ['user-1'], autoReply: false },
      monitor: { quietHours: { enabled: true, start: '22:00', end: '08:00' } },
    })
    expect(gateReply(makeGateInput({ settings, now: localTime(23) }))).toEqual({
      act: false,
      reason: 'sender_blocked',
    })
  })
})

describe('findTargetRow', () => {
  function threeRows(): Settings {
    return makeSettings({
      targets: {
        rows: [
          makeTarget({ kind: 'at-me', id: 'at-me-1', approvalMode: 'auto-approve' }),
          makeTarget({ kind: 'group', id: 'cid-1', approvalMode: 'auto-reject' }),
          makeTarget({ kind: 'dm', id: 'target-dm' }),
        ],
      },
    })
  }

  it('governs an at-me event with the global at-me row', () => {
    const found = findTargetRow(threeRows(), {
      messageKind: 'at-me',
      threadKey: 'group:cid-1',
      targetId: 'at-me-1',
    })
    expect(found?.id).toBe('at-me-1')
  })

  it('governs an ordinary group message with the conversation row', () => {
    const found = findTargetRow(threeRows(), {
      messageKind: 'group',
      threadKey: 'group:cid-1',
      targetId: 'at-me-1',
    })
    expect(found?.id).toBe('cid-1')
  })

  it('falls back to the row that created the thread', () => {
    const found = findTargetRow(threeRows(), {
      messageKind: 'dm',
      threadKey: 'dm:user-9',
      targetId: 'target-dm',
    })
    expect(found?.id).toBe('target-dm')
  })

  it('returns undefined when no row matches', () => {
    expect(
      findTargetRow(threeRows(), { messageKind: 'group', threadKey: 'group:cid-9', targetId: 'target-missing' }),
    ).toBeUndefined()
    expect(
      findTargetRow(makeSettings(), { messageKind: 'dm', threadKey: 'dm:user-9', targetId: 'target-1' }),
    ).toBeUndefined()
  })
})

describe('approvalModeFor', () => {
  it('returns the mode of the row that governs the conversation', () => {
    const settings = makeSettings({
      targets: {
        rows: [
          makeTarget({ kind: 'at-me', id: 'at-me-1', approvalMode: 'auto-approve' }),
          makeTarget({ kind: 'group', id: 'cid-1', approvalMode: 'auto-reject' }),
        ],
      },
    })
    // The group message is governed by the conversation row, not by the at-me
    // row that happened to create the thread.
    expect(approvalModeFor(settings, { messageKind: 'group', threadKey: 'group:cid-1', targetId: 'at-me-1' })).toBe(
      'auto-reject',
    )
    expect(approvalModeFor(settings, { messageKind: 'at-me', threadKey: 'group:cid-1', targetId: 'at-me-1' })).toBe(
      'auto-approve',
    )
  })

  it('falls back to manual when no row matches', () => {
    expect(approvalModeFor(makeSettings(), { messageKind: 'dm', threadKey: 'dm:user-9', targetId: 'target-1' })).toBe(
      'manual',
    )
  })

  it('does not change the reply gate', () => {
    // Approval mode is task authority only: a target that auto-approves tasks
    // still gates its replies exactly like a manual one.
    const auto = settingsWithTarget({}, { approvalMode: 'auto-approve' })
    expect(gateReply(makeGateInput({ settings: auto }))).toEqual({ act: true, mode: 'auto', reason: 'allowed' })
    const rejecting = settingsWithTarget({}, { approvalMode: 'auto-reject' })
    expect(gateReply(makeGateInput({ settings: rejecting }))).toEqual({ act: true, mode: 'auto', reason: 'allowed' })
  })
})

describe('isQuietHour', () => {
  it('handles windows that do not cross midnight', () => {
    expect(isQuietHour(9, '09:00', '17:00')).toBe(true)
    expect(isQuietHour(8, '09:00', '17:00')).toBe(false)
    expect(isQuietHour(17, '09:00', '17:00')).toBe(false)
  })

  it('handles windows that cross midnight', () => {
    expect(isQuietHour(23, '22:00', '08:00')).toBe(true)
    expect(isQuietHour(0, '22:00', '08:00')).toBe(true)
    expect(isQuietHour(7, '22:00', '08:00')).toBe(true)
    expect(isQuietHour(8, '22:00', '08:00')).toBe(false)
    expect(isQuietHour(21, '22:00', '08:00')).toBe(false)
  })

  it('treats equal ends as a disabled window and a bad time as the default', () => {
    expect(isQuietHour(22, '22:00', '22:00')).toBe(false)
    expect(isQuietHour(22, 'not-a-time', '08:00')).toBe(true)
  })
})

describe('target rows', () => {
  it('matches a target by its exact id, not by kind alone', () => {
    const settings = settingsWithTarget({}, { id: 'group-42', kind: 'group' })
    expect(gateReply(makeGateInput({ settings, thread: { targetId: 'group-42', kind: 'group' } }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
    expect(makeTarget({ id: 'group-42' }).id).toBe('group-42')
  })
})

describe('group addressing and target selection', () => {
  function groupInput(settings: Settings, addressed = false): GateInput {
    return makeGateInput({
      settings,
      thread: { key: 'group:cid-1', targetId: 'target-1', kind: 'group' },
      message: { kind: 'group', conversationType: 'group', addressed },
    })
  }

  it('uses the conversation row instead of the at-me row for a group thread', () => {
    const settings = makeSettings({
      targets: {
        rows: [
          makeTarget({ kind: 'group', id: 'cid-1' }),
          makeTarget({ kind: 'at-me', id: 'at-me-1', enabled: false }),
        ],
      },
    })
    // The at-me subscription created the thread; the group message that follows
    // must be governed by the conversation's own row, not by that at-me row.
    const input = makeGateInput({
      settings,
      thread: { key: 'group:cid-1', targetId: 'at-me-1', kind: 'at-me' },
      message: { kind: 'group', conversationType: 'group' },
    })
    // The at-me row would answer `target_disabled`; the group row is what
    // governs the conversation, so its mention requirement fires first.
    expect(gateReply(input)).toEqual({ act: false, reason: 'not_addressed' })
    expect(gateReply({ ...input, message: { ...input.message, addressed: true } })).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
  })

  it('keeps an at-me message on the at-me row when the group row is disabled', () => {
    const settings = makeSettings({
      targets: {
        rows: [
          makeTarget({ kind: 'at-me', id: 'at-me-1', enabled: true }),
          makeTarget({ kind: 'group', id: 'cid-1', enabled: false }),
        ],
      },
    })
    // The owner enabled the at-me subscription and disabled the group one: a
    // mention must still be answered.
    expect(
      gateReply(
        makeGateInput({
          settings,
          thread: { key: 'group:cid-1', targetId: 'at-me-1', kind: 'at-me' },
          message: { kind: 'at-me', conversationType: 'group', addressed: true },
        }),
      ),
    ).toEqual({ act: true, mode: 'auto', reason: 'allowed' })
  })

  it('lets a disabled at-me row refuse a mention even when the group row is enabled', () => {
    const settings = makeSettings({
      targets: {
        rows: [
          makeTarget({ kind: 'at-me', id: 'at-me-1', enabled: false }),
          makeTarget({ kind: 'group', id: 'cid-1' }),
        ],
      },
    })
    expect(
      gateReply(
        makeGateInput({
          settings,
          thread: { key: 'group:cid-1', targetId: 'at-me-1', kind: 'at-me' },
          message: { kind: 'at-me', conversationType: 'group', addressed: true },
        }),
      ),
    ).toEqual({ act: false, reason: 'target_disabled' })
  })

  it('falls back to the conversation row for a mention when no at-me row exists', () => {
    const settings = makeSettings({
      targets: { rows: [makeTarget({ kind: 'group', id: 'cid-1', enabled: false })] },
    })
    expect(
      gateReply(
        makeGateInput({
          settings,
          thread: { key: 'group:cid-1', targetId: 'at-me-1', kind: 'at-me' },
          message: { kind: 'at-me', conversationType: 'group', addressed: true },
        }),
      ),
    ).toEqual({ act: false, reason: 'target_disabled' })
  })

  it('falls back to the row that created the thread when no group row matches', () => {
    const settings = makeSettings({
      targets: { rows: [makeTarget({ kind: 'at-me', id: 'at-me-1', enabled: false })] },
    })
    expect(
      gateReply(
        makeGateInput({
          settings,
          thread: { key: 'group:cid-1', targetId: 'at-me-1', kind: 'at-me' },
          message: { kind: 'group', conversationType: 'group', addressed: true },
        }),
      ),
    ).toEqual({ act: false, reason: 'target_disabled' })
  })

  it('requires a mention when either the target or the global switch asks for one', () => {
    const groupRow = makeTarget({ kind: 'group', id: 'cid-1', mentionOnly: false })
    const globalOn = makeSettings({
      targets: { rows: [groupRow] },
      reply: { requireMentionInGroups: true },
    })
    expect(gateReply(groupInput(globalOn))).toEqual({ act: false, reason: 'not_addressed' })

    const bothOff = makeSettings({
      targets: { rows: [groupRow] },
      reply: { requireMentionInGroups: false },
    })
    expect(gateReply(groupInput(bothOff))).toEqual({ act: true, mode: 'auto', reason: 'allowed' })

    // A target that turns its own switch on still requires the mention even
    // when the global default is off.
    const targetOn = makeSettings({
      targets: { rows: [makeTarget({ kind: 'group', id: 'cid-1', mentionOnly: true })] },
      reply: { requireMentionInGroups: false },
    })
    expect(gateReply(groupInput(targetOn))).toEqual({ act: false, reason: 'not_addressed' })
  })

  it('does not apply group addressing to a direct message', () => {
    const settings = makeSettings({
      targets: { rows: [makeTarget({ kind: 'dm', id: 'target-1', mentionOnly: true })] },
    })
    expect(gateReply(makeGateInput({ settings, message: { conversationType: 'direct', addressed: false } }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
  })
})

// ---------------------------------------------------------------------------
// WS22: all-conversations target, per-message source lookup and mention gate
// ---------------------------------------------------------------------------

const ALL = '@all'
const allRow = (overrides: Record<string, unknown> = {}) =>
  makeTarget({ kind: 'all', id: ALL, label: '全部会话', ...overrides })
const groupRow = (overrides: Record<string, unknown> = {}) =>
  makeTarget({ kind: 'group', id: 'cid-1', label: '项目群', ...overrides })
const atMeRow = (overrides: Record<string, unknown> = {}) =>
  makeTarget({ kind: 'at-me', id: 'at-me', label: '@我', ...overrides })
const peerRow = (id: string, overrides: Record<string, unknown> = {}) =>
  makeTarget({ kind: 'dm', id, label: id, ...overrides })

/** A settings document holding exactly the supplied rows, in order. */
function withRows(rows: readonly Record<string, unknown>[], overrides: Record<string, unknown> = {}): Settings {
  return makeSettings({ targets: { rows }, ...overrides })
}

/** One concrete all-group lookup; all fields can be overridden per case. */
function groupLookup(overrides: Partial<TargetLookup> = {}): TargetLookup {
  return {
    messageKind: 'group',
    threadKey: 'group:cid-1',
    targetId: ALL,
    sourceTargetId: ALL,
    addressed: false,
    ...overrides,
  }
}

/** One concrete all-dm lookup. */
function dmLookup(overrides: Partial<TargetLookup> = {}): TargetLookup {
  return {
    messageKind: 'dm',
    threadKey: 'dm:od-peer',
    targetId: ALL,
    sourceTargetId: ALL,
    addressed: true,
    sender: { userId: 'od-peer', openDingTalkId: 'od-peer' },
    ...overrides,
  }
}

/** A gate input whose message came from the all stream as a concrete group message. */
function allGroupInput(
  settings: Settings,
  options: {
    addressed?: boolean
    sourceTargetId?: string
    threadTargetId?: string
    text?: string
  } = {},
): GateInput {
  return makeGateInput({
    settings,
    thread: { key: 'group:cid-1', targetId: options.threadTargetId ?? ALL, kind: 'group' },
    message: {
      kind: 'group',
      conversationType: 'group',
      addressed: options.addressed ?? false,
      broadcast: false,
      sourceTargetId: options.sourceTargetId ?? ALL,
      ...(options.text === undefined ? {} : { text: options.text }),
    },
  })
}

describe('WS22 targetLookupOf: one source-derived lookup for every policy caller', () => {
  it('carries the message source, concrete kind, addressed flag and sender identifiers', () => {
    const lookup = targetLookupOf(
      {
        kind: 'group',
        sourceTargetId: '@all',
        addressed: true,
        senderId: 'od-bob',
        senderOpenDingTalkId: 'od-bob',
      },
      { key: 'group:cid-1', targetId: 'cid-1' },
    )
    expect(lookup).toEqual({
      messageKind: 'group',
      threadKey: 'group:cid-1',
      targetId: 'cid-1',
      sourceTargetId: '@all',
      addressed: true,
      sender: { userId: 'od-bob', openDingTalkId: 'od-bob' },
    })
  })

  it('falls back to the thread creator row and omits an empty open id for old callers', () => {
    const lookup = targetLookupOf(
      { kind: 'dm', addressed: false, senderId: 'user-1', senderOpenDingTalkId: '   ' },
      { key: 'dm:user-1', targetId: 'target-1' },
    )
    expect(lookup).toEqual({
      messageKind: 'dm',
      threadKey: 'dm:user-1',
      targetId: 'target-1',
      sourceTargetId: 'target-1',
      addressed: false,
      sender: { userId: 'user-1' },
    })
    expect('openDingTalkId' in (lookup.sender ?? {})).toBe(false)
  })

  it('feeds gateReply, approvalModeFor and earlyGateForGroup from the same lookup', () => {
    // all-only context: an unaddressed group message is governed by the enabled
    // all row, so the pre-gate stops it; with mention enforcement off the gate
    // allows it instead, and both answers read the same row.
    const early = withRows([allRow({ replyMode: 'review', approvalMode: 'auto-reject' })])
    const stopped: GateInput = allGroupInput(early, { addressed: false })
    const stoppedLookup = targetLookupOf(stopped.message, stopped.thread)
    expect(earlyGateForGroup(early, stoppedLookup)).toBe('not_addressed')
    expect(gateReply(stopped)).toEqual({ act: false, reason: 'not_addressed' })
    expect(approvalModeFor(early, stoppedLookup)).toBe('auto-reject')

    const lenient = withRows([allRow({ mentionOnly: false, replyMode: 'review', approvalMode: 'auto-reject' })], {
      reply: { requireMentionInGroups: false },
    })
    const stoppedLenient = allGroupInput(lenient, { addressed: false })
    const lenientLookup = targetLookupOf(stoppedLenient.message, stoppedLenient.thread)
    expect(earlyGateForGroup(lenient, lenientLookup)).toBeUndefined()
    expect(gateReply(stoppedLenient)).toEqual({ act: true, mode: 'review', reason: 'target_review' })
    expect(approvalModeFor(lenient, lenientLookup)).toBe('auto-reject')

    // A message with a delivered source still uses that source rather than the creator row.
    const explicit = withRows([
      allRow({ replyMode: 'auto', approvalMode: 'manual' }),
      groupRow({ replyMode: 'off', approvalMode: 'auto-approve' }),
    ])
    const routed = allGroupInput(explicit, { addressed: false, sourceTargetId: 'cid-1', threadTargetId: ALL })
    const routedLookup = targetLookupOf(routed.message, routed.thread)
    expect(findTargetRow(explicit, routedLookup)?.kind).toBe('group')
    expect(earlyGateForGroup(explicit, routedLookup)).toBeUndefined()
    expect(gateReply(routed)).toEqual({ act: false, reason: 'target_off' })
    expect(approvalModeFor(explicit, routedLookup)).toBe('auto-approve')
  })
})

describe('WS22 findTargetRow: full-context group precedence', () => {
  it('routes an ordinary all-group message to the explicit group row, else to the all row', () => {
    const explicit = withRows([allRow(), groupRow()])
    expect(findTargetRow(explicit, groupLookup())?.kind).toBe('group')
    expect(findTargetRow(explicit, groupLookup({ sourceTargetId: 'cid-1' }))?.kind).toBe('group')
    const onlyAll = withRows([allRow()])
    expect(findTargetRow(onlyAll, groupLookup())).toEqual(onlyAll.targets.rows[0])
  })

  it('lets an enabled all row take over when the only explicit group row is disabled (WS22-fix1)', () => {
    const settings = withRows([
      allRow({ enabled: true, replyMode: 'auto', approvalMode: 'manual', mentionOnly: true }),
      groupRow({ enabled: false, replyMode: 'off', approvalMode: 'auto-reject', mentionOnly: false }),
    ])
    for (const sourceTargetId of [ALL, 'cid-1']) {
      const addressedLookup = groupLookup({ sourceTargetId, addressed: true })
      // The disabled explicit row no longer governs while all is active: it is
      // ignored (not reported as target_disabled) and the all row takes over.
      expect(findTargetRow(settings, addressedLookup)?.kind).toBe('all')
      expect(approvalModeFor(settings, addressedLookup)).toBe('manual')
      expect(gateReply(allGroupInput(settings, { addressed: true, sourceTargetId }))).toEqual({
        act: true,
        mode: 'auto',
        reason: 'allowed',
      })
      expect(earlyGateForGroup(settings, addressedLookup)).toBeUndefined()
      // An unaddressed message is now governed by the enabled all row, so the
      // pre-classification mention gate can stop it (the disabled group row does
      // not block the early stop any more).
      const unaddressedLookup = groupLookup({ sourceTargetId, addressed: false })
      expect(findTargetRow(settings, unaddressedLookup)?.kind).toBe('all')
      expect(earlyGateForGroup(settings, unaddressedLookup)).toBe('not_addressed')
    }
    // With all inactive the old path still returns the disabled explicit group
    // row and the gate reports target_disabled (covered again in the old-path test).
    const inactive = withRows([
      allRow({ enabled: false }),
      groupRow({ enabled: false, replyMode: 'auto', approvalMode: 'auto-approve' }),
    ])
    const lookup = groupLookup({ addressed: true })
    expect(findTargetRow(inactive, lookup)).toMatchObject({ kind: 'group', enabled: false })
    expect(gateReply(allGroupInput(inactive, { addressed: true }))).toEqual({ act: false, reason: 'target_disabled' })
    expect(approvalModeFor(inactive, lookup)).toBe('auto-approve')
  })

  it('R2: an enabled at-me row overrides addressed group messages from all-group and explicit group sources', () => {
    const settings = withRows([
      allRow({ replyMode: 'review', approvalMode: 'manual' }),
      groupRow({ replyMode: 'off', approvalMode: 'auto-reject', mentionOnly: true }),
      atMeRow({ enabled: true, replyMode: 'auto', approvalMode: 'auto-approve' }),
    ])
    for (const sourceTargetId of [ALL, 'cid-1', 'my-group-row']) {
      const lookup = groupLookup({ sourceTargetId, addressed: true })
      expect(findTargetRow(settings, lookup)?.kind, sourceTargetId).toBe('at-me')
      expect(approvalModeFor(settings, lookup)).toBe('auto-approve')
      expect(earlyGateForGroup(settings, lookup)).toBeUndefined()
      expect(gateReply(allGroupInput(settings, { addressed: true, sourceTargetId }))).toEqual({
        act: true,
        mode: 'auto',
        reason: 'allowed',
      })
    }
    // The override only applies to addressed messages: ordinary group messages still take the group row.
    expect(findTargetRow(settings, groupLookup({ addressed: false }))?.kind).toBe('group')
  })

  it('R1: a disabled at-me row never overrides; addressed group messages fall to the explicit group row, then all', () => {
    const settings = withRows([
      allRow({ replyMode: 'review', approvalMode: 'manual' }),
      groupRow({ replyMode: 'auto', approvalMode: 'auto-reject', mentionOnly: false }),
      atMeRow({ enabled: false, replyMode: 'off', approvalMode: 'auto-approve' }),
    ])
    for (const sourceTargetId of [ALL, 'cid-1']) {
      const lookup = groupLookup({ sourceTargetId, addressed: true })
      const governed = findTargetRow(settings, lookup)
      expect(governed?.kind, sourceTargetId).toBe('group')
      expect(governed?.id).toBe('cid-1')
      // The disabled at-me row's replyMode=off / approvalMode are never consulted.
      expect(gateReply(allGroupInput(settings, { addressed: true, sourceTargetId }))).toEqual({
        act: true,
        mode: 'auto',
        reason: 'allowed',
      })
      expect(approvalModeFor(settings, lookup)).toBe('auto-reject')
    }
    const withoutGroup = withRows([
      allRow({ replyMode: 'review', approvalMode: 'manual' }),
      atMeRow({ enabled: false, replyMode: 'off', approvalMode: 'auto-approve' }),
    ])
    for (const sourceTargetId of [ALL, 'cid-1']) {
      const lookup = groupLookup({ sourceTargetId, addressed: true })
      expect(findTargetRow(withoutGroup, lookup)?.kind).toBe('all')
      expect(gateReply(allGroupInput(withoutGroup, { addressed: true, sourceTargetId }))).toEqual({
        act: true,
        mode: 'review',
        reason: 'target_review',
      })
      expect(approvalModeFor(withoutGroup, lookup)).toBe('manual')
    }
  })

  it('keeps the old at-me event path untouched: first at-me row wins even when disabled', () => {
    const settings = withRows([
      allRow({ enabled: true, replyMode: 'review' }),
      atMeRow({ enabled: false, replyMode: 'off', approvalMode: 'auto-reject' }),
      atMeRow({ id: 'at-me-2', enabled: true, replyMode: 'auto', approvalMode: 'auto-approve' }),
    ])
    const input = makeGateInput({
      settings,
      thread: { key: 'group:cid-1', targetId: 'at-me-2', kind: 'at-me' },
      message: { kind: 'at-me', conversationType: 'group', addressed: true },
    })
    const lookup = targetLookupOf(input.message, input.thread)
    expect(findTargetRow(settings, lookup)?.id).toBe('at-me')
    expect(gateReply(input)).toEqual({ act: false, reason: 'target_disabled' })
    expect(approvalModeFor(settings, lookup)).toBe('auto-reject')
    // Without any at-me row the ordinary at-me event falls back to the group row, then the creator row.
    const noAtMe = withRows([allRow({ enabled: true }), groupRow({ replyMode: 'off' })])
    const orphan = makeGateInput({
      settings: noAtMe,
      thread: { key: 'group:cid-1', targetId: 'at-me', kind: 'at-me' },
      message: { kind: 'at-me', conversationType: 'group', addressed: true },
    })
    expect(findTargetRow(noAtMe, targetLookupOf(orphan.message, orphan.thread))?.kind).toBe('group')
  })

  it('routes an all-dm message to the thread-bound or identity-matched explicit dm row, else all', () => {
    const bound = withRows([
      allRow({ replyMode: 'review', approvalMode: 'manual' }),
      peerRow('u-staff', { replyMode: 'off', approvalMode: 'auto-reject' }),
    ])
    const boundLookup = dmLookup({ targetId: 'u-staff', sender: { userId: 'od-only' } })
    expect(findTargetRow(bound, boundLookup)?.id).toBe('u-staff')
    expect(approvalModeFor(bound, boundLookup)).toBe('auto-reject')
    expect(
      gateReply(
        makeGateInput({
          settings: bound,
          message: { kind: 'dm', conversationType: 'direct', sourceTargetId: ALL, senderId: 'od-only' },
          thread: { key: 'dm:od-only', targetId: 'u-staff', kind: 'dm' },
        }),
      ),
    ).toEqual({
      act: false,
      reason: 'target_off',
    })

    const openRow = withRows([
      allRow({ replyMode: 'review', approvalMode: 'manual' }),
      peerRow('u-irrelevant', { replyMode: 'off' }),
      peerRow('open:od-peer', { replyMode: 'auto', approvalMode: 'auto-approve' }),
    ])
    for (const lookup of [
      dmLookup(),
      dmLookup({ sender: { userId: 'whatever', openDingTalkId: 'od-peer' } }),
      dmLookup({ sender: undefined, threadKey: 'dm:od-peer' }),
    ]) {
      expect(findTargetRow(openRow, lookup)?.id).toBe('open:od-peer')
      expect(approvalModeFor(openRow, lookup)).toBe('auto-approve')
    }

    const userRow = withRows([
      allRow({ replyMode: 'review', approvalMode: 'manual' }),
      peerRow('user-123', { replyMode: 'auto', approvalMode: 'auto-approve' }),
    ])
    // The message carries a staff id in userId (and maybe an unrelated open id): the plain userId matches.
    expect(
      findTargetRow(
        userRow,
        dmLookup({ threadKey: 'dm:user-123', sender: { userId: 'user-123', openDingTalkId: 'od-x' } }),
      )?.id,
    ).toBe('user-123')
    expect(findTargetRow(userRow, dmLookup({ threadKey: 'dm:user-123', sender: { userId: 'user-123' } }))?.id).toBe(
      'user-123',
    )
    // A row id is never matched fuzzily, by prefix or across an open:/userId boundary.
    expect(findTargetRow(userRow, dmLookup({ threadKey: 'dm:user-1234', sender: { userId: 'user-1234' } }))?.kind).toBe(
      'all',
    )
  })

  it('records the accepted residual limitation: a bare-userId explicit row does not catch an open-id-only all-dm first message', () => {
    const settings = withRows([
      allRow({ replyMode: 'review', approvalMode: 'manual' }),
      peerRow('u-staff-only', { replyMode: 'auto', approvalMode: 'auto-approve' }),
      peerRow('open:od-other', { replyMode: 'review', approvalMode: 'auto-reject' }),
    ])
    // Thread created by all-dm: no explicit binding, only an open id in the payload.
    const lookup = dmLookup({
      targetId: ALL,
      threadKey: 'dm:od-staff-only',
      sender: { userId: 'od-staff-only', openDingTalkId: 'od-staff-only' },
    })
    expect(findTargetRow(settings, lookup)?.kind).toBe('all')
    expect(approvalModeFor(settings, lookup)).toBe('manual')
    expect(
      gateReply(
        makeGateInput({
          settings,
          message: { kind: 'dm', conversationType: 'direct', sourceTargetId: ALL, senderId: 'od-staff-only' },
          thread: { key: 'dm:od-staff-only', targetId: ALL, kind: 'dm' },
          now: localTime(10),
        }),
      ),
    ).toEqual({ act: true, mode: 'review', reason: 'target_review' })
    // If the explicit all-dm process delivered first, the creator binding keeps the explicit row's policy.
    const explicitFirst = dmLookup({
      targetId: 'u-staff-only',
      threadKey: 'dm:od-staff-only',
      sender: { userId: 'od-staff-only', openDingTalkId: 'od-staff-only' },
    })
    expect(findTargetRow(settings, explicitFirst)?.id).toBe('u-staff-only')
    expect(approvalModeFor(settings, explicitFirst)).toBe('auto-approve')
    // An open:<id> row is matched by identity even when all-dm arrives first.
    const openFirst = dmLookup({
      targetId: ALL,
      threadKey: 'dm:od-other',
      sender: { userId: 'od-other', openDingTalkId: 'od-other' },
    })
    expect(findTargetRow(settings, openFirst)?.id).toBe('open:od-other')
    expect(approvalModeFor(settings, openFirst)).toBe('auto-reject')
  })

  it('keeps explicit dm sources on the old path while all is off, and all-dm full context when an all row is active', () => {
    const disabled = withRows([
      allRow({ enabled: false, replyMode: 'review', approvalMode: 'manual' }),
      peerRow('open:od-peer', { replyMode: 'auto', approvalMode: 'auto-approve' }),
    ])
    const explicitLookup = dmLookup({ targetId: 'open:od-peer', sourceTargetId: 'open:od-peer' })
    expect(findTargetRow(disabled, explicitLookup)?.id).toBe('open:od-peer')
    expect(approvalModeFor(disabled, explicitLookup)).toBe('auto-approve')
    // A message already delivered by all before the row was disabled still resolves to it (or to a matching
    // explicit row) and is refused by the gate when the all row is the governing one.
    const fromAll = dmLookup({
      threadKey: 'dm:od-unmatched',
      sender: { userId: 'od-unmatched', openDingTalkId: 'od-unmatched' },
    })
    expect(findTargetRow(disabled, fromAll)?.kind).toBe('all')
    expect(findTargetRow(disabled, fromAll)?.enabled).toBe(false)
    expect(
      gateReply(
        makeGateInput({
          settings: disabled,
          message: {
            kind: 'dm',
            conversationType: 'direct',
            sourceTargetId: ALL,
            addressed: true,
            senderId: 'od-unmatched',
          },
          thread: { key: 'dm:od-unmatched', targetId: ALL, kind: 'dm' },
        }),
      ),
    ).toEqual({ act: false, reason: 'target_disabled' })
    // A still-deliverable all-dm message that matches an explicit open: row goes to that row, not the disabled all row.
    expect(findTargetRow(disabled, dmLookup())?.id).toBe('open:od-peer')
    expect(approvalModeFor(disabled, dmLookup())).toBe('auto-approve')
    // Deleting the all row leaves a persisted unmatched all-dm message with no governing row.
    const deleted = withRows([peerRow('open:od-other', { replyMode: 'auto' })])
    expect(findTargetRow(deleted, fromAll)).toBeUndefined()
    expect(
      gateReply(
        makeGateInput({
          settings: deleted,
          message: {
            kind: 'dm',
            conversationType: 'direct',
            sourceTargetId: ALL,
            addressed: true,
            senderId: 'od-unmatched',
          },
          thread: { key: 'dm:od-unmatched', targetId: ALL, kind: 'dm' },
        }),
      ),
    ).toEqual({ act: false, reason: 'target_missing' })
    expect(approvalModeFor(deleted, fromAll)).toBe('manual')
    // With all active but an all-dm message whose sender matches nothing, the all row is the fallback.
    const active = withRows([allRow({ approvalMode: 'auto-reject' }), peerRow('open:od-other')])
    expect(findTargetRow(active, fromAll)?.kind).toBe('all')
    expect(approvalModeFor(active, fromAll)).toBe('auto-reject')
  })

  it('leaves explicit group precedence on the old path while the all row is disabled', () => {
    const disabled = withRows([
      allRow({ enabled: false }),
      groupRow({ replyMode: 'auto', approvalMode: 'auto-reject' }),
      atMeRow({ enabled: true, replyMode: 'off', approvalMode: 'auto-approve' }),
    ])
    // Explicit group source with all off: the enabled at-me row does not override it.
    const explicit = groupLookup({ sourceTargetId: 'cid-1', addressed: true })
    expect(findTargetRow(disabled, explicit)?.kind).toBe('group')
    expect(approvalModeFor(disabled, explicit)).toBe('auto-reject')
    expect(gateReply(allGroupInput(disabled, { addressed: true, sourceTargetId: 'cid-1' }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
    // A persisted all source for a conversation with no explicit group row falls to the all row (disabled).
    const fromAll = groupLookup({ threadKey: 'group:cid-unmatched', sourceTargetId: ALL, addressed: false })
    expect(findTargetRow(disabled, fromAll)?.kind).toBe('all')
    expect(findTargetRow(disabled, fromAll)?.enabled).toBe(false)
    // ...while the conversation with an explicit group row always resolves to that row, even from the all stream.
    expect(findTargetRow(disabled, groupLookup({ sourceTargetId: ALL, addressed: false }))?.kind).toBe('group')
  })

  it('applies the all row replyMode, mentionOnly/global OR and approvalMode to all-governed messages', () => {
    for (const [replyMode, expected] of [
      ['auto', { act: true, mode: 'auto', reason: 'allowed' }],
      ['review', { act: true, mode: 'review', reason: 'target_review' }],
      ['off', { act: false, reason: 'target_off' }],
    ] as const) {
      const settings = withRows([allRow({ replyMode, mentionOnly: false })], {
        reply: { requireMentionInGroups: false },
      })
      expect(gateReply(allGroupInput(settings, { addressed: true })), replyMode).toEqual(expected)
    }
    // either the all row's mentionOnly or the global switch still requires a mention
    const rowOn = withRows([allRow({ mentionOnly: true })], { reply: { requireMentionInGroups: false } })
    expect(gateReply(allGroupInput(rowOn, { addressed: false }))).toEqual({ act: false, reason: 'not_addressed' })
    const globalOn = withRows([allRow({ mentionOnly: false })], { reply: { requireMentionInGroups: true } })
    expect(gateReply(allGroupInput(globalOn, { addressed: false }))).toEqual({ act: false, reason: 'not_addressed' })
    const bothOff = withRows([allRow({ mentionOnly: false, replyMode: 'auto' })], {
      reply: { requireMentionInGroups: false },
    })
    expect(gateReply(allGroupInput(bothOff, { addressed: false }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })

    for (const approvalMode of ['manual', 'auto-approve', 'auto-reject'] as const) {
      const settings = withRows([allRow({ approvalMode })])
      expect(approvalModeFor(settings, dmLookup()), approvalMode).toBe(approvalMode)
      expect(approvalModeFor(settings, groupLookup({ addressed: true })), approvalMode).toBe(approvalMode)
    }
  })
})

describe('WS22 earlyGateForGroup: only an enabled governed all row stops a group message', () => {
  it('E(b): stops an unaddressed group message governed by an enabled all row that requires a mention', () => {
    const rowOn = withRows([allRow({ mentionOnly: true })], { reply: { requireMentionInGroups: false } })
    expect(earlyGateForGroup(rowOn, groupLookup())).toBe('not_addressed')
    const globalOn = withRows([allRow({ mentionOnly: false })], { reply: { requireMentionInGroups: true } })
    expect(earlyGateForGroup(globalOn, groupLookup())).toBe('not_addressed')
    const bothOn = withRows([allRow({ mentionOnly: true })])
    expect(earlyGateForGroup(bothOn, groupLookup())).toBe('not_addressed')
    // replyMode off / approvalMode auto-approve do not change the mention gate.
    const off = withRows([allRow({ replyMode: 'off', approvalMode: 'auto-approve', mentionOnly: true })])
    expect(earlyGateForGroup(off, groupLookup())).toBe('not_addressed')
    // The all row's own mentionOnly=false with the global switch off does not stop anything.
    const bothOff = withRows([allRow({ mentionOnly: false, replyMode: 'auto' })], {
      reply: { requireMentionInGroups: false },
    })
    expect(earlyGateForGroup(bothOff, groupLookup())).toBeUndefined()
    // A message persisted with the all source still resolves to an active all row.
    expect(earlyGateForGroup(withRows([allRow()]), groupLookup({ sourceTargetId: '@all' }))).toBe('not_addressed')
  })

  it('E(a): never stops a message governed by an enabled explicit group row, whichever stream delivered it', () => {
    const enabled = withRows([allRow(), groupRow({ mentionOnly: true })])
    for (const sourceTargetId of [ALL, 'cid-1', 'group-row-id']) {
      expect(
        earlyGateForGroup(enabled, groupLookup({ sourceTargetId, addressed: false })),
        sourceTargetId,
      ).toBeUndefined()
    }
    const lenient = withRows([allRow({ mentionOnly: true }), groupRow({ mentionOnly: false, replyMode: 'auto' })], {
      reply: { requireMentionInGroups: false },
    })
    expect(earlyGateForGroup(lenient, groupLookup({ addressed: false }))).toBeUndefined()
    expect(gateReply(allGroupInput(lenient, { addressed: false }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
    // WS22-fix1: while all is active a disabled explicit group row is ignored,
    // so the governed row is the enabled all row and the mention gate stops the
    // unaddressed message before any classifier call (for either source).
    const disabledGroup = withRows([allRow(), groupRow({ enabled: false, mentionOnly: true })])
    for (const sourceTargetId of [ALL, 'cid-1']) {
      expect(earlyGateForGroup(disabledGroup, groupLookup({ addressed: false, sourceTargetId }))).toBe('not_addressed')
    }
    expect(gateReply(allGroupInput(disabledGroup, { addressed: false }))).toEqual({
      act: false,
      reason: 'not_addressed',
    })
    expect(findTargetRow(disabledGroup, groupLookup({ addressed: false }))?.kind).toBe('all')
  })

  it('E(c): never stops anything when the all row is disabled or absent', () => {
    for (const settings of [withRows([allRow({ enabled: false })]), withRows([groupRow()])]) {
      expect(earlyGateForGroup(settings, groupLookup())).toBeUndefined()
    }
    const disabled = withRows([allRow({ enabled: false })])
    expect(gateReply(allGroupInput(disabled, { addressed: false }))).toEqual({ act: false, reason: 'target_disabled' })
    expect(gateReply(allGroupInput(disabled, { addressed: true }))).toEqual({ act: false, reason: 'target_disabled' })
    const deleted = withRows([])
    expect(earlyGateForGroup(deleted, groupLookup())).toBeUndefined()
    expect(gateReply(allGroupInput(deleted, { addressed: false }))).toEqual({ act: false, reason: 'target_missing' })
  })

  it('E(d): never stops addressed group messages, dms or ordinary at-me events', () => {
    const allOnly = withRows([allRow({ mentionOnly: true })])
    expect(earlyGateForGroup(allOnly, groupLookup({ addressed: true }))).toBeUndefined()
    // A disabled at-me row is not an override, so the all row still governs the unaddressed message...
    const disabledAtMe = withRows([allRow(), atMeRow({ enabled: false })])
    expect(earlyGateForGroup(disabledAtMe, groupLookup({ addressed: false }))).toBe('not_addressed')
    // ...while an enabled at-me row governs the addressed message instead of the all row.
    const enabledAtMe = withRows([allRow(), atMeRow({ enabled: true, replyMode: 'off' })])
    expect(earlyGateForGroup(enabledAtMe, groupLookup({ addressed: true }))).toBeUndefined()
    expect(gateReply(allGroupInput(enabledAtMe, { addressed: true }))).toEqual({ act: false, reason: 'target_off' })
    expect(earlyGateForGroup(enabledAtMe, dmLookup({ addressed: false }))).toBeUndefined()
    expect(earlyGateForGroup(allOnly, dmLookup({ addressed: false }))).toBeUndefined()
    expect(earlyGateForGroup(allOnly, { ...dmLookup(), messageKind: 'at-me', addressed: false })).toBeUndefined()
    // A plain at-me event from an enabled row still uses the old first-row rule.
    const withAtMe = withRows([atMeRow({ enabled: true })])
    expect(
      earlyGateForGroup(withAtMe, {
        messageKind: 'at-me',
        threadKey: 'group:cid-1',
        targetId: 'at-me',
        addressed: false,
      }),
    ).toBeUndefined()
  })
})

describe('独立审核修复回归（N-3 绑定 / SF-1 名单命名空间）', () => {
  it('N-3: a full-context dm thread binds to its dm row even when an earlier non-dm row shares the id; the legacy path is unchanged', () => {
    const shadow = makeTarget({
      kind: 'at-me',
      id: 'shared-row-id',
      mentionOnly: true,
      enabled: true,
      replyMode: 'auto',
      approvalMode: 'auto-approve',
    })
    const bound = peerRow('shared-row-id', {
      enabled: true,
      replyMode: 'auto',
      approvalMode: 'auto-reject',
    })
    const settings = withRows([allRow({ replyMode: 'review', approvalMode: 'manual' }), shadow, bound])
    const lookup = dmLookup({
      targetId: 'shared-row-id',
      threadKey: 'dm:od-peer',
      sender: { userId: 'od-peer', openDingTalkId: 'od-peer' },
    })
    // Before the fix, rows.find(id === targetId) hit the earlier at-me row and
    // the code fell through to identity matching / the all row. The bound dm
    // row must win inside the full-context dm branch.
    expect(findTargetRow(settings, lookup)).toMatchObject({ kind: 'dm', id: 'shared-row-id' })
    expect(findTargetRow(settings, lookup)?.approvalMode).toBe('auto-reject')
    expect(approvalModeFor(settings, lookup)).toBe('auto-reject')
    // The reply gate reads the same row: its auto mode allows the addressed dm,
    // even though the all row defaults to review.
    expect(
      gateReply(
        makeGateInput({
          settings,
          thread: { key: 'dm:od-peer', targetId: 'shared-row-id', kind: 'dm' },
          message: {
            kind: 'dm',
            conversationType: 'direct',
            addressed: true,
            sourceTargetId: '@all',
            senderId: 'od-peer',
          },
        }),
      ),
    ).toEqual({ act: true, mode: 'auto', reason: 'allowed' })

    // Old path: without a full-context all row the legacy rows.find(id === targetId)
    // still returns the first row with that id (here the non-dm shadow row).
    const legacyLookup: TargetLookup = { messageKind: 'dm', threadKey: 'dm:od-peer', targetId: 'shared-row-id' }
    expect(findTargetRow(withRows([shadow, bound]), legacyLookup)).toMatchObject({
      id: 'shared-row-id',
      kind: 'at-me',
    })
    // A disabled all row likewise does not enter the full-context dm branch.
    const disabledAll = withRows([allRow({ enabled: false }), shadow, bound])
    expect(findTargetRow(disabledAll, legacyLookup)).toMatchObject({ id: 'shared-row-id', kind: 'at-me' })
  })

  it('SF-1: sender lists match only the channel-delivered senderId, so open-id-only all events miss staff-userId entries', () => {
    const staff = 'u-staff-1'
    const open = 'od-open-1'
    const allAuto = allRow({ replyMode: 'auto', approvalMode: 'manual' })
    const cases = [
      {
        kind: 'dm' as const,
        message: {
          kind: 'dm' as const,
          conversationType: 'direct' as const,
          addressed: true,
          senderId: open,
          sourceTargetId: '@all',
        },
        thread: { key: `dm:${open}`, targetId: '@all', kind: 'dm' as const },
      },
      {
        kind: 'group' as const,
        message: {
          kind: 'group' as const,
          conversationType: 'group' as const,
          addressed: true,
          senderId: open,
          sourceTargetId: '@all',
          text: '@鲸鱼酱 看看',
        },
        thread: { key: 'group:cid-1', targetId: '@all', kind: 'group' as const },
      },
    ]
    for (const item of cases) {
      const run = (reply: Record<string, unknown>) =>
        gateReply(
          makeGateInput({ settings: withRows([allAuto], { reply }), message: item.message, thread: item.thread }),
        )
      // A staff-userId entry does not match the open-id senderId: blockedSenders
      // does NOT block this sender (documented boundary, gate matching unchanged).
      expect(run({ blockedSenders: [staff] }), item.kind).toEqual({ act: true, mode: 'auto', reason: 'allowed' })
      // allowedSenders with only a staff id fails closed and refuses the reply.
      expect(run({ allowedSenders: [staff] }), item.kind).toEqual({ act: false, reason: 'sender_not_allowed' })
      // Entries written with the delivered open id do match by trimmed exact equality.
      expect(run({ blockedSenders: [` ${open} `] }), item.kind).toEqual({ act: false, reason: 'sender_blocked' })
      expect(run({ allowedSenders: [open] }), item.kind).toEqual({ act: true, mode: 'auto', reason: 'allowed' })
    }
  })
})

describe('WS22-fix1: while the all row is active only enabled explicit rows override it', () => {
  const ownerStaff = 'u-owner-staff'
  const ownerOpen = 'od-owner-open'

  it('lets the all row govern a dm thread still bound to a disabled explicit dm row', () => {
    const disabled = peerRow(ownerStaff, {
      label: '测试主人',
      enabled: false,
      replyMode: 'off',
      approvalMode: 'auto-approve',
    })
    const settings = withRows([allRow({ replyMode: 'review', approvalMode: 'manual' }), disabled])
    const lookup = dmLookup({
      targetId: ownerStaff,
      threadKey: `dm:${ownerOpen}`,
      sender: { userId: ownerOpen, openDingTalkId: ownerOpen },
    })
    // The creator-bound dm row is disabled: it is ignored (not target_disabled)
    // and the enabled all row takes over for the persisted thread.
    expect(findTargetRow(settings, lookup)?.kind).toBe('all')
    expect(approvalModeFor(settings, lookup)).toBe('manual')
    const input = (rows: readonly Record<string, unknown>[], settingsForInput = settings) =>
      makeGateInput({
        settings: settingsForInput,
        thread: { key: `dm:${ownerOpen}`, targetId: ownerStaff, kind: 'dm' },
        message: {
          kind: 'dm',
          conversationType: 'direct',
          addressed: true,
          sourceTargetId: ALL,
          senderId: ownerOpen,
          senderOpenDingTalkId: ownerOpen,
        },
      })
    expect(gateReply(input(settings.targets.rows))).toEqual({ act: true, mode: 'review', reason: 'target_review' })
    // all row auto: the same disabled bound row no longer returns target_disabled.
    const autoSettings = withRows([allRow({ replyMode: 'auto', approvalMode: 'auto-approve' }), disabled])
    expect(findTargetRow(autoSettings, lookup)?.kind).toBe('all')
    expect(approvalModeFor(autoSettings, lookup)).toBe('auto-approve')
    expect(gateReply(input(autoSettings.targets.rows, autoSettings))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
  })

  it('skips disabled dm rows in identity matching and picks the first enabled matching row', () => {
    const disabledOpen = peerRow('open:od-peer', {
      enabled: false,
      replyMode: 'off',
      approvalMode: 'auto-reject',
    })
    const enabledOpen = peerRow('open:od-peer', {
      enabled: true,
      replyMode: 'auto',
      approvalMode: 'auto-approve',
    })
    const settings = withRows([allRow({ replyMode: 'review', approvalMode: 'manual' }), disabledOpen, enabledOpen])
    const lookup = dmLookup()
    expect(findTargetRow(settings, lookup)).toMatchObject({
      kind: 'dm',
      id: 'open:od-peer',
      enabled: true,
      replyMode: 'auto',
      approvalMode: 'auto-approve',
    })
    expect(approvalModeFor(settings, lookup)).toBe('auto-approve')

    // Only a disabled dm row matches: it is skipped and the all row governs.
    const onlyDisabled = withRows([allRow({ replyMode: 'auto', approvalMode: 'manual' }), disabledOpen])
    expect(findTargetRow(onlyDisabled, lookup)?.kind).toBe('all')
    expect(approvalModeFor(onlyDisabled, lookup)).toBe('manual')
    expect(
      gateReply(
        makeGateInput({
          settings: onlyDisabled,
          message: { kind: 'dm', conversationType: 'direct', sourceTargetId: ALL, senderId: 'od-peer' },
          thread: { key: 'dm:od-peer', targetId: ALL, kind: 'dm' },
        }),
      ),
    ).toEqual({ act: true, mode: 'auto', reason: 'allowed' })

    // A disabled bare-userId row prefers an enabled open: row matching the payload;
    // here the disabled row shares the open id text and comes first in settings order.
    const disabledBare = peerRow('od-peer', { enabled: false })
    const enabledAfter = peerRow('open:od-peer', { enabled: true, replyMode: 'off' })
    const mixed = withRows([allRow({ replyMode: 'auto' }), disabledBare, enabledAfter])
    expect(findTargetRow(mixed, lookup)?.id).toBe('open:od-peer')
    expect(findTargetRow(mixed, lookup)?.replyMode).toBe('off')
  })

  it('keeps an enabled explicit dm row as the governing row while all is active, including replyMode auto and off', () => {
    const enabledAuto = peerRow(ownerStaff, {
      enabled: true,
      replyMode: 'auto',
      approvalMode: 'auto-approve',
    })
    const settings = withRows([allRow({ replyMode: 'review', approvalMode: 'manual' }), enabledAuto])
    const lookup = dmLookup({
      targetId: ownerStaff,
      threadKey: `dm:${ownerOpen}`,
      sender: { userId: ownerOpen, openDingTalkId: ownerOpen },
    })
    expect(findTargetRow(settings, lookup)).toMatchObject({ kind: 'dm', id: ownerStaff, enabled: true })
    expect(approvalModeFor(settings, lookup)).toBe('auto-approve')
    const thread = { key: `dm:${ownerOpen}`, targetId: ownerStaff, kind: 'dm' as const }
    const message = {
      kind: 'dm' as const,
      conversationType: 'direct' as const,
      addressed: true,
      sourceTargetId: ALL,
      senderId: ownerOpen,
      senderOpenDingTalkId: ownerOpen,
    }
    expect(gateReply(makeGateInput({ settings, thread, message }))).toEqual({
      act: true,
      mode: 'auto',
      reason: 'allowed',
    })
    // An enabled row that is merely replyMode='off' still governs: it is never
    // bypassed in favour of the all row's auto mode.
    const enabledOff = peerRow(ownerStaff, { enabled: true, replyMode: 'off' })
    const offSettings = withRows([allRow({ replyMode: 'auto' }), enabledOff])
    expect(findTargetRow(offSettings, lookup)?.replyMode).toBe('off')
    expect(gateReply(makeGateInput({ settings: offSettings, thread, message }))).toEqual({
      act: false,
      reason: 'target_off',
    })
  })

  it('preserves the old path when the all row is disabled or absent: a disabled explicit row still yields target_disabled', () => {
    const disabledDm = peerRow(ownerStaff, {
      enabled: false,
      replyMode: 'auto',
      approvalMode: 'auto-approve',
    })
    const disabledGroup = groupRow({ enabled: false, replyMode: 'off', approvalMode: 'auto-reject' })
    for (const settings of [withRows([allRow({ enabled: false }), disabledDm]), withRows([disabledDm])]) {
      // Bound creator row (an old three-field lookup outside full context).
      const boundLookup: TargetLookup = {
        messageKind: 'dm',
        threadKey: `dm:${ownerOpen}`,
        targetId: ownerStaff,
      }
      expect(findTargetRow(settings, boundLookup)).toMatchObject({ kind: 'dm', id: ownerStaff, enabled: false })
      expect(approvalModeFor(settings, boundLookup)).toBe('auto-approve')
      expect(
        gateReply(
          makeGateInput({
            settings,
            thread: { key: `dm:${ownerOpen}`, targetId: ownerStaff, kind: 'dm' },
            message: {
              kind: 'dm',
              conversationType: 'direct',
              addressed: true,
              sourceTargetId: ownerStaff,
              senderId: ownerOpen,
              senderOpenDingTalkId: ownerOpen,
            },
          }),
        ),
      ).toEqual({ act: false, reason: 'target_disabled' })
    }
    // Persisted all source with all inactive: old full-context dm branch returns
    // the disabled explicit dm (bound or matched) and the gate reports target_disabled.
    const allOff = withRows([allRow({ enabled: false }), disabledDm])
    const fromAllLookup = dmLookup({
      targetId: ownerStaff,
      threadKey: `dm:${ownerOpen}`,
      sender: { userId: ownerOpen, openDingTalkId: ownerOpen },
    })
    expect(findTargetRow(allOff, fromAllLookup)).toMatchObject({ kind: 'dm', id: ownerStaff, enabled: false })
    expect(
      gateReply(
        makeGateInput({
          settings: allOff,
          thread: { key: `dm:${ownerOpen}`, targetId: ownerStaff, kind: 'dm' },
          message: {
            kind: 'dm',
            conversationType: 'direct',
            addressed: true,
            sourceTargetId: ALL,
            senderId: ownerOpen,
            senderOpenDingTalkId: ownerOpen,
          },
        }),
      ),
    ).toEqual({ act: false, reason: 'target_disabled' })

    // Groups: with all inactive a disabled group row still governs and reports target_disabled.
    for (const settings of [withRows([allRow({ enabled: false }), disabledGroup]), withRows([disabledGroup])]) {
      const lookup = groupLookup({ addressed: true })
      expect(findTargetRow(settings, lookup)).toMatchObject({ kind: 'group', id: 'cid-1', enabled: false })
      expect(approvalModeFor(settings, lookup)).toBe('auto-reject')
      expect(gateReply(allGroupInput(settings, { addressed: true }))).toEqual({ act: false, reason: 'target_disabled' })
    }
  })
})
