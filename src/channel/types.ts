/**
 * Values the dws channel shares with its callers.
 *
 * Everything here is a plain value or a narrow function type: the channel
 * adapter never imports the app layer or `@deepseek-ai/*`, so the host can
 * compose it directly. Domain types come from `src/core`, which stays free of
 * Node built-ins.
 */
import type { InboundMessage } from '../core/model.ts'
import type { TargetKind } from '../shared/limits.ts'

/**
 * One explicit subscription target.
 *
 * `id` is the conversation identifier the `dws` contract names for the kind:
 * the `openConversationId` of a group, the `userId` of a one-to-one peer (or
 * `open:<openDingTalkId>` when only the open id is known), and a stable
 * operator-chosen key for the global at-me subscription.
 */
export interface DwsTarget {
  readonly kind: TargetKind
  readonly id: string
  readonly label?: string
  /** Whether the decision layer should require an explicit mention before replying. */
  readonly mentionOnly: boolean
  readonly enabled: boolean
}

/**
 * Concrete kind of one delivered message.
 *
 * `all` is only a logical target kind: every event it produces is normalized to
 * `group` (from the group-all stream) or `dm` (from the one-to-one-all stream),
 * never to `all`. Existing code that switches on message/thread kind therefore
 * keeps working without a third branch.
 */
export type DeliveryKind = 'at-me' | 'group' | 'dm'

/**
 * One physical `dws event consume` subscription stream.
 *
 * A plain target is one stream named after its kind. The `all` logical target
 * expands into two independent single-event-key streams: `all-group` and
 * `all-dm`, each with its own child process, ready line and subscribe id.
 */
export type SubscriptionStream = DeliveryKind | 'all-group' | 'all-dm'

/**
 * One physical subscription: exactly one event key, one process, one
 * `subscribe_id`. Built by `subscriptionSpecs` in `targets.ts`, which is the
 * single source shared by the supervisor and by dry-run validation.
 */
export interface SubscriptionSpec {
  /** Stable identity of this physical subscription (`<targetKey>` or `<targetKey>#group|#dm`). */
  readonly key: string
  /** The logical target that owns the subscription; for `all`, id is `@all`. */
  readonly target: DwsTarget
  readonly stream: SubscriptionStream
  /** Concrete kind every event of this stream normalizes to. */
  readonly messageKind: DeliveryKind
  readonly eventKey: string
  readonly args: readonly string[]
}

/** One accepted inbound message; the channel emits exactly the core model. */
export type ChannelEvent = InboundMessage

/** Outcome of one delivery attempt: `sent`, `failed`, `gone`, `unknown` or `skipped`. */
export type SendResult = 'sent' | 'unknown' | 'failed' | 'gone' | 'skipped'

/** Lifecycle of one per-target subscription process. */
export type ProcessState = 'starting' | 'ready' | 'stopped' | 'failed' | 'orphaned'

/** Health of one target subscription, safe to show in a panel. */
export interface TargetHealth {
  readonly targetId: string
  readonly kind: TargetKind
  readonly label?: string
  readonly state: ProcessState
  /** `subscribe_id` reported by the ready line, when the process reported one. */
  readonly subscribeId?: string
  /** Consecutive restart attempts since the last successful ready. */
  readonly restarts: number
  readonly readyAt?: string
  /** Redacted, single-line description of the last failure. */
  readonly lastError?: string
  /** Accepted messages waiting for the sink, and lines rejected by normalization. */
  readonly pending: number
  readonly malformed: number
  /** Executable actually spawned; a Windows shim is resolved here, never a secret. */
  readonly command?: string
}

/** Aggregate channel health. */
export interface ChannelHealth {
  readonly state: 'stopped' | 'starting' | 'ready' | 'degraded'
  readonly running: boolean
  readonly targets: readonly TargetHealth[]
}

/** One conversation the discovery commands found. */
export interface TargetCandidate {
  readonly kind: 'group' | 'dm'
  readonly id: string
  readonly label: string
  /**
   * Human-readable identity detail for the confirmation panel.
   *
   * A one-to-one contact may expose both a `userId` and an `openDingTalkId`;
   * the description helps a person confirm the right contact. It is never
   * parsed back into an address.
   */
  readonly description?: string
  readonly source: 'chat-search' | 'contact-search'
}

/** Result of a non-destructive `--dry-run` validation. */
export interface ValidateResult {
  readonly valid: boolean
  readonly error?: string
}

/** Read-only authentication probe; never carries a token or an account id. */
export interface AuthState {
  readonly available: boolean
  readonly version?: string
  readonly authenticated: boolean
  readonly tokenValid: boolean
  readonly expiresAt?: string
  /**
   * The authorized account id, when `auth status` reports one.
   *
   * This is the only value in this module that identifies a person. It is
   * returned to the host so it can be passed back as `ownerUserId`; it is never
   * logged, persisted by the channel, or written into documentation.
   */
  readonly userId?: string
  /**
   * The authorized account's display name, when reported.
   *
   * Used only to recognize the owner's `@nick` in flattened group text; it is
   * returned to the host so it can be passed back as `ownerNick`, and is never
   * logged or persisted by the channel.
   */
  readonly userName?: string
}

/** Minimal logger seam; every message is expected to be already redacted. */
export interface ChannelLogger {
  debug(message: string): void
  info(message: string): void
  warn(message: string): void
  error(message: string): void
}

/**
 * One message of a target conversation's read-only history.
 *
 * `at` is an ISO-8601 instant and `outgoing` identifies a message sent by the
 * assistant/webhook rather than a person. Legal rows without a readable body
 * (media/system messages) are skipped while the rest of the history is still
 * returned; only structural damage or a cross-conversation response fails the
 * whole read.
 */
export interface ChatHistoryMessage {
  readonly id: string
  readonly conversationId: string
  readonly senderId: string
  readonly senderName: string
  readonly text: string
  readonly at: string
  readonly outgoing: boolean
}

/**
 * The target conversation whose read-only history is requested.
 *
 * A group is addressed by its `openConversationId`; a direct message is
 * addressed by its peer (`open:<openDingTalkId>` or a userId), not by the
 * stored event conversation id. `conversationId` on a dm target is optional
 * display context from the persisted thread.
 */
export type ChatHistoryTarget =
  | { readonly kind: 'group'; readonly conversationId: string }
  | { readonly kind: 'dm'; readonly peer: string; readonly conversationId?: string }

/** Why a raw line was not turned into an event. */
export type SkipReason = 'self' | 'broadcast' | 'empty' | 'malformed' | 'unsupported'

/** One completed one-shot dws invocation. */
export interface CommandResult {
  readonly code: number | null
  readonly signal: string | null
  readonly stdout: string
  readonly stderr: string
  readonly timedOut: boolean
  /** Spawn-level failure such as a missing executable, already redacted. */
  readonly error?: string
}

/** Per-invocation options shared by one-shot commands. */
export interface CommandRunOptions {
  readonly timeoutMs?: number
  /** Directory the child runs in; defaults to the runner's configured cwd. */
  readonly cwd?: string
}

/** Options for a one-shot command whose input travels on stdin. */
export interface CommandRunWithInputOptions extends CommandRunOptions {
  /**
   * Raw UTF-8 text delivered to the child's stdin through EOF.
   *
   * It is never trimmed and no newline is added or removed, so the caller owns
   * the exact payload. An empty string still opens stdin and closes it at once.
   */
  readonly stdin: string
}

/** Runs one dws command with an argument array; the only seam tests replace. */
export interface CommandRunner {
  run(args: readonly string[], options?: CommandRunOptions): Promise<CommandResult>
  /**
   * Optional so existing test doubles that only implement `run` stay valid;
   * the production runner from `createRunner` always provides this. Callers
   * that need stdin must check that this method exists and fail closed; they
   * must never fall back to `run` or pass the body through argv.
   */
  runWithInput?(args: readonly string[], options: CommandRunWithInputOptions): Promise<CommandResult>
}

/**
 * Where one produced file is handed to.
 *
 * It is deliberately narrower than `DwsTarget`: a file goes to one concrete
 * conversation or one person, never to the global at-me subscription. A `dm`
 * peer id keeps the `open:<openDingTalkId>` convention, so the same
 * `parsePeerAddress` decides between `--user` and `--open-dingtalk-id`.
 */
export type FileSendTarget =
  | { readonly kind: 'group'; readonly conversationId: string }
  | { readonly kind: 'dm'; readonly peerUserId: string }

/** One file send: the target, the absolute local path and its idempotency key. */
export interface FileSendRequest {
  readonly target: FileSendTarget
  /** Absolute path of a file the caller already validated. */
  readonly filePath: string
  readonly idempotencyKey: string
}
