/**
 * Browser-facing view models of the management API.
 *
 * These types describe wire values only. Host domain objects live in `src/core`;
 * the app layer maps one to the other. Keep this module free of Node and Zod
 * imports so the client bundle can import it safely.
 */
import type { PersonaSettings, SettingsBlock } from './settings.ts'
import type { ApprovalMode, PermissionPreset, ReplyMode, TargetKind } from './limits.ts'

export type HealthStatus = 'ok' | 'degraded' | 'error'

/**
 * The directory one target's conversations use.
 *
 * `ready` means one concrete directory exists (or is about to be provisioned)
 * for the target itself; `per-conversation` means the target is a global
 * subscription (`at-me`) or a send-only open id, so each conversation creates
 * its own workspace on its first message and there is no single path yet.
 */
export interface TargetWorkspace {
  readonly path: string | null
  readonly title: string
  readonly mode: 'ready' | 'per-conversation'
}

/** One configured channel target. */
export interface Target {
  readonly id: string
  readonly kind: TargetKind
  readonly label: string
  readonly enabled: boolean
  readonly mentionOnly: boolean
  readonly replyMode: ReplyMode
  /**
   * How a task captured from this target is decided.
   *
   * Optional on the wire: a host that predates the field sends no value, and the
   * panel must read that as `manual` rather than as an unknown mode.
   */
  readonly approvalMode?: ApprovalMode
  /** Read-only workspace projection; the panel never edits it. */
  readonly workspace?: TargetWorkspace
  readonly discoveredAt?: string
  readonly validatedAt?: string
}

/** A target proposed by discovery, before the user saves it. */
export interface TargetCandidate {
  readonly kind: TargetKind
  readonly id: string
  readonly label: string
  readonly description?: string
}

/** One target row submitted for validation. */
export interface TargetDraft {
  readonly kind: TargetKind
  readonly id: string
  readonly label?: string
}

/** Validation result for one target row. */
export interface TargetValidation {
  readonly target: TargetDraft
  readonly valid: boolean
  readonly error?: string
}

export interface TargetsView {
  readonly targets: readonly Target[]
  readonly supportedKinds: readonly TargetKind[]
}

export type ThreadKind = 'at-me' | 'group' | 'dm'

export interface ThreadSummary {
  readonly key: string
  readonly title: string
  readonly kind: ThreadKind
  readonly lastMessageAt: string
  readonly unreadCount: number
  readonly taskId: string | null
}

export interface MessageView {
  readonly id: string
  readonly threadKey: string
  readonly direction: 'incoming' | 'outgoing'
  readonly senderId: string
  readonly senderName: string
  readonly text: string
  readonly sentAt: string
}

export interface ThreadDetail {
  readonly thread: ThreadSummary
  readonly messages: readonly MessageView[]
  /** Cursor for an older page; null when the start of the thread is reached. */
  readonly nextBefore: string | null
}

/**
 * Task lifecycle. `awaiting-approval` is the only state an approved task may
 * leave for `queued`; `running` cannot be reached without an approved Approval.
 */
export type TaskStatus =
  | 'captured'
  | 'awaiting-approval'
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'rejected'
  | 'cancelled'
  | 'expired'

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired'

export interface Task {
  readonly id: string
  readonly title: string
  readonly status: TaskStatus
  readonly threadKey: string
  readonly createdAt: string
  readonly updatedAt: string
  readonly approvalId: string | null
}

export interface Approval {
  readonly id: string
  readonly taskId: string
  readonly status: ApprovalStatus
  readonly requestedAt: string
  readonly expiresAt: string
  readonly decidedAt: string | null
  readonly decidedBy: string | null
}

export interface TaskDetail {
  readonly task: Task
  readonly approval: Approval | null
  readonly messages: readonly MessageView[]
  /**
   * The result delivery of a succeeded task, when one was attempted.
   *
   * `null` means no delivery record exists (no manifest, or the run never
   * succeeded); a record whose `state` is `failed` is always a visible failure,
   * never a silent shortfall.
   */
  readonly delivery?: TaskDeliveryView | null
}

/**
 * Outcome of one whole file-delivery run.
 *
 * `failed` also covers a recipient whose conversation is `gone`: the file did
 * not reach the recipient, so the run did not do what the task asked.
 */
export type TaskDeliveryState = 'done' | 'skipped' | 'failed'

/** Outcome of one file handoff; `unknown` is never retried, `gone` is a failure. */
export type TaskDeliveryItemState = 'sent' | 'unknown' | 'failed' | 'gone' | 'skipped'

/** One file/recipient handoff as the task detail shows it. */
export interface TaskDeliveryItemView {
  readonly recipient: string
  readonly kind: 'user' | 'group'
  /** Workspace-relative file name; `*` marks a recipient-resolution failure. */
  readonly file: string
  readonly state: TaskDeliveryItemState
  /** Stable failure code, when the item failed. */
  readonly error?: string
}

/** How many items ended in each state. */
export interface TaskDeliveryCountsView {
  readonly sent: number
  readonly unknown: number
  readonly failed: number
  readonly gone: number
  readonly skipped: number
}

/** The delivered (or refused) files of one succeeded task. */
export interface TaskDeliveryView {
  readonly state: TaskDeliveryState
  /** Stable code explaining a skip or a whole-run failure. */
  readonly reason?: string
  readonly counts: TaskDeliveryCountsView
  /**
   * Recipients this run handled.
   *
   * A run that reached resolution lists the recipients actually resolved to an
   * address, including a run that later ends `failed` because items failed. A
   * whole-run skip or a failure before any upload lists the safely screened
   * offered recipients instead, which may still be unresolved names; a refused
   * manifest lists none.
   */
  readonly recipients: readonly { readonly kind: 'user' | 'group'; readonly label: string }[]
  /**
   * Workspace-relative files this run handled.
   *
   * A run that reached sending lists the canonical relative paths it attempted,
   * de-duplicated by real file. A whole-run skip or a failure before any upload
   * lists the safely screened offered files instead, which are relative but may
   * not have been realpath-validated or de-duplicated yet; a refused manifest
   * lists none.
   */
  readonly files: readonly string[]
  readonly items: readonly TaskDeliveryItemView[]
  readonly startedAt?: string
  readonly finishedAt?: string
}

export interface ThreadsPage {
  readonly items: readonly ThreadSummary[]
  readonly nextOffset: number | null
}

export interface TasksPage {
  readonly items: readonly Task[]
  readonly nextOffset: number | null
}

export interface ApprovalDecisionResult {
  readonly task: Task
  readonly approval: Approval
}

export interface AuditEntry {
  readonly id: string
  readonly at: string
  readonly actor: string
  readonly action: string
  readonly target: string
  readonly outcome: 'ok' | 'denied' | 'failed'
  readonly detail?: string
}

export interface AuditPage {
  readonly items: readonly AuditEntry[]
  readonly nextOffset: number | null
}

export interface HealthCheck {
  readonly id: string
  readonly status: HealthStatus
  readonly detail: string
  readonly observedAt: string
}

export interface Health {
  readonly ok: boolean
  readonly status: HealthStatus
  readonly checks: readonly HealthCheck[]
  readonly dws: {
    readonly binaryPath: string
    readonly available: boolean
    readonly authenticated: boolean | null
  }
}

/** One subscription target's live state, as `GET channel` reports it. */
export interface ChannelTargetHealthView {
  readonly targetId: string
  readonly kind: TargetKind
  readonly label?: string
  readonly state: 'starting' | 'ready' | 'stopped' | 'failed' | 'orphaned'
  readonly restarts: number
  readonly readyAt?: string
  /** Redacted, single-line reason of the last failure or server rejection. */
  readonly lastError?: string
}

/** Per-target subscription health for the channel panel. */
export interface ChannelHealthView {
  readonly state: 'stopped' | 'starting' | 'ready' | 'degraded'
  readonly running: boolean
  readonly targets: readonly ChannelTargetHealthView[]
}

/** Live state of one configured local knowledge-base MCP server. */
export type KnowledgeServerState = 'unknown' | 'ready' | 'error' | 'unconfigured' | 'disabled'

/** One knowledge-base server as `GET knowledge` reports it; the API key never crosses the wire. */
export interface KnowledgeServerStatusView {
  readonly id: string
  readonly name: string
  readonly enabled: boolean
  readonly url: string
  readonly auth: 'none' | 'header' | 'bearer'
  readonly tool: string
  readonly state: KnowledgeServerState
  readonly tools?: readonly string[]
  readonly latencyMs?: number
  readonly checkedAt?: string
  readonly lastError?: string
}

/** Knowledge-base switch plus every configured server's last known state. */
export interface KnowledgeView {
  readonly enabled: boolean
  readonly servers: readonly KnowledgeServerStatusView[]
  readonly checkedAt: string | null
}

/** Body of `POST knowledge/test`; omitting `serverId` tests every enabled server. */
export interface KnowledgeTestRequest {
  readonly serverId?: string
}

/** Connectivity and tool-discovery result for one knowledge-base server. */
export interface KnowledgeServerTestView {
  readonly id: string
  readonly ok: boolean
  readonly latencyMs: number
  readonly tools: readonly string[]
  readonly toolFound: boolean
  readonly checkedAt: string
  readonly error?: string
}

export interface KnowledgeTestResult {
  readonly results: readonly KnowledgeServerTestView[]
}

/** Body of `POST knowledge/search`. */
export interface KnowledgeSearchRequest {
  readonly query: string
}

/** Per-server outcome of one knowledge query; failures are reported, never thrown. */
export interface KnowledgeSearchServerView {
  readonly id: string
  readonly ok: boolean
  readonly latencyMs: number
  readonly error?: string
}

/**
 * Merged knowledge-base answer for one query.
 *
 * Degradation is normal, not exceptional: the reply path keeps the web-search
 * facts and lists the surviving servers, so `reason` explains why results are
 * incomplete instead of failing the request.
 */
export interface KnowledgeSearchResult {
  readonly query: string
  readonly degraded: boolean
  readonly reason?: 'disabled' | 'unconfigured' | 'empty' | 'timeout' | 'aborted' | 'error' | 'partial'
  readonly facts: readonly string[]
  readonly documents: readonly string[]
  readonly servers: readonly KnowledgeSearchServerView[]
}

export interface Overview {
  readonly generatedAt: string
  readonly monitor: {
    readonly enabled: boolean
    readonly paused: boolean
    readonly running: boolean
  }
  readonly counts: {
    readonly targets: number
    readonly threads: number
    readonly tasks: number
    readonly awaitingApproval: number
  }
  readonly health: Health
}

/** Successful `GET /whale-chan/api/state` payload. */
export interface StateView {
  readonly ok: true
  readonly name: string
  readonly version: string
  readonly stateDir: string
  readonly startedAt: string
}

/** Settings value and its optimistic-concurrency revision. */
export interface SettingsBlockView {
  readonly block: SettingsBlock
  readonly value: unknown
  readonly revision: number
}

export interface SettingsView {
  readonly blocks: Readonly<Record<SettingsBlock, SettingsBlockView>>
  readonly revision: number
}

/**
 * One shipped persona template the owner can load into the persona draft.
 *
 * Presets are data, never defaults: loading one only fills the local draft, and
 * the existing `PUT settings/persona` remains the only way to persist it.
 */
export interface PersonaPreset {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly persona: PersonaSettings
}

export interface PersonaView {
  readonly persona: PersonaSettings
  readonly revision: number
  /** Frozen default persona: a label with no character content; a fresh install uses it. */
  readonly defaults: PersonaSettings
  /** Shipped persona templates: the blue-white whale maid and after-sales support engineer. */
  readonly presets: readonly PersonaPreset[]
}

export interface MonitorPauseResult {
  readonly paused: boolean
}

export interface DiscoverTargetsResult {
  readonly candidates: readonly TargetCandidate[]
}

export interface ValidateTargetsResult {
  readonly results: readonly TargetValidation[]
}

/** Body of `POST targets/:id/archive-sessions`; omitting it archives inactive sessions only. */
export interface ArchiveTargetSessionsRequest {
  readonly stopActivity?: boolean
}

/**
 * One reason a session counts as active, normalized for the wire.
 *
 * The host's activity families are provider-declared, so only the stable shape
 * crosses the API: a family name and its optional per-item identities. Unknown
 * fields are dropped rather than forwarded.
 */
export interface ArchivedSessionActivity {
  readonly kind: string
  readonly items?: readonly { readonly id: string; readonly label?: string }[]
}

/** One session the host refused to archive because it is still active. */
export interface RefusedArchivedSession {
  readonly sessionId: string
  readonly activity: readonly ArchivedSessionActivity[]
}

/** One session whose archive attempt failed for a reason other than activity or absence. */
export interface FailedArchivedSession {
  readonly sessionId: string
  readonly error: string
}

/**
 * What one target-wide archive pass did.
 *
 * Every candidate appears in exactly one of `archived`, `alreadyArchived`,
 * `refused`, `missing` or `failed`, so a caller can report the outcome without
 * guessing. `replySessionRotated` is derived from the host's archive set after
 * the pass, never from whether this call *tried* to archive the current
 * replier: the next message uses `nextReplySessionId`.
 */
export interface ArchiveTargetSessionsResult {
  readonly targetId: string
  readonly threadKey: string
  readonly workspace: { readonly path: string; readonly title: string }
  readonly archived: readonly string[]
  readonly alreadyArchived: readonly string[]
  readonly refused: readonly RefusedArchivedSession[]
  readonly missing: readonly string[]
  readonly failed: readonly FailedArchivedSession[]
  readonly replySessionRotated: boolean
  readonly nextReplySessionId: string
  readonly stopActivity: boolean
  /**
   * Whether the candidate cap cut the set.
   *
   * A conversation with a pathological number of sessions is processed only up
   * to a bounded prefix of the sorted candidate set; the panel must say that
   * only that prefix was handled, and `candidateCount` reports how many distinct
   * sessions the enumeration actually found.
   */
  readonly truncated: boolean
  /** Distinct sessions the enumeration found, before the cap. */
  readonly candidateCount: number
}

export interface SettingsUpdateResult {
  readonly block: SettingsBlock
  readonly value: unknown
  readonly revision: number
}

export interface TaskActionRequest {
  readonly reason?: string
}

export interface ApproveTaskRequest {
  readonly approvalId?: string
}

export interface DiscoverTargetsRequest {
  readonly kind: TargetKind
  readonly query?: string
}

export interface ValidateTargetsRequest {
  readonly targets: readonly TargetDraft[]
}

export interface SettingsUpdateRequest {
  readonly value: Record<string, unknown>
  /** Required optimistic-concurrency token; missing revisions are rejected. */
  readonly revision: number
}

export interface PermissionPresetView {
  readonly id: PermissionPreset
  readonly label: string
}

/**
 * One drafted reply waiting in the human review inbox.
 *
 * The draft is a verbatim projection of the persisted draft and the target is
 * derived only from the persisted message and thread. `target` is absent when
 * that context cannot prove one; the card stays visible so it can still be
 * rejected. `history.status='unavailable'` is a degraded read, not "no history".
 */
export interface ReviewItem {
  readonly id: string
  readonly draft: {
    readonly text: string
    readonly researched: boolean
    readonly sources: readonly string[]
  }
  readonly target: ReviewTarget | null
  readonly history: {
    readonly status: 'ok' | 'unavailable'
    readonly items: readonly ReviewHistoryItem[]
  }
  readonly createdAt: string
  readonly updatedAt: string
}

/** The read-only send target derived from the persisted message and thread. */
export interface ReviewTarget {
  readonly title: string
  readonly conversationType: 'group' | 'dm'
  readonly threadKey: string
  readonly targetId: string
  readonly conversationId: string
  /** The direct peer's address, present only when a dm thread proves one. */
  readonly peer?: string
}

/** One persisted message shown around a review item. */
export interface ReviewHistoryItem {
  readonly id: string
  readonly direction: 'incoming' | 'outgoing'
  readonly authorId: string
  readonly authorName: string
  readonly text: string
  readonly at: string
}

/** One keyset page of the review inbox, newest `updatedAt` first. */
export interface ReviewPage {
  readonly items: readonly ReviewItem[]
  readonly nextCursor: string | null
}

/** Outcome of approving or rejecting one drafted reply. */
export interface ReviewAction {
  readonly decisionId: string
  readonly action: 'approved' | 'rejected'
  readonly status: 'sending' | 'rejected'
  readonly outboundId: string | null
}
