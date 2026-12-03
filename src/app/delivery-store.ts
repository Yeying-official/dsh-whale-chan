/**
 * Durable per-file delivery records for task results.
 *
 * WS19 keeps "decide to deliver" (`ExecutorResult.delivery`, parsed by
 * `src/shared/delivery.ts`) apart from "send it" (the `deliver` effect). A send
 * can fail halfway, so the effect needs a record of every file it has already
 * touched: without one, a retry after a crash would upload the same file twice.
 *
 * The records live in the state database's generic `kv` table — no new table,
 * no schema change:
 *
 * - one **item** per (assignment, recipient index, file index), written
 *   `sending` before the upload and rewritten with the channel's result. A
 *   `sending` item is never touched again: whether the file reached DingTalk
 *   cannot be proven after a crash, and a duplicate upload is the worse error.
 * - one **summary** per task, written once the run is over. Its presence is
 *   what makes a repeated `deliver` a no-op.
 *
 * Only workspace-relative file names are stored. An absolute path is the task
 * workspace's business and must never leak into the panel, the audit log or a
 * backup.
 */
import type { Kv, Key } from './kv.ts'
import { record } from './kv.ts'

/** Prefix of one item key; the indices follow so a rerun finds its own slot. */
export const DELIVERY_ITEM_PREFIX = 'delivery.item:'

/** Prefix of the one summary key of a task. */
export const DELIVERY_SUMMARY_PREFIX = 'delivery.task:'

/**
 * Lifecycle of one file handoff.
 *
 * `sending` is written *before* the upload and is deliberately sticky: a later
 * run treats it as unprovable (`unknown`) and never sends again.
 */
export type DeliveryItemState = 'sending' | 'sent' | 'unknown' | 'failed' | 'gone' | 'skipped'

/** The states a finished item can report; `sending` is collapsed into `unknown`. */
export type DeliverySummaryItemState = Exclude<DeliveryItemState, 'sending'>

/** Who a file was handed to, as the manifest asked. */
export interface DeliveryRecipientView {
  readonly kind: 'user' | 'group'
  readonly label: string
}

/** One durable item record; `file` is always workspace-relative. */
export interface DeliveryItemRecord {
  readonly state: DeliveryItemState
  readonly recipient: DeliveryRecipientView
  readonly file: string
  readonly at: string
  readonly receipt?: string
  readonly error?: string
}

/** One item as the final summary lists it (`sending` already projected). */
export interface DeliverySummaryItem {
  /** Recipient label, the same text `TaskDeliveryView.recipients` carries. */
  readonly recipient: string
  readonly kind: 'user' | 'group'
  readonly file: string
  readonly state: DeliverySummaryItemState
  readonly error?: string
}

/**
 * Outcome of the whole delivery of one task result.
 *
 * `failed` covers every way the run did not deliver what was asked: a definite
 * failure, an unprovable (`unknown`) send, and a recipient whose conversation is
 * `gone`. Only a run that delivered every item — or that skipped every item by
 * policy/dry run — is not failed.
 */
export type DeliverySummaryState = 'done' | 'skipped' | 'failed'

/** How many items ended in each state; the five buckets always sum to `items.length`. */
export interface DeliveryCounts {
  readonly sent: number
  readonly unknown: number
  readonly failed: number
  readonly gone: number
  readonly skipped: number
}

/** One task's finished delivery record. */
export interface DeliverySummaryRecord {
  readonly taskId: string
  readonly assignmentId: string
  readonly state: DeliverySummaryState
  /** Stable code explaining a skip or a whole-run failure. */
  readonly reason?: string
  /**
   * Recipients this run handled.
   *
   * A run that reached resolution stores the recipients actually resolved to an
   * address (also when it later ends `failed` because items failed). A whole-run
   * skip or a failure before any upload (`delivery_disabled`, a refused
   * manifest, `workspace_missing`, file validation) stores the safely screened
   * offered list instead: names may still be unresolved. A refused manifest
   * stores none.
   */
  readonly recipients: readonly DeliveryRecipientView[]
  /**
   * Workspace-relative files this run handled.
   *
   * A run that reached sending stores the canonical relative paths it attempted,
   * de-duplicated by real file. A whole-run skip or a failure before any upload
   * stores the safely screened offered list instead: the paths are relative but
   * may not have been realpath-validated or de-duplicated yet. A refused
   * manifest stores none.
   */
  readonly files: readonly string[]
  readonly items: readonly DeliverySummaryItem[]
  readonly counts: DeliveryCounts
  readonly startedAt: string
  readonly finishedAt: string
}

/** Key of one item slot. */
export function deliveryItemKey(
  taskId: string,
  assignmentId: string,
  recipientIndex: number,
  fileIndex: number,
): Key<DeliveryItemRecord> {
  return record(`${DELIVERY_ITEM_PREFIX}${taskId}:${assignmentId}:${recipientIndex}:${fileIndex}`)
}

/** Key of one task's summary. */
export function deliverySummaryKey(taskId: string): Key<DeliverySummaryRecord> {
  return record(`${DELIVERY_SUMMARY_PREFIX}${taskId}`)
}

/** Typed access to the delivery records; the only writer of these keys. */
export class DeliveryStore {
  constructor(private readonly kv: Kv) {}

  /** The item of one slot, or `undefined` when nothing was attempted yet. */
  item(
    taskId: string,
    assignmentId: string,
    recipientIndex: number,
    fileIndex: number,
  ): DeliveryItemRecord | undefined {
    return this.kv.get(deliveryItemKey(taskId, assignmentId, recipientIndex, fileIndex))
  }

  /** Record what one slot is doing now. Never carries an absolute path. */
  putItem(
    taskId: string,
    assignmentId: string,
    recipientIndex: number,
    fileIndex: number,
    item: DeliveryItemRecord,
  ): void {
    this.kv.set(deliveryItemKey(taskId, assignmentId, recipientIndex, fileIndex), item)
  }

  /**
   * The finished summary of one task, or `undefined` while nothing ran.
   *
   * A row whose stored JSON no longer parses raises `StoreCorruptionError`
   * through `Kv`; the task-detail view catches it and reports `delivery: null`
   * rather than failing the whole read. Item reads are intentionally *not*
   * degraded the same way: treating an unreadable item as "never sent" could
   * resend a file, so a corrupt item keeps the effect retrying and visible.
   */
  summary(taskId: string): DeliverySummaryRecord | undefined {
    return this.kv.get(deliverySummaryKey(taskId))
  }

  /** Write the finished summary; once present, the task is never delivered again. */
  putSummary(summary: DeliverySummaryRecord): void {
    this.kv.set(deliverySummaryKey(summary.taskId), summary)
  }
}
