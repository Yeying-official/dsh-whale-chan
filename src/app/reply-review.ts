/**
 * Application service of the human review inbox.
 *
 * It is the one orchestration entry for the three review operations: listing
 * drafted replies, approving one verbatim, and rejecting one without sending.
 * Approval re-reads the persisted decision, message, thread and draft, derives
 * the send target with the same `threadTarget` helper the reply path uses, and
 * only then calls the domain's `Engine.queueReply` with the manual-review
 * marker. Immediately after that synchronous command commits, the existing
 * `send` effect is staged; there is deliberately no `await` in between, so no
 * other request or timer can interleave between approval and enqueue.
 *
 * The service never calls a channel to send: listing reads target-conversation
 * history only through the injected read-only history port (a channel without
 * history support degrades to unavailable), while approval/rejection touch
 * only the engine and effects. It never writes SQL (the read-only inbox
 * projection owns its queries), never re-runs the model and never lets a
 * caller-supplied body choose text or target. A persisted context that cannot
 * prove the target is refused with `reviewContextMissing` before any state
 * changes; a stale or mismatched existing outbound fails closed with
 * `notReviewable` instead of being rebound.
 */
import { UserError, type Engine, type Ids } from '../core/index.ts'
import type { ReviewAction, ReviewPage } from '../shared/models.ts'
import type { Effects } from './effects.ts'
import { readableDraft, readReviewPage, type ReviewHistoryReader, type ReviewListOptions } from './review-read.ts'
import type { Store } from './store.ts'
import { StoreCorruptionError } from './store-read.ts'
import { threadTarget } from './thread-state.ts'

/** Collaborators the runtime composes for the review service. */
export interface ReplyReviewDeps {
  readonly engine: Engine
  readonly store: Store
  readonly effects: Effects
  readonly ids: Ids
  /** Read-only target-conversation history; absent degrades cards to unavailable. */
  readonly history?: ReviewHistoryReader
  readonly historyConcurrency?: number
  readonly historyTimeoutMs?: number
  readonly historyDeadlineMs?: number
}

/** The single fixed idempotency key of one review approval. */
export function reviewIdempotencyKey(decisionId: string): string {
  return `reply:${decisionId}`
}

export class ReplyReviewService {
  constructor(private readonly deps: ReplyReviewDeps) {}

  /** Read one keyset page of drafted replies, verbatim, without side effects. */
  async list(options: ReviewListOptions = {}): Promise<ReviewPage> {
    return await readReviewPage(this.deps.store, options, {
      ...(this.deps.history === undefined ? {} : { history: this.deps.history }),
      ...(this.deps.historyConcurrency === undefined ? {} : { historyConcurrency: this.deps.historyConcurrency }),
      ...(this.deps.historyTimeoutMs === undefined ? {} : { historyTimeoutMs: this.deps.historyTimeoutMs }),
      ...(this.deps.historyDeadlineMs === undefined ? {} : { historyDeadlineMs: this.deps.historyDeadlineMs }),
    })
  }

  /**
   * Approve one drafted reply exactly as stored and enter the existing send
   * queue. Returns only after the decision is `sending` and the outbound exists;
   * the returned status never claims the message was delivered.
   */
  approve(decisionId: string): ReviewAction {
    let decision
    try {
      decision = this.deps.engine.decision(decisionId)
    } catch (error) {
      // A persisted draft that is not even decodable JSON is an unreadable
      // draft, not an internal failure the caller can act on.
      if (error instanceof StoreCorruptionError) throw new UserError('notReviewable')
      throw error
    }
    if (!decision) throw new UserError('unknownDecision')
    // Reuse the inbox's one readability rule: the draft must be an object with
    // string text, boolean researched and a string-array sources list.
    if (decision.status !== 'drafted') throw new UserError('notReviewable')
    const draft = readableDraft(decision.draft)
    if (draft === null) throw new UserError('notReviewable')

    // A drafted decision cannot own an outbound or already be the result of an
    // approval. Refuse before touching the engine's legacy idempotency path so a
    // stale row is never rebound to this decision.
    const key = reviewIdempotencyKey(decision.id)
    if (decision.outboundId !== null || this.deps.store.outbound.byIdempotencyKey(key) !== undefined) {
      throw new UserError('notReviewable')
    }

    const message = this.deps.store.messages.get(decision.messageId)
    const thread = this.deps.store.threads.get(decision.threadKey)
    if (!message || !thread) throw new UserError('reviewContextMissing')
    // Both persisted rows must belong to the decision's thread. The target id
    // and delivery kind of later messages on the same conversation may differ
    // from the thread's creating row, and `threadTarget` is the existing
    // authority for turning the pair into a send address.
    if (message.threadKey !== decision.threadKey || thread.key !== decision.threadKey) {
      throw new UserError('reviewContextMissing')
    }
    const target = threadTarget(thread, message)
    if (!target) throw new UserError('reviewContextMissing')

    // The validated persisted draft is the only source of the outgoing text:
    // no trim, no rewrite, no use of any caller-provided value.
    const outbound = this.deps.engine.queueReply(
      decision.id,
      {
        outboundId: this.deps.ids.next('outbound'),
        idempotencyKey: key,
        text: draft.text,
        target,
      },
      { by: 'owner' },
    )
    // Command and enqueue are one synchronous run: this is the only send path
    // after approval, and the effect is recovered by the existing outbox rules.
    this.deps.effects.enqueue('send', outbound.id, {
      outboundId: outbound.id,
      decisionId: decision.id,
      threadKey: thread.key,
    })
    return { decisionId: decision.id, action: 'approved', status: 'sending', outboundId: outbound.id }
  }

  /**
   * Reject one drafted reply without sending. No target is required: a draft
   * whose context vanished can still be rejected and retired this way.
   */
  reject(decisionId: string): ReviewAction {
    const decision = this.deps.engine.decision(decisionId)
    if (!decision) throw new UserError('unknownDecision')
    if (decision.status !== 'drafted') throw new UserError('notReviewable')
    this.deps.engine.rejectDraftReply(decision.id)
    return { decisionId: decision.id, action: 'rejected', status: 'rejected', outboundId: null }
  }
}
