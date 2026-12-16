/**
 * The narrow channel surface the management API needs.
 *
 * WS5a does not start the DingTalk channel; it only lets the panel ask the
 * channel two one-shot questions. The port speaks the shared view vocabulary
 * so `src/app` never imports `src/channel`, and WS5b injects an adapter over
 * `DingTalkChannel` without changing the routes.
 */
import type { TargetKind } from '../shared/limits.ts'
import type { TargetCandidate, TargetDraft, TargetValidation } from '../shared/models.ts'

/** One message of a target conversation's real history, oldest → newest. */
export interface ChannelHistoryMessage {
  readonly id: string
  readonly conversationId: string
  readonly senderId: string
  readonly senderName: string
  readonly text: string
  /** Canonical ISO-8601 instant. */
  readonly at: string
  readonly outgoing: boolean
}

/** Typed target for one target-conversation history read. */
export type ChannelHistoryTarget =
  | { readonly kind: 'group'; readonly conversationId: string }
  | { readonly kind: 'dm'; readonly peer: string; readonly conversationId?: string }

/**
 * Optional read-only history surface.
 *
 * Kept optional so existing management-only channel doubles stay valid; a
 * missing method means review history degrades to `unavailable`, never to a
 * local reconstruction.
 */
export interface ChannelHistoryPort {
  recentMessages?(target: ChannelHistoryTarget, limit?: number): Promise<readonly ChannelHistoryMessage[]>
}

export interface ChannelPort extends ChannelHistoryPort {
  /** Discover conversations of one kind, optionally narrowed by a search query. */
  discover(kind: TargetKind, query?: string): Promise<readonly TargetCandidate[]>
  /** Validate one draft without subscribing to it. */
  validate(target: TargetDraft): Promise<TargetValidation>
}
