/**
 * Decides whether one message may be answered, and whether the answer may be
 * sent automatically or only offered for review.
 *
 * This is a pure function: it reads the settings the caller passes, the instant
 * the caller injects and the counters the caller already read. It performs no
 * I/O, starts no timer and never sends anything. The same input always produces
 * the same decision, which is what makes the matrix in
 * `docs/002-authorization.md` testable.
 *
 * Precedence is deliberate:
 *
 * 1. a hard off (monitoring, target, sender, addressing, broadcast, loop) wins
 *    over everything, because drafting for it would be wasted work;
 * 2. a soft limit then downgrades to `review` (quiet hours, auto reply off,
 *    conversation rate, minimum gap);
 * 3. the target's own `replyMode` can still tighten the result, never loosen it.
 *
 * Group addressing is enforced by the target: a group message is answered only
 * when it is addressed, unless both the target's `mentionOnly` and the global
 * `reply.requireMentionInGroups` are off. Either one being on requires the
 * mention, so the per-target switch can tighten the global default without
 * silently disabling it.
 *
 * The gate decides replies only. It grants no task authority: a captured task is
 * decided by its target's `approvalMode` (`approvalModeFor` below), and this
 * module only resolves that mode — it never approves or rejects a task itself.
 */
import type { Settings, TargetRow } from '../shared/settings.ts'
import type { ApprovalMode, TargetKind } from '../shared/limits.ts'
import { consecutiveCap } from './loop-guard.ts'
import type { GateDecision, GateInput, GateReason } from './types.ts'

const TIME_OF_DAY = /^([01]\d|2[0-3]):([0-5]\d)$/u

function parseHour(value: string, fallback: number): number {
  const match = TIME_OF_DAY.exec(value.trim())
  return match ? Number(match[1]) : fallback
}

/**
 * Whether `hour` (0–23) falls in `[start, end)`.
 *
 * Hours are the host machine's local hours: the caller's `Date` is read with
 * `getHours()`, so a window that crosses midnight (22:00–08:00 covers 22, 23 and
 * 0–7) is interpreted in the timezone the host runs in. A window with equal ends
 * covers nothing, which is how an operator disables it without turning the
 * switch off.
 */
export function isQuietHour(hour: number, start: string, end: string): boolean {
  const from = parseHour(start, 22)
  const to = parseHour(end, 8)
  if (from === to) return false
  return from < to ? hour >= from && hour < to : hour >= from || hour < to
}

/**
 * Membership test for the allow/block lists.
 *
 * Only the sender's user id is compared, by exact trimmed equality. A display
 * name is not an identity — anyone can rename themselves to a name on the list —
 * so a name entry never authorizes or blocks anyone. The panel is responsible
 * for resolving a picked person to their userId before it saves the list.
 */
function matchesSenderId(list: readonly string[], senderId: string): boolean {
  const id = senderId.trim()
  if (id.length === 0) return false
  return list.some((entry) => entry.trim() === id)
}

/**
 * The three identity fields that select one target row.
 *
 * They are separate from `GateInput` because a caller that is not gating a
 * reply still needs the same precedence: the task path resolves a captured
 * task's target row to its approval mode, and it must agree with the row that
 * would have gated the reply.
 */
export interface TargetLookup {
  /** How the channel classified the event that carried the message. */
  readonly messageKind: TargetKind
  /** The normalized conversation key, `group:<cid>` for a group thread. */
  readonly threadKey: string
  /** The row that created the thread. */
  readonly targetId: string
}

/**
 * The target row governing one message, in order of specificity:
 *
 * 1. an at-me event is governed by the global at-me row when one exists, so a
 *    group row's switches can never silence the subscription the owner enabled
 *    for mentions;
 * 2. otherwise the conversation's own `group` row wins over the row the first
 *    message happened to arrive through — at-me and group subscriptions can
 *    both feed `group:<cid>`, and looking only at `targetId` would let the
 *    at-me row decide an ordinary group message;
 * 3. finally the row that created the thread (direct messages and any
 *    conversation without a matching group row).
 */
export function findTargetRow(settings: Settings, lookup: TargetLookup): TargetRow | undefined {
  const rows = settings.targets.rows
  if (lookup.messageKind === 'at-me') {
    const atMe = rows.find((row) => row.kind === 'at-me')
    if (atMe) return atMe
  }
  if (lookup.threadKey.startsWith('group:')) {
    const conversationId = lookup.threadKey.slice('group:'.length).trim()
    if (conversationId !== '') {
      const byConversation = rows.find((row) => row.kind === 'group' && row.id.trim() === conversationId)
      if (byConversation) return byConversation
    }
  }
  return rows.find((row) => row.id === lookup.targetId)
}

/**
 * How a task captured from this conversation is decided.
 *
 * An unconfigured conversation falls back to `manual`: the only safe default for
 * an authority switch is the one that still asks a person.
 */
export function approvalModeFor(settings: Settings, lookup: TargetLookup): ApprovalMode {
  return findTargetRow(settings, lookup)?.approvalMode ?? 'manual'
}

function deny(reason: GateReason): GateDecision {
  return { act: false, reason }
}

function review(reason: GateReason): GateDecision {
  return { act: true, mode: 'review', reason }
}

/** Gate one message. See the module comment for the precedence rules. */
export function gateReply(input: GateInput): GateDecision {
  const { settings, message, counters, loop } = input

  // 1. Hard offs, cheapest and most authoritative first.
  if (!settings.monitor.enabled) return deny('monitor_disabled')
  if (settings.monitor.paused) return deny('monitor_paused')

  const target = findTargetRow(settings, {
    messageKind: message.kind,
    threadKey: input.thread.key,
    targetId: input.thread.targetId,
  })
  if (!target) return deny('target_missing')
  if (!target.enabled) return deny('target_disabled')
  if (target.replyMode === 'off') return deny('target_off')

  if (matchesSenderId(settings.reply.blockedSenders, message.senderId)) {
    return deny('sender_blocked')
  }
  const allowed = settings.reply.allowedSenders
  if (allowed.length > 0 && !matchesSenderId(allowed, message.senderId)) {
    return deny('sender_not_allowed')
  }

  // A group message must address the assistant when either the target or the
  // global switch asks for it. Direct and at-me messages are always addressed.
  const requiresMention =
    message.conversationType === 'group' && (target.mentionOnly || settings.reply.requireMentionInGroups)
  if (requiresMention && !message.addressed) {
    return deny('not_addressed')
  }
  if (settings.reply.ignoreBroadcast && message.broadcast) return deny('broadcast')
  if (consecutiveCap(loop.consecutiveAiReplies)) return deny('loop_guard')

  // 2. Soft limits downgrade to review; nothing leaves the machine.
  const quiet = settings.monitor.quietHours
  if (
    quiet.enabled &&
    !settings.monitor.replyDuringQuiet &&
    isQuietHour(input.now.getHours(), quiet.start, quiet.end)
  ) {
    return review('quiet_hours')
  }
  if (!settings.reply.autoReply) return review('auto_reply_off')
  if (counters.hour >= settings.reply.maxPerConversationPerHour) return review('rate_limited')
  if (counters.gapMs < settings.reply.minGapSeconds * 1000) return review('min_gap')

  // 3. The target may still tighten an automatic reply, never loosen an off.
  if (target.replyMode === 'review') return review('target_review')

  return { act: true, mode: 'auto', reason: 'allowed' }
}
