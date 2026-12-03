/**
 * The `deliver` effect: turn one task's parsed manifest into real file sends.
 *
 * Layering is deliberate. The executor only *parses* the manifest a worker
 * appended to its report; it never sends. This handler owns the orchestration
 * and the app layer's only outbound call is `ChannelRuntime.sendFile`. The
 * channel is the only layer that starts `dws`.
 *
 * The run is fail-closed and idempotent:
 *
 * 1. Only a succeeded task with no finished summary is eligible; a repeated
 *    effect therefore does nothing.
 * 2. Every file is validated against the assignment workspace **before** the
 *    first upload. A single bad path refuses the whole run: sending the other
 *    files would be a silent partial success.
 * 3. Recipients are resolved to concrete addresses first (an explicit id, or a
 *    unique display-name match), then de-duplicated by the resolved address.
 *    The manifest parser already merged exact repeats; this second pass merges
 *    the same person written two different ways.
 * 4. Each file slot is recorded as `sending` before the upload and rewritten
 *    with the channel's verdict. An existing slot — including a `sending` one
 *    left by a crash — is never retried: an unprovable delivery is reported as
 *    `unknown`, not risked twice. The effects queue reclaims a row a previous
 *    process left `running`, so this handler runs again after a restart.
 * 5. A channel that is not attached yet is not a failure: the attempt throws
 *    `Later` and stays `waiting`, because a channel usually starts seconds
 *    later and losing the files would be permanent.
 * 6. A failed item never throws. Only a storage-level failure escapes, which is
 *    the queue's business to retry.
 *
 * Failure is data: the summary and one audit event per item make every refused
 * path, unresolved recipient and failed send visible in the panel. A recipient
 * marked `gone` is a failure too: the file was not delivered to it.
 */
import { realpath, stat } from 'node:fs/promises'
import { isAbsolute, normalize, relative, resolve, sep } from 'node:path'
import type { Clock, Engine } from '../core/index.ts'
import type { ExecutorLogger } from '../executor/index.ts'
import type { DeliveryManifest, DeliveryRecipient } from '../shared/delivery.ts'
import type { TargetCandidate } from '../shared/models.ts'
import type { ChannelFileRequest, ChannelFileTarget, ChannelRuntime, ChannelSendDetail } from './channel-runtime.ts'
import type {
  DeliveryItemRecord,
  DeliveryItemState,
  DeliveryRecipientView,
  DeliveryStore,
  DeliverySummaryItem,
  DeliverySummaryItemState,
  DeliverySummaryRecord,
  DeliverySummaryState,
} from './delivery-store.ts'
import { Later, type Effects } from './effects.ts'
import type { SettingsService } from './settings.ts'
import type { Store } from './store.ts'

/** Stable code recorded when a file path leaves the task workspace. */
export const DELIVERY_OUTSIDE_WORKSPACE = 'file_outside_workspace'
/** Stable code recorded when a manifest path names nothing readable. */
export const DELIVERY_FILE_MISSING = 'file_missing'
/** Stable code recorded when a manifest path is not a regular file. */
export const DELIVERY_FILE_NOT_REGULAR = 'file_not_regular'
/** Stable code recorded when a file exceeds `settings.delivery.maxFileBytes`. */
export const DELIVERY_FILE_TOO_LARGE = 'file_too_large'
/** Stable code recorded when a defensive payload row names an unsafe file. */
export const DELIVERY_UNSAFE_PATH = 'delivery_unsafe_path'
/**
 * How long a delivery waits before retrying while no channel is attached.
 *
 * The runtime starts the channel right after the queue, so the first retry
 * usually succeeds; polling every second while a deployment intentionally runs
 * without a channel would just churn the queue and the health counters.
 */
export const DELIVERY_CHANNEL_WAIT_MS = 30_000

/** Payload the task path stages for one delivery. */
export interface DeliverPayload {
  readonly taskId?: string
  readonly assignmentId?: string
  /** The parsed manifest; absent when the worker asked for nothing. */
  readonly manifest?: DeliveryManifest
  /** Why a manifest that *was* present was refused (a stable `delivery_*` code). */
  readonly error?: string
}

export interface DeliveryEffectDeps {
  readonly engine: Engine
  readonly store: Store
  readonly settings: SettingsService
  readonly delivery: DeliveryStore
  /** The running channel, when one is attached; never imported from `src/channel`. */
  readonly channel: () => ChannelRuntime | undefined
  readonly clock: Clock
  readonly logger?: ExecutorLogger
}

/** The stable-code shape a refused-manifest reason must have. */
const DELIVERY_CODE = /^delivery_[a-z0-9_]+$/

/**
 * Keep a refused-manifest reason to a stable code.
 *
 * The task path forwards the parser's own `delivery_*` code. A defensive row
 * could put anything there, including a path; only a code is recorded, so a
 * summary or audit row can never echo it back.
 */
function stableDeliveryCode(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  return DELIVERY_CODE.test(value) ? value : 'delivery_refused'
}

/** One recipient after address resolution. */
interface ResolvedRecipient {
  /** Index in the manifest's recipient array; the item key uses it verbatim. */
  readonly index: number
  readonly target: ChannelFileTarget
  readonly kind: 'user' | 'group'
  readonly label: string
}

type Resolution =
  | { readonly ok: true; readonly target: ChannelFileTarget; readonly label: string }
  | { readonly ok: false; readonly reason: string }

/** One validated file: the manifest's relative name plus the path actually sent. */
interface ValidatedFile {
  readonly relative: string
  readonly absolute: string
}

type FileValidation = { readonly files: readonly ValidatedFile[] } | { readonly reason: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readString(value: unknown, key: string): string | undefined {
  if (!isRecord(value)) return undefined
  const found = value[key]
  return typeof found === 'string' && found.length > 0 ? found : undefined
}

/** The label a recipient is shown under, before and after resolution. */
function recipientLabel(recipient: DeliveryRecipient): string {
  return (
    recipient.name ??
    (recipient.kind === 'user' ? (recipient.userId ?? recipient.openDingTalkId) : recipient.conversationId) ??
    ''
  )
}

function recipientView(recipient: DeliveryRecipient): DeliveryRecipientView {
  return { kind: recipient.kind, label: recipientLabel(recipient) }
}

/** What the defensive payload reader found: a manifest, a refusal, or nothing. */
type ManifestRead = { readonly manifest: DeliveryManifest } | { readonly error: string } | undefined

/** The parser's bounds, repeated here because a defensive row is not trusted. */
export interface DeliveryManifestLimits {
  readonly maxRecipients: number
  readonly maxFiles: number
}

const NAME_MAX = 80
const ID_MAX = 256
const FILE_PATH_MAX = 260
/** C0 control characters and DEL: never valid in a recipient or a file name. */
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/

/**
 * Read the manifest back out of the queued payload.
 *
 * The task path forwards the parser's own result, so this is a shape check for
 * an old or hand-written row. It repeats the parser's invariants — bounds,
 * control characters, identifier leading `-`, and the workspace-relative file
 * rules — so a defensive row can never smuggle an over-limit manifest, an
 * option-looking recipient or an absolute path into a summary, an audit row or
 * a send. Any violation refuses the whole manifest as a visible skip.
 */
function readManifest(value: unknown, limits: DeliveryManifestLimits): ManifestRead {
  if (value === undefined || value === null) return undefined
  if (!isRecord(value)) return { error: 'delivery_invalid_shape' }
  const rawRecipients = value['recipients']
  const rawFiles = value['files']
  if (!Array.isArray(rawRecipients) || !Array.isArray(rawFiles)) return { error: 'delivery_invalid_shape' }
  if (rawRecipients.length === 0 || rawFiles.length === 0) return { error: 'delivery_invalid_shape' }
  if (rawRecipients.length > limits.maxRecipients) return { error: 'delivery_too_many_recipients' }
  if (rawFiles.length > limits.maxFiles) return { error: 'delivery_too_many_files' }
  const recipients: DeliveryRecipient[] = []
  for (const entry of rawRecipients) {
    const recipient = readRecipient(entry)
    if (recipient === undefined) return { error: 'delivery_invalid_shape' }
    recipients.push(recipient)
  }
  const files: string[] = []
  for (const entry of rawFiles) {
    if (typeof entry !== 'string') return { error: 'delivery_invalid_shape' }
    const file = safeRelativeFile(entry)
    if (file === undefined) return { error: DELIVERY_UNSAFE_PATH }
    files.push(file)
  }
  return { manifest: { recipients, files } }
}

/**
 * Normalize one workspace-relative file name, or refuse it.
 *
 * The rules mirror `isWorkspaceRelative` in `src/shared/delivery.ts` plus the
 * parser's length and control-character bounds: the defensive row is not
 * trusted, so an absolute POSIX path, a drive letter, a UNC prefix, a control
 * character, an over-long name or a `..` segment is refused here as well.
 */
function safeRelativeFile(raw: string): string | undefined {
  const trimmed = raw.trim()
  if (trimmed === '') return undefined
  if (trimmed.length > FILE_PATH_MAX) return undefined
  if (CONTROL_CHARS.test(trimmed)) return undefined
  if (/^[A-Za-z]:/.test(trimmed)) return undefined
  if (trimmed.startsWith('/') || trimmed.startsWith('\\')) return undefined
  if (trimmed.split(/[\\/]/).includes('..')) return undefined
  const normalized = normalize(trimmed)
  if (normalized === '' || normalized === '.' || normalized === '..' || isAbsolute(normalized)) return undefined
  return normalized
}

/** One recipient entry, or `undefined` when it cannot be addressed. */
function readRecipient(value: unknown): DeliveryRecipient | undefined {
  if (!isRecord(value)) return undefined
  const rawKind = value['kind']
  if (rawKind !== 'user' && rawKind !== 'group') return undefined
  const name = readText(value['name'], NAME_MAX)
  const userId = readText(value['userId'], ID_MAX, { identifier: true })
  const openDingTalkId = readText(value['openDingTalkId'], ID_MAX, { identifier: true })
  const conversationId = readText(value['conversationId'], ID_MAX, { identifier: true })
  if (!name.ok || !userId.ok || !openDingTalkId.ok || !conversationId.ok) return undefined
  // A recipient needs something addressable: an id, or a name the host may
  // resolve when it is unique.
  const identified =
    rawKind === 'user'
      ? userId.value !== undefined || openDingTalkId.value !== undefined || name.value !== undefined
      : conversationId.value !== undefined || name.value !== undefined
  if (!identified) return undefined
  const recipient: {
    kind: 'user' | 'group'
    name?: string
    userId?: string
    openDingTalkId?: string
    conversationId?: string
  } = { kind: rawKind }
  if (name.value !== undefined) recipient.name = name.value
  if (userId.value !== undefined) recipient.userId = userId.value
  if (openDingTalkId.value !== undefined) recipient.openDingTalkId = openDingTalkId.value
  if (conversationId.value !== undefined) recipient.conversationId = conversationId.value
  return recipient
}

type TextOutcome = { readonly ok: true; readonly value: string | undefined } | { readonly ok: false }

interface TextOptions {
  /** Identifier that a downstream CLI may read as an option: reject a leading `-`. */
  readonly identifier?: boolean
}

/**
 * Read one optional string field with the parser's bounds.
 *
 * A non-string, an over-long value or a C0 control character refuses the whole
 * manifest, exactly like `readText` in `src/shared/delivery.ts`; an identifier
 * additionally refuses a leading `-` so it can never be read as a CLI flag.
 */
function readText(raw: unknown, max: number, options: TextOptions = {}): TextOutcome {
  if (raw === undefined || raw === null) return { ok: true, value: undefined }
  if (typeof raw !== 'string') return { ok: false }
  const value = raw.trim()
  if (value.length === 0) return { ok: true, value: undefined }
  if (value.length > max) return { ok: false }
  if (CONTROL_CHARS.test(value)) return { ok: false }
  if (options.identifier === true && value.startsWith('-')) return { ok: false }
  return { ok: true, value }
}

/** Whether a canonical path is strictly inside a canonical root. */
function isInside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate)
  if (rel === '') return false
  if (isAbsolute(rel)) return false
  return rel.split(sep)[0] !== '..'
}

/** The semantic address two resolved recipients must share to be one handoff. */
function addressKey(target: ChannelFileTarget): string {
  return target.kind === 'dm' ? `dm:${target.peerUserId}` : `group:${target.conversationId}`
}

function summaryItemState(state: DeliveryItemState): DeliverySummaryItemState {
  return state === 'sending' ? 'unknown' : state
}

/** The one audit event name one item result maps to. */
function itemAuditType(state: DeliveryItemState): string {
  switch (state) {
    case 'sent':
      return 'delivery.sent'
    case 'skipped':
      return 'delivery.skipped'
    case 'unknown':
    case 'sending':
      return 'delivery.unknown'
    case 'failed':
    case 'gone':
    default:
      return 'delivery.failed'
  }
}

function emptyCounts(): MutableCounts {
  return { sent: 0, unknown: 0, failed: 0, gone: 0, skipped: 0 }
}

/** The counts while they are still being accumulated. */
interface MutableCounts {
  sent: number
  unknown: number
  failed: number
  gone: number
  skipped: number
}

/** Register and execute the one delivery handler. */
export class DeliveryEffects {
  constructor(private readonly deps: DeliveryEffectDeps) {}

  /** Register the `deliver` handler; must run before `Effects.start`. */
  register(effects: Effects): void {
    effects.handle('deliver', (payload, key) => this.deliver(payload, key), {
      maxAttempts: 2,
      baseDelayMs: 5_000,
    })
  }

  private async deliver(payload: unknown, key: string): Promise<void> {
    const taskId = readString(payload, 'taskId') ?? key
    const task = this.deps.engine.task(taskId)
    // A task that is not succeeded has no result to hand out; a task that no
    // longer exists cannot be delivered by a stale queued row.
    if (task === undefined || task.status !== 'succeeded') return
    // The summary is the idempotency marker: once written, this task is done.
    if (this.deps.delivery.summary(taskId) !== undefined) return

    const assignmentId = readString(payload, 'assignmentId') ?? task.assignmentId ?? ''
    const settings = this.deps.settings.current()
    const read = readManifest(isRecord(payload) ? payload['manifest'] : undefined, settings.delivery)
    const payloadError = readString(payload, 'error')
    const manifest = read !== undefined && 'manifest' in read ? read.manifest : undefined
    const refused = stableDeliveryCode(payloadError ?? (read !== undefined && 'error' in read ? read.error : undefined))
    // Nothing was asked for and nothing was refused: this task has no delivery
    // at all, so it gets no record even when delivery is switched off.
    if (manifest === undefined && refused === undefined) return
    const startedAt = this.deps.clock.now().toISOString()
    const offered = manifest === undefined ? { recipients: [], files: [] } : this.projectManifest(manifest)

    if (!settings.delivery.enabled) {
      this.finishSkipped(taskId, assignmentId, 'delivery_disabled', offered, startedAt)
      return
    }
    // A refused manifest still leaves a visible record: the task itself
    // succeeded, only its delivery was skipped.
    if (refused !== undefined) {
      this.finishSkipped(taskId, assignmentId, refused, offered, startedAt)
      return
    }
    // No manifest at all is the normal case for a task that asked for nothing:
    // no record, no audit, no call.
    if (manifest === undefined) return

    const assignment = this.deps.store.assignments.get(assignmentId)
    if (assignment === undefined || assignment.workspace.trim() === '') {
      this.finishFailed(taskId, assignmentId, 'workspace_missing', offered, startedAt)
      return
    }
    const channel = this.deps.channel()
    if (channel === undefined) {
      // A channel that is not attached yet usually starts seconds later. A
      // terminal failure here would drop the files permanently, so the effect
      // stays waiting and health reports the pending row instead.
      throw new Later('delivery channel is not ready', DELIVERY_CHANNEL_WAIT_MS)
    }

    // Fail closed: check every file before the first upload. A partial send
    // would be exactly the silent shortfall this feature must never produce.
    const validation = await this.validateFiles(assignment.workspace, manifest.files, settings.delivery.maxFileBytes)
    if ('reason' in validation) {
      this.finishFailed(taskId, assignmentId, validation.reason, offered, startedAt)
      return
    }

    const resolved: ResolvedRecipient[] = []
    const failedRecipients: {
      readonly index: number
      readonly recipient: DeliveryRecipient
      readonly reason: string
    }[] = []
    const seen = new Set<string>()
    for (let index = 0; index < manifest.recipients.length; index += 1) {
      const recipient = manifest.recipients[index]
      if (recipient === undefined) continue
      const resolution = await this.resolveRecipient(recipient, channel)
      if (!resolution.ok) {
        failedRecipients.push({ index, recipient, reason: resolution.reason })
        continue
      }
      const address = addressKey(resolution.target)
      // The parser merged exact repeats; this merges the same person written
      // through two different identifiers.
      if (seen.has(address)) continue
      seen.add(address)
      resolved.push({
        index,
        target: resolution.target,
        kind: recipient.kind,
        label: resolution.label,
      })
    }

    const at = (): string => this.deps.clock.now().toISOString()
    const counted = new Map<string, DeliveryItemRecord>()
    // A recipient that cannot be resolved has no file slot of its own; it gets a
    // dedicated one past the last real file, so a failure recorded by an earlier
    // attempt can never overwrite a real `sent` item at index 0.
    const unresolvedSlot = manifest.files.length
    for (const item of failedRecipients) {
      const slotKey = `${item.index}:${unresolvedSlot}`
      const existing = this.deps.delivery.item(taskId, assignmentId, item.index, unresolvedSlot)
      if (existing !== undefined) {
        counted.set(slotKey, existing)
        continue
      }
      const stamp = at()
      const label = recipientLabel(item.recipient)
      const record: DeliveryItemRecord = {
        state: 'failed',
        recipient: { kind: item.recipient.kind, label },
        file: '*',
        at: stamp,
        error: item.reason,
      }
      this.deps.delivery.putItem(taskId, assignmentId, item.index, unresolvedSlot, record)
      counted.set(slotKey, record)
      this.auditItem(taskId, assignmentId, item.recipient.kind, label, '*', 'failed', stamp, item.reason)
    }

    for (const entry of resolved) {
      for (let fileIndex = 0; fileIndex < validation.files.length; fileIndex += 1) {
        const file = validation.files[fileIndex]
        if (file === undefined) continue
        const slot = `${entry.index}:${fileIndex}`
        // Any existing slot is final, whatever it says. In particular a
        // `sending` slot may have reached DingTalk before the crash; sending it
        // again could duplicate the file, which this feature forbids.
        const existing = this.deps.delivery.item(taskId, assignmentId, entry.index, fileIndex)
        if (existing !== undefined) {
          counted.set(slot, existing)
          continue
        }

        const sending: DeliveryItemRecord = {
          state: 'sending',
          recipient: { kind: entry.kind, label: entry.label },
          file: file.relative,
          at: at(),
        }
        this.deps.delivery.putItem(taskId, assignmentId, entry.index, fileIndex, sending)

        const request: ChannelFileRequest = {
          target: entry.target,
          filePath: file.absolute,
          idempotencyKey: `task-deliver:${taskId}:${assignmentId}:${entry.index}:${fileIndex}`,
        }
        let detail: ChannelSendDetail
        try {
          detail = await channel.sendFile(request)
        } catch {
          // A throwing adapter is a failed item, not a failed run: the other
          // recipients and files still get their chance.
          detail = { result: 'failed', error: 'send_failed' }
        }
        const stamp = at()
        // A channel error is redacted on its own, but a defensive adapter can
        // still put a local path in it; the record and the audit never carry one.
        const detailError =
          detail.error === undefined ? undefined : sanitizeDetailText(detail.error, assignment.workspace)
        const record: DeliveryItemRecord = {
          state: detail.result,
          recipient: { kind: entry.kind, label: entry.label },
          file: file.relative,
          at: stamp,
          ...(detail.receipt === undefined ? {} : { receipt: detail.receipt }),
          ...(detailError === undefined ? {} : { error: detailError }),
        }
        this.deps.delivery.putItem(taskId, assignmentId, entry.index, fileIndex, record)
        counted.set(slot, record)
        this.auditItem(taskId, assignmentId, entry.kind, entry.label, file.relative, detail.result, stamp, detailError)
      }
    }

    const items: DeliverySummaryItem[] = []
    const counts = emptyCounts()
    for (const record of counted.values()) {
      const state = summaryItemState(record.state)
      // A `sending` item is summarized as `unknown`; naming the reason makes the
      // "we cannot prove it" case visible instead of looking like a plain
      // unresolved send.
      const reason = record.error ?? (record.state === 'sending' ? 'delivery_unproven' : undefined)
      items.push({
        recipient: record.recipient.label,
        kind: record.recipient.kind,
        file: record.file,
        state,
        ...(reason === undefined ? {} : { error: reason }),
      })
      increment(counts, state)
      // A slot left `sending` by an earlier attempt has no result event of its
      // own; this run's summary is the first and only chance to say so.
      if (record.state === 'sending') {
        this.auditItem(
          taskId,
          assignmentId,
          record.recipient.kind,
          record.recipient.label,
          record.file,
          'unknown',
          at(),
          'delivery_unproven',
        )
      }
    }

    const finishedAt = at()
    const state = summaryState(counts)
    const summary: DeliverySummaryRecord = {
      taskId,
      assignmentId,
      state,
      recipients: resolved.map((entry) => ({ kind: entry.kind, label: entry.label })),
      // The validated, canonical workspace-relative names: `./report.md` is
      // stored as `report.md`, and two names resolving to one file appear once.
      files: validation.files.map((file) => file.relative),
      items,
      counts,
      startedAt,
      finishedAt,
    }
    this.deps.delivery.putSummary(summary)
    this.deps.store.appendEvent('delivery.completed', finishedAt, {
      taskId,
      assignmentId,
      state,
      counts,
    })
    if (state === 'failed') {
      this.deps.logger?.warn?.(
        `dsh-whale-chan: delivery for task ${taskId} finished ${state} (sent=${counts.sent} unknown=${counts.unknown} failed=${counts.failed})`,
      )
    }
  }

  /** Recipient array and file list as the offered manifest described them. */
  private projectManifest(manifest: DeliveryManifest): {
    readonly recipients: readonly DeliveryRecipientView[]
    readonly files: readonly string[]
  } {
    return {
      recipients: manifest.recipients.map(recipientView),
      files: [...manifest.files],
    }
  }

  /**
   * Resolve one manifest recipient to a concrete file target.
   *
   * An explicit id always wins; a display name is only used when discovery
   * returns exactly one exact match. Anything else is a visible failure for
   * that recipient, never a guess.
   */
  private async resolveRecipient(recipient: DeliveryRecipient, channel: ChannelRuntime): Promise<Resolution> {
    if (recipient.kind === 'user') {
      if (recipient.userId !== undefined) {
        return { ok: true, target: { kind: 'dm', peerUserId: recipient.userId }, label: recipientLabel(recipient) }
      }
      if (recipient.openDingTalkId !== undefined) {
        // The manifest names the bare open id; a defensive row may already carry
        // the `open:` convention, which must not become `open:open:…`.
        const peerUserId = recipient.openDingTalkId.startsWith('open:')
          ? recipient.openDingTalkId
          : `open:${recipient.openDingTalkId}`
        return {
          ok: true,
          target: { kind: 'dm', peerUserId },
          label: recipientLabel(recipient),
        }
      }
    } else if (recipient.conversationId !== undefined) {
      return {
        ok: true,
        target: { kind: 'group', conversationId: recipient.conversationId },
        label: recipientLabel(recipient),
      }
    }

    const name = recipient.name?.trim() ?? ''
    if (name === '') return { ok: false, reason: 'recipient_not_found' }

    let candidates: readonly TargetCandidate[]
    try {
      candidates = await channel.discover(recipient.kind === 'user' ? 'dm' : 'group', name)
    } catch {
      return { ok: false, reason: 'recipient_unresolved' }
    }
    const wantedKind = recipient.kind === 'user' ? 'dm' : 'group'
    const wanted = name.toLowerCase()
    const matches = [
      ...new Map(
        candidates
          .filter((candidate) => candidate.kind === wantedKind && candidate.label.trim().toLowerCase() === wanted)
          // A candidate with no usable id cannot address anyone; dropping it
          // before de-duplication also stops two empty ids from collapsing into
          // one false "unique" match.
          .filter((candidate) => candidate.id.trim() !== '')
          // The same candidate may be reported twice by a defensive directory;
          // counting it twice would turn a unique match into a false ambiguous.
          .map((candidate) => [`${candidate.kind}:${candidate.id}`, candidate] as const),
      ).values(),
    ]
    if (matches.length === 0) return { ok: false, reason: 'recipient_not_found' }
    if (matches.length > 1) return { ok: false, reason: 'recipient_ambiguous' }
    const candidate = matches[0]
    if (candidate === undefined) return { ok: false, reason: 'recipient_not_found' }
    return {
      ok: true,
      target:
        recipient.kind === 'user'
          ? { kind: 'dm', peerUserId: candidate.id }
          : { kind: 'group', conversationId: candidate.id },
      label: name,
    }
  }

  /**
   * Validate every file against the assignment workspace, or refuse the run.
   *
   * `resolve` normalizes the manifest's relative name; `realpath` then proves
   * the real file (after every symlink) is still below the real workspace, so a
   * link pointing outside cannot smuggle a file out of it.
   */
  private async validateFiles(
    workspace: string,
    files: readonly string[],
    maxFileBytes: number,
  ): Promise<FileValidation> {
    let realWorkspace: string
    try {
      realWorkspace = await realpath(workspace)
    } catch {
      return { reason: 'workspace_missing' }
    }

    const validated: ValidatedFile[] = []
    const seen = new Set<string>()
    for (const file of files) {
      const absolute = resolve(workspace, file)
      let realFile: string
      try {
        realFile = await realpath(absolute)
      } catch {
        return { reason: DELIVERY_FILE_MISSING }
      }
      if (!isInside(realWorkspace, realFile)) return { reason: DELIVERY_OUTSIDE_WORKSPACE }
      // Two names (`report.md`, `./report.md`, or a symlink and its target) can
      // address one file; sending it twice would duplicate the upload.
      if (seen.has(realFile)) continue
      seen.add(realFile)
      let info
      try {
        info = await stat(realFile)
      } catch {
        return { reason: DELIVERY_FILE_MISSING }
      }
      if (!info.isFile()) return { reason: DELIVERY_FILE_NOT_REGULAR }
      if (info.size > maxFileBytes) return { reason: DELIVERY_FILE_TOO_LARGE }
      // The canonical workspace-relative name, never the manifest's raw string:
      // a defensive row must not leak an absolute path into storage or the panel.
      validated.push({ relative: relative(realWorkspace, realFile), absolute: realFile })
    }
    return { files: validated }
  }

  /** Record one item result in the audit log; only stable, non-path facts. */
  private auditItem(
    taskId: string,
    assignmentId: string,
    kind: 'user' | 'group',
    recipient: string,
    file: string,
    result: DeliveryItemState,
    at: string,
    reason?: string,
  ): void {
    this.deps.store.appendEvent(itemAuditType(result), at, {
      taskId,
      assignmentId,
      kind,
      recipient,
      file,
      result,
      ...(reason === undefined ? {} : { reason }),
    })
  }

  /** A whole-run skip: disabled delivery, or a manifest the parser refused. */
  private finishSkipped(
    taskId: string,
    assignmentId: string,
    reason: string,
    offered: { readonly recipients: readonly DeliveryRecipientView[]; readonly files: readonly string[] },
    startedAt: string,
  ): void {
    const finishedAt = this.deps.clock.now().toISOString()
    const summary: DeliverySummaryRecord = {
      taskId,
      assignmentId,
      state: 'skipped',
      reason,
      recipients: [...offered.recipients],
      files: [...offered.files],
      items: [],
      counts: emptyCounts(),
      startedAt,
      finishedAt,
    }
    this.deps.delivery.putSummary(summary)
    this.deps.store.appendEvent('delivery.skipped', finishedAt, { taskId, assignmentId, reason })
  }

  /** A whole-run failure before any upload: the reason is the visible record. */
  private finishFailed(
    taskId: string,
    assignmentId: string,
    reason: string,
    offered: { readonly recipients: readonly DeliveryRecipientView[]; readonly files: readonly string[] },
    startedAt: string,
  ): void {
    const finishedAt = this.deps.clock.now().toISOString()
    const summary: DeliverySummaryRecord = {
      taskId,
      assignmentId,
      state: 'failed',
      reason,
      recipients: [...offered.recipients],
      files: [...offered.files],
      items: [],
      counts: emptyCounts(),
      startedAt,
      finishedAt,
    }
    this.deps.delivery.putSummary(summary)
    this.deps.store.appendEvent('delivery.failed', finishedAt, { taskId, assignmentId, reason })
    this.deps.logger?.warn?.(`dsh-whale-chan: delivery for task ${taskId} failed: ${reason}`)
  }
}

/** Add one item state to the five summary buckets. */
function increment(counts: MutableCounts, state: DeliverySummaryItemState): void {
  switch (state) {
    case 'sent':
      counts.sent += 1
      return
    case 'unknown':
      counts.unknown += 1
      return
    case 'failed':
      counts.failed += 1
      return
    case 'gone':
      counts.gone += 1
      return
    case 'skipped':
      counts.skipped += 1
      return
  }
}

/**
 * Collapse the bucket counts into the one state the panel shows.
 *
 * A `gone` target is a failure too: the file did not reach the recipient, even
 * though dws did not reject the upload. `failed`, `unknown` and `gone` therefore
 * make the whole run failed; a run where every file was skipped is `skipped`;
 * anything else delivered what it was asked to.
 */
function summaryState(counts: DeliverySummaryRecord['counts']): DeliverySummaryState {
  if (counts.failed > 0 || counts.unknown > 0 || counts.gone > 0) return 'failed'
  const total = counts.sent + counts.failed + counts.gone + counts.skipped + counts.unknown
  if (total > 0 && counts.skipped === total) return 'skipped'
  return 'done'
}

/** Escape one literal fragment for a `RegExp` constructor. */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Remove local paths from a channel error before it is stored.
 *
 * The channel redacts its own messages, but a defensive adapter could still
 * report the path it was handed. The workspace itself is matched
 * case-insensitively and across either separator; then absolute, drive-
 * qualified, UNC and `path=/…`/`[ /… ]` shapes are replaced with `[path]`.
 */
function sanitizeDetailText(text: string, workspace: string): string {
  let cleaned = text
  const root = workspace.trim()
  if (root !== '') {
    const pattern = root
      .split(/[\\/]+/)
      .map((segment) => escapeRegExp(segment))
      .join('[\\\\/]+')
    cleaned = cleaned.replace(new RegExp(`${pattern}[\\\\/]?`, 'gi'), '[path]')
  }
  return cleaned
    .replace(/(?:[A-Za-z]:[\\/]|\\\\)[^\s"',;)\]]+/g, '[path]')
    .replace(/(^|[\s("'\[=])\/[^\s"',;)\]]*/g, '$1[path]')
}
