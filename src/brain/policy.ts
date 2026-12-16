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
 * WS22 adds a logical `all` target that receives every group and every
 * one-to-one message. The row governing a message is resolved from the
 * message's own source (`sourceTargetId`), its concrete kind, whether it is
 * addressed and the sender identifiers — not from whichever target happened to
 * create the thread first. All of that is derived from the one pure
 * `targetLookupOf` helper so the reply gate, the task approval mode and the
 * pre-classification mention gate cannot disagree.
 *
 * The gate decides replies only. It grants no task authority: a captured task is
 * decided by its target's `approvalMode` (`approvalModeFor` below), and this
 * module only resolves that mode — it never approves or rejects a task itself.
 */
import { ALL_TARGET_ID } from '../shared/limits.ts'
import type { ApprovalMode, TargetKind } from '../shared/limits.ts'
import type { Settings, TargetRow } from '../shared/settings.ts'
import { consecutiveCap } from './loop-guard.ts'
import type { BrainMessageKind, GateDecision, GateInput, GateMessage, GateReason, GateThread } from './types.ts'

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
 * Everything that selects the target row governing one message.
 *
 * They are separate from `GateInput` because a caller that is not gating a
 * reply still needs the same precedence: the task path resolves a captured
 * task's target row to its approval mode, and the pre-classification mention
 * gate asks whether that same row is an enabled `all` row. All three must agree.
 */
export interface TargetLookup {
  /** Concrete normalized kind of this message; never `all`. */
  readonly messageKind: BrainMessageKind
  /** The normalized conversation key, `group:<cid>` / `dm:<peer>`. */
  readonly threadKey: string
  /** The row that created the thread (or an old caller's only row selector). */
  readonly targetId: string
  /**
   * The row that delivered this message (`message.targetId`). When omitted it
   * equals `targetId`, which keeps the historical three-field callers and their
   * tests on the old precedence.
   */
  readonly sourceTargetId?: string
  /** Whether the channel decided the message directly addresses the assistant. */
  readonly addressed?: boolean
  /** Sender identity used to match an explicit dm row for a full-context message. */
  readonly sender?: { readonly userId: string; readonly openDingTalkId?: string }
}

/** The shared structural subset of `BrainMessage` and `GateMessage` used to build a lookup. */
export interface TargetLookupMessage {
  readonly kind: BrainMessageKind
  readonly sourceTargetId?: string
  readonly addressed: boolean
  readonly senderId: string
  readonly senderOpenDingTalkId?: string
}

/**
 * Build the one lookup shape from a message plus its thread.
 *
 * This is the only construction of a `TargetLookup` on the new paths: the reply
 * gate, the task-approval resolution and the pre-classification mention gate
 * all start here, so they cannot drift apart. An old message without a
 * `sourceTargetId` falls back to the thread's creator row.
 */
export function targetLookupOf(
  message: TargetLookupMessage,
  thread: Pick<GateThread, 'key' | 'targetId'>,
): TargetLookup {
  const openDingTalkId = message.senderOpenDingTalkId?.trim()
  return {
    messageKind: message.kind,
    threadKey: thread.key,
    targetId: thread.targetId,
    sourceTargetId: message.sourceTargetId ?? thread.targetId,
    addressed: message.addressed,
    sender: {
      userId: message.senderId,
      ...(openDingTalkId !== undefined && openDingTalkId !== '' ? { openDingTalkId } : {}),
    },
  }
}

/** The legacy precedence shared by every path that never had an `all` target. */
function legacyTargetRow(rows: readonly TargetRow[], lookup: TargetLookup): TargetRow | undefined {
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
 * The target row governing one message (WS22 precedence, see docs/002).
 *
 * - A `messageKind === 'at-me'` event keeps the historical rule: the first
 *   at-me row (no enabled filter), else the conversation's group row, else the
 *   creator row.
 * - While the `all` row is **active** (`allActive === true`), only **enabled**
 *   explicit rows can override it; a disabled explicit row is ignored so the
 *   `all` row takes over (disabling an old target no longer blocks coverage):
 *   - group: when addressed and an enabled at-me row exists, that row wins for
 *     every source (all-group, explicit group or at-me) so the streams resolve
 *     identically. Otherwise the conversation's first **enabled** explicit group
 *     row wins, else the `all` row. A disabled at-me/group row never overrides
 *     and never yields `target_disabled` in this state.
 *   - dm: the creator-bound explicit dm row only when **enabled**, else the first
 *     **enabled** explicit dm row whose id (without an optional `open:` prefix)
 *     equals the peer in the thread key, the sender's userId or the sender's
 *     open id, else the `all` row. The all-dm residual case of a bare-userId row
 *     with an open-id-only first message cannot be proven here and safely falls
 *     to `all`.
 * - When `allActive === false` (all row absent or disabled) the historical rule
 *   is preserved exactly, including for a persisted `@all` source: explicit rows
 *   win regardless of `enabled` (a disabled governed row yields
 *   `target_disabled`), enabled at-me still overrides addressed messages in
 *   full context, and the `all` row (disabled, or absent) is the fallback. An
 *   old three-field lookup outside full context is untouched.
 */
export function findTargetRow(settings: Settings, lookup: TargetLookup): TargetRow | undefined {
  const rows = settings.targets.rows
  if (lookup.messageKind === 'at-me') return legacyTargetRow(rows, lookup)

  const allRow = rows.find((row) => row.kind === 'all')
  const allActive = allRow?.enabled === true
  const sourceTargetId = lookup.sourceTargetId ?? lookup.targetId
  const fromAll = sourceTargetId === ALL_TARGET_ID

  // While the all row is active only enabled explicit rows may override it.
  // With all inactive this predicate is always true, preserving the old path.
  const overridesAll = (row: TargetRow): boolean => !allActive || row.enabled === true

  if (lookup.messageKind === 'group') {
    const fullContext = allActive || fromAll
    if (lookup.addressed === true && fullContext) {
      const override = rows.find((row) => row.kind === 'at-me' && row.enabled === true)
      if (override !== undefined) return override
    }
    if (lookup.threadKey.startsWith('group:')) {
      const conversationId = lookup.threadKey.slice('group:'.length).trim()
      if (conversationId !== '') {
        const byConversation = rows.find(
          (row) => row.kind === 'group' && row.id.trim() === conversationId && overridesAll(row),
        )
        if (byConversation !== undefined) return byConversation
      }
    }
    if (fromAll || allActive) return allRow
    return rows.find((row) => row.id === lookup.targetId)
  }

  // A concrete dm message.
  if (allActive || fromAll || lookup.targetId === ALL_TARGET_ID) {
    // a. The thread was created by an explicit dm row: keep that binding.
    // The lookup is restricted to dm rows: an earlier non-dm row that happens
    // to share the id (for example an at-me marker row with id === targetId)
    // must not mask the dm row this thread is bound to. While all is active a
    // disabled bound row no longer holds the thread; the all row takes over.
    const bound = rows.find((row) => row.id === lookup.targetId && row.kind === 'dm' && overridesAll(row))
    if (bound !== undefined) return bound
    // b. First explicit dm row in settings order whose id proves this peer.
    const peer = lookup.threadKey.startsWith('dm:') ? lookup.threadKey.slice('dm:'.length).trim() : ''
    const identities = new Set(
      [peer, lookup.sender?.userId.trim() ?? '', lookup.sender?.openDingTalkId?.trim() ?? ''].filter(
        (value) => value.length > 0,
      ),
    )
    if (identities.size > 0) {
      const matched = rows.find((row) => {
        if (row.kind !== 'dm' || !overridesAll(row)) return false
        const id = row.id.trim()
        if (id.length === 0) return false
        const bare = id.startsWith('open:') ? id.slice('open:'.length).trim() : id
        return bare.length > 0 && identities.has(bare)
      })
      if (matched !== undefined) return matched
    }
    // c. Full context falls back to the all row.
    if (allActive || fromAll) return allRow
    // d. Thread created by `@all` while no all row exists and nothing matched.
    return undefined
  }

  return rows.find((row) => row.id === lookup.targetId)
}

/**
 * Pre-classification mention gate for the full-conversations mode.
 *
 * Answers only one question: may this group message be stopped *before* the
 * classifier because the row that governs it is an enabled `all` row that
 * requires a mention the message does not have? The governing row is resolved
 * by the same `findTargetRow` the reply gate and approval mode use, so the
 * answer is deterministic for the message regardless of which subscription
 * stream happened to deliver it first:
 *
 * - A message governed by an enabled explicit group row is never stopped here;
 *   it keeps the existing classify-then-gate behaviour and can still capture
 *   tasks. While the all row is active, a disabled explicit group row is ignored
 *   by findTargetRow, so the enabled all row governs: an unaddressed message is
 *   stopped here when the all row requires a mention and is never let through
 *   by this gate. When the all row is inactive a disabled explicit group row
 *   still governs through the legacy path and is not stopped here.
 * - A disabled or absent all row never stops anything here; the existing
 *   post-classification `target_disabled`/`target_missing` semantics remain.
 * - Addressed group messages, dms and ordinary at-me events are never stopped.
 * - No replyMode, approvalMode or sender list is consulted: those stay in the
 *   reply gate after classification.
 */
export function earlyGateForGroup(settings: Settings, lookup: TargetLookup): 'not_addressed' | undefined {
  if (lookup.messageKind !== 'group' || lookup.addressed !== false) return undefined
  const governed = findTargetRow(settings, lookup)
  if (governed === undefined || governed.kind !== 'all' || !governed.enabled) return undefined
  return governed.mentionOnly || settings.reply.requireMentionInGroups ? 'not_addressed' : undefined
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

  const target = findTargetRow(settings, targetLookupOf(message, input.thread))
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
