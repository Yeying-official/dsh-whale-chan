/** Reviews tab: read-only drafts, their target and recent history, with approve/reject confirmation. */
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ApiError, call, useMutation } from '../api.ts'
import { Alert, Badge, Button, Card, EmptyState, Modal, PageHeader, Skeleton } from '../controls.tsx'
import { asError, errorText } from '../errors.ts'
import { timeText } from '../format.ts'
import { usePanel } from '../provider.tsx'
import type { T } from '../locale.ts'
import type { ReviewAction, ReviewHistoryItem, ReviewItem, ReviewPage, ReviewTarget } from '../../shared/models.ts'

type ActionKind = 'approve' | 'reject'

interface ConfirmState {
  readonly item: ReviewItem
  readonly action: ActionKind
}

interface Notice {
  readonly seq: number
  readonly tone: 'success' | 'warning' | 'info'
  readonly text: string
}

function targetLabel(item: ReviewItem, t: T): string {
  if (!item.target) return t('reviews.target.missingShort')
  return item.target.title.trim().length > 0 ? item.target.title : item.target.threadKey
}

function reviewActionError(error: Error, t: T): string {
  if (error instanceof ApiError) {
    if (error.status === 503) return t('reviews.error.unavailable')
    if (error.status === 404 || (error.status === 409 && error.code === 'notReviewable')) {
      return t('reviews.error.processed')
    }
    if (error.status === 409 && error.code === 'reviewContextMissing') return t('reviews.error.contextMissing')
  }
  return t('reviews.error.actionFailed', { message: errorText(error, t) })
}

function authorName(item: ReviewHistoryItem, t: T): string {
  const assistant = item.direction === 'outgoing' && (item.authorId === 'assistant' || item.authorName === 'assistant')
  return assistant ? t('reviews.history.author.assistant') : item.authorName || item.authorId
}

function HistoryItem({ item }: { readonly item: ReviewHistoryItem }) {
  const { t } = usePanel()
  const assistant = item.direction === 'outgoing' && (item.authorId === 'assistant' || item.authorName === 'assistant')
  const showId = !assistant && item.authorId.length > 0 && item.authorId !== item.authorName
  return (
    <article className="wc-review-history-item">
      <div className="wc-review-history-meta">
        <Badge tone={item.direction === 'incoming' ? 'neutral' : 'info'}>
          {t(
            item.direction === 'incoming' ? 'reviews.history.direction.incoming' : 'reviews.history.direction.outgoing',
          )}
        </Badge>
        <span>{authorName(item, t)}</span>
        {showId ? <span className="wc-mono">{item.authorId}</span> : null}
        <time dateTime={item.at}>{timeText(item.at)}</time>
      </div>
      <p className="wc-review-history-text">{item.text}</p>
    </article>
  )
}

function History({ item, unavailableId }: { readonly item: ReviewItem; readonly unavailableId: string }) {
  const { t } = usePanel()
  if (item.history.status === 'unavailable') {
    return (
      <div id={unavailableId} className="wc-review-history-unavailable">
        <Alert tone="warning">{t('reviews.history.unavailable')}</Alert>
        <p className="wc-hint">{t('reviews.approve.unavailable.history')}</p>
      </div>
    )
  }
  if (item.history.items.length === 0) {
    return <EmptyState title={t('reviews.history.empty')} />
  }
  return (
    <div className="wc-review-history">
      {item.history.items.map((entry) => (
        <HistoryItem key={entry.id} item={entry} />
      ))}
    </div>
  )
}

function TargetFacts({ target }: { readonly target: ReviewTarget }) {
  const { t } = usePanel()
  const typeKey = target.conversationType === 'dm' ? 'reviews.target.type.dm' : 'reviews.target.type.group'
  return (
    <dl className="wc-facts wc-review-target-facts">
      <div>
        <dt>{t('reviews.target.title')}</dt>
        <dd>{target.title.trim().length > 0 ? target.title : '—'}</dd>
      </div>
      <div>
        <dt>{t('reviews.target.type')}</dt>
        <dd>
          <Badge tone={target.conversationType === 'dm' ? 'info' : 'neutral'}>{t(typeKey)}</Badge>
        </dd>
      </div>
      <div>
        <dt>{t('reviews.target.threadKey')}</dt>
        <dd className="wc-mono">{target.threadKey}</dd>
      </div>
      <div>
        <dt>{t('reviews.target.targetId')}</dt>
        <dd className="wc-mono">{target.targetId}</dd>
      </div>
      <div>
        <dt>{t('reviews.target.conversationId')}</dt>
        <dd className="wc-mono">{target.conversationId}</dd>
      </div>
      {target.peer ? (
        <div>
          <dt>{t('reviews.target.peer')}</dt>
          <dd className="wc-mono">{target.peer}</dd>
        </div>
      ) : null}
    </dl>
  )
}

function ReviewCard({
  item,
  approveDisabled,
  rejectDisabled,
  unconfirmed,
  onAction,
}: {
  readonly item: ReviewItem
  readonly approveDisabled: boolean
  readonly rejectDisabled: boolean
  readonly unconfirmed: boolean
  readonly onAction: (item: ReviewItem, action: ActionKind) => void
}) {
  const { t } = usePanel()
  const headingId = useId()
  const missingId = useId()
  const historyUnavailableId = useId()
  const name = targetLabel(item, t)
  const historyUnavailable = item.history.status === 'unavailable'
  const describedBy = [
    item.target === null ? missingId : undefined,
    historyUnavailable ? historyUnavailableId : undefined,
  ]
    .filter((value): value is string => value !== undefined)
    .join(' ')
  const approveTitle = approveDisabled
    ? item.target === null
      ? t('reviews.target.missing')
      : historyUnavailable
        ? t('reviews.approve.unavailable.history')
        : unconfirmed
          ? t('reviews.action.unconfirmed')
          : t('reviews.action.busy')
    : undefined
  const rejectTitle = rejectDisabled
    ? unconfirmed
      ? t('reviews.action.unconfirmed')
      : t('reviews.action.busy')
    : undefined

  return (
    <Card
      title={t('reviews.card.title')}
      headingId={headingId}
      className="wc-review-card"
      actions={<Badge tone="warning">{t('reviews.card.badge')}</Badge>}
    >
      <div className="wc-review-meta">
        <span>
          <span className="wc-review-meta-label">{t('reviews.card.id')}</span>{' '}
          <span className="wc-mono">{item.id}</span>
        </span>
        <span>
          <span className="wc-review-meta-label">{t('reviews.card.createdAt')}</span> {timeText(item.createdAt)}
        </span>
        <span>
          <span className="wc-review-meta-label">{t('reviews.card.updatedAt')}</span> {timeText(item.updatedAt)}
        </span>
      </div>

      <section className="wc-review-section" aria-label={t('reviews.draft.label')}>
        <div className="wc-review-section-head">
          <h3 className="wc-review-section-title">{t('reviews.draft.label')}</h3>
          <span className="wc-hint">{t('reviews.draft.readonlyNote')}</span>
        </div>
        <p className="wc-review-draft-text">{item.draft.text}</p>
      </section>

      <section className="wc-review-section" aria-label={t('reviews.target.label')}>
        <h3 className="wc-review-section-title">{t('reviews.target.label')}</h3>
        {item.target ? (
          <TargetFacts target={item.target} />
        ) : (
          <div id={missingId}>
            <Alert tone="warning">{t('reviews.target.missing')}</Alert>
          </div>
        )}
      </section>

      <section className="wc-review-section" aria-label={t('reviews.history.label')}>
        <h3 className="wc-review-section-title">{t('reviews.history.label')}</h3>
        <History item={item} unavailableId={historyUnavailableId} />
      </section>

      <div className="wc-review-actions">
        <Button
          variant="primary"
          aria-label={t('reviews.action.approveAria', { target: name, id: item.id })}
          aria-describedby={describedBy.length > 0 ? describedBy : undefined}
          title={approveTitle}
          disabled={approveDisabled}
          onClick={() => onAction(item, 'approve')}
        >
          {t('reviews.action.approve')}
        </Button>
        <Button
          variant="danger"
          aria-label={t('reviews.action.rejectAria', { target: name, id: item.id })}
          title={rejectTitle}
          disabled={rejectDisabled}
          onClick={() => onAction(item, 'reject')}
        >
          {t('reviews.action.reject')}
        </Button>
        {unconfirmed ? <p className="wc-hint">{t('reviews.action.unconfirmed')}</p> : null}
      </div>
    </Card>
  )
}

export function ReviewsPage() {
  const { t, refreshToken } = usePanel()
  const [items, setItems] = useState<readonly ReviewItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState<Error>()
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadMoreError, setLoadMoreError] = useState<Error>()
  const [notice, setNotice] = useState<Notice>()
  const [mutationError, setMutationError] = useState<string>()
  const [unconfirmed, setUnconfirmed] = useState<readonly string[]>([])
  const [confirm, setConfirm] = useState<ConfirmState>()
  const [loadVersion, setLoadVersion] = useState(0)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const statusRef = useRef<HTMLDivElement>(null)
  const noticeSeqRef = useRef(0)
  const focusStatusRef = useRef(false)
  const reloadResolutionRef = useRef<'processed' | 'contextMissing' | undefined>(undefined)

  const mountedRef = useRef(true)
  const loadingRef = useRef(true)
  const loadingMoreRef = useRef(false)
  const nextCursorRef = useRef<string | null>(null)
  const loadMoreSeqRef = useRef(0)
  const loadMoreControllerRef = useRef<AbortController | undefined>(undefined)
  const unconfirmedRef = useRef<Set<string>>(new Set())
  const inflightRef = useRef(false)
  const tRef = useRef(t)
  tRef.current = t

  const pushNotice = useCallback((tone: Notice['tone'], text: string) => {
    noticeSeqRef.current += 1
    setNotice({ seq: noticeSeqRef.current, tone, text })
  }, [])

  useEffect(() => {
    if (!notice || !focusStatusRef.current) return
    focusStatusRef.current = false
    statusRef.current?.focus()
  }, [notice])

  const mutation = useMutation(
    async (action: ActionKind, id: string): Promise<ReviewAction> =>
      action === 'approve'
        ? call('POST reviews/:id/approve', { params: { id } })
        : call('POST reviews/:id/reject', { params: { id } }),
  )

  const reload = useCallback(() => setLoadVersion((value) => value + 1), [])

  const requestReload = useCallback(() => {
    loadingRef.current = true
    setLoading(true)
    reload()
  }, [reload])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      loadMoreControllerRef.current?.abort()
    }
  }, [])

  useEffect(() => {
    let active = true
    const controller = new AbortController()
    loadingRef.current = true
    loadingMoreRef.current = false
    loadMoreSeqRef.current += 1
    loadMoreControllerRef.current?.abort()
    loadMoreControllerRef.current = undefined
    setLoading(true)
    setLoadingMore(false)
    setLoadMoreError(undefined)
    setError(undefined)
    const run = async (): Promise<void> => {
      let page: ReviewPage
      try {
        page = await call('GET reviews', { signal: controller.signal, query: { limit: 20 } })
      } catch (failure) {
        if (!active || controller.signal.aborted) return
        loadingRef.current = false
        const nextError = asError(failure)
        setError(nextError)
        setLoading(false)
        if (unconfirmedRef.current.size > 0) {
          pushNotice('warning', tRef.current('reviews.notice.unconfirmedReloadFailed'))
        }
        return
      }
      if (!active) return
      loadingRef.current = false
      setMutationError(undefined)
      setItems(page.items)
      setNextCursor(page.nextCursor)
      nextCursorRef.current = page.nextCursor
      setHasLoaded(true)
      setLoading(false)
      const pendingResolution = reloadResolutionRef.current
      if (pendingResolution) {
        reloadResolutionRef.current = undefined
        pushNotice(
          'warning',
          tRef.current(
            pendingResolution === 'processed'
              ? 'reviews.notice.processedResolved'
              : 'reviews.notice.contextMissingResolved',
          ),
        )
      }
      const pendingIds = [...unconfirmedRef.current]
      if (pendingIds.length === 0) return
      pushNotice('warning', tRef.current('reviews.notice.unconfirmedPending'))
      try {
        const remaining = new Set(pendingIds)
        const found = new Set<string>()
        let cursor: string | null = null
        for (;;) {
          const scanPage: ReviewPage = await call('GET reviews', {
            signal: controller.signal,
            query: cursor === null ? { limit: 100 } : { cursor, limit: 100 },
          })
          if (!active || controller.signal.aborted) return
          for (const entry of scanPage.items) {
            if (remaining.has(entry.id)) found.add(entry.id)
          }
          for (const id of found) remaining.delete(id)
          if (remaining.size === 0) break
          if (scanPage.nextCursor === null) break
          cursor = scanPage.nextCursor
        }
        if (!active || controller.signal.aborted) return
        const stillPending = pendingIds.filter((id) => found.has(id))
        const removed = pendingIds.filter((id) => !found.has(id))
        for (const id of pendingIds) unconfirmedRef.current.delete(id)
        setUnconfirmed([...unconfirmedRef.current])
        if (stillPending.length > 0 && removed.length > 0) {
          pushNotice(
            'info',
            tRef.current('reviews.notice.unconfirmedCheckedMixed', {
              present: stillPending.length,
              removed: removed.length,
            }),
          )
        } else if (stillPending.length > 0) {
          pushNotice('info', tRef.current('reviews.notice.unconfirmedStillPresent'))
        } else {
          pushNotice('info', tRef.current('reviews.notice.unconfirmedRemoved'))
        }
      } catch {
        if (!active || controller.signal.aborted) return
        pushNotice('warning', tRef.current('reviews.notice.unconfirmedReloadFailed'))
      }
    }
    void run()
    return () => {
      active = false
      controller.abort()
    }
  }, [loadVersion, refreshToken, pushNotice])

  const manualRefresh = useCallback(() => {
    if (inflightRef.current) return
    setMutationError(undefined)
    if (unconfirmedRef.current.size === 0) setNotice(undefined)
    setLoadMoreError(undefined)
    setError(undefined)
    requestReload()
  }, [requestReload])

  const loadMore = useCallback(() => {
    if (loadingRef.current || loadingMoreRef.current || inflightRef.current) return
    const cursor = nextCursorRef.current
    if (cursor === null) return
    loadingMoreRef.current = true
    setLoadingMore(true)
    setLoadMoreError(undefined)
    const controller = new AbortController()
    loadMoreControllerRef.current = controller
    const seq = ++loadMoreSeqRef.current
    const run = async (): Promise<void> => {
      try {
        const page: ReviewPage = await call('GET reviews', {
          signal: controller.signal,
          query: { cursor, limit: 20 },
        })
        if (seq !== loadMoreSeqRef.current || controller.signal.aborted) return
        loadingMoreRef.current = false
        setItems((previous) => [...previous, ...page.items])
        setNextCursor(page.nextCursor)
        nextCursorRef.current = page.nextCursor
        setLoadingMore(false)
        setLoadMoreError(undefined)
      } catch (failure) {
        if (seq !== loadMoreSeqRef.current || controller.signal.aborted) return
        loadingMoreRef.current = false
        setLoadingMore(false)
        setLoadMoreError(asError(failure))
      }
    }
    void run()
  }, [])

  const openConfirm = (item: ReviewItem, action: ActionKind) => {
    if (inflightRef.current || mutation.pending) return
    if (unconfirmedRef.current.has(item.id)) return
    if (
      action === 'approve' &&
      (item.target === null || item.history.status === 'unavailable' || loadingRef.current || loadingMoreRef.current)
    ) {
      return
    }
    if (loadingRef.current) return
    reloadResolutionRef.current = undefined
    setMutationError(undefined)
    setConfirm({ item, action })
  }

  const closeConfirm = useCallback(() => {
    if (inflightRef.current || mutation.pending) return
    setConfirm(undefined)
  }, [mutation.pending])

  const submitConfirm = async (current: ConfirmState) => {
    if (inflightRef.current || mutation.pending) return
    if (
      current.action === 'approve' &&
      (current.item.target === null || current.item.history.status === 'unavailable')
    ) {
      return
    }
    inflightRef.current = true
    reloadResolutionRef.current = undefined
    setMutationError(undefined)
    try {
      await mutation.run(current.action, current.item.id)
      if (!mountedRef.current) return
      setConfirm(undefined)
      focusStatusRef.current = true
      pushNotice(
        'success',
        tRef.current(current.action === 'approve' ? 'reviews.success.approve' : 'reviews.success.reject'),
      )
      requestReload()
    } catch (failure) {
      if (!mountedRef.current) return
      const actionError = asError(failure)
      if (actionError instanceof ApiError && actionError.status === 0) {
        unconfirmedRef.current.add(current.item.id)
        setUnconfirmed([...unconfirmedRef.current])
        setConfirm(undefined)
        setMutationError(undefined)
        focusStatusRef.current = true
        pushNotice('warning', tRef.current('reviews.notice.unconfirmedPending'))
        requestReload()
        return
      }
      const processed =
        actionError instanceof ApiError &&
        (actionError.status === 404 || (actionError.status === 409 && actionError.code === 'notReviewable'))
      const contextMissing =
        actionError instanceof ApiError && actionError.status === 409 && actionError.code === 'reviewContextMissing'
      if (processed) {
        setConfirm(undefined)
        focusStatusRef.current = true
        reloadResolutionRef.current = 'processed'
        pushNotice('warning', tRef.current('reviews.notice.processedPending'))
        requestReload()
        return
      }
      if (contextMissing) {
        setConfirm(undefined)
        focusStatusRef.current = true
        reloadResolutionRef.current = 'contextMissing'
        pushNotice('warning', tRef.current('reviews.notice.contextMissingPending'))
        requestReload()
        return
      }
      reloadResolutionRef.current = undefined
      setNotice(undefined)
      setMutationError(reviewActionError(actionError, tRef.current))
    } finally {
      inflightRef.current = false
    }
  }

  const activeConfirm = confirm
  const confirmPending = mutation.pending
  const busyList = loading || loadingMore || error !== undefined
  const unconfirmedSet = new Set(unconfirmed)

  return (
    <div className="wc-page wc-reviews">
      <PageHeader
        title={t('tabs.reviews')}
        subtitle={t('reviews.subtitle')}
        actions={
          <Button
            size="sm"
            onClick={manualRefresh}
            disabled={loading || mutation.pending}
            aria-label={t('reviews.refreshAria')}
          >
            {t('common.refresh')}
          </Button>
        }
      />
      <div ref={statusRef} className="wc-review-live" role="status" aria-live="polite" aria-atomic="true" tabIndex={-1}>
        {notice ? (
          <div key={notice.seq}>
            <Alert tone={notice.tone}>{notice.text}</Alert>
          </div>
        ) : null}
      </div>
      {error ? (
        <Alert
          tone="error"
          role="alert"
          title={t('reviews.loadError')}
          action={
            <Button size="sm" onClick={manualRefresh} disabled={loading}>
              {t('common.retry')}
            </Button>
          }
        >
          {errorText(error, t)}
        </Alert>
      ) : null}
      {mutationError && activeConfirm === undefined ? (
        <Alert tone="error" role="alert">
          {mutationError}
        </Alert>
      ) : null}

      {loading && items.length === 0 ? <Skeleton label={t('common.loading')} rows={6} /> : null}
      {hasLoaded && !loading && !error && items.length === 0 ? (
        <EmptyState title={t('reviews.empty.title')} hint={t('reviews.empty.hint')} />
      ) : null}

      {items.length > 0 ? (
        <div className="wc-reviews-list" aria-busy={loading}>
          {items.map((item) => {
            const isUnconfirmed = unconfirmedSet.has(item.id)
            const approveDisabled =
              mutation.pending ||
              busyList ||
              isUnconfirmed ||
              item.target === null ||
              item.history.status === 'unavailable'
            const rejectDisabled = mutation.pending || loading || error !== undefined || isUnconfirmed
            return (
              <ReviewCard
                key={item.id}
                item={item}
                approveDisabled={approveDisabled}
                rejectDisabled={rejectDisabled}
                unconfirmed={isUnconfirmed}
                onAction={openConfirm}
              />
            )
          })}
        </div>
      ) : null}

      {loadMoreError ? (
        <Alert
          tone="error"
          role="alert"
          title={t('reviews.loadMoreError')}
          action={
            <Button size="sm" onClick={loadMore} disabled={loadingMore || loading}>
              {loadingMore ? t('common.loading') : t('reviews.loadMoreRetry')}
            </Button>
          }
        >
          {errorText(loadMoreError, t)}
        </Alert>
      ) : null}

      {nextCursor !== null && error === undefined ? (
        <div className="wc-review-load-more">
          <Button
            size="sm"
            onClick={loadMore}
            disabled={loadingMore || loading || mutation.pending}
            aria-label={t('reviews.loadMore')}
          >
            {loadingMore ? t('common.loading') : t('reviews.loadMore')}
          </Button>
        </div>
      ) : null}

      <Modal
        open={activeConfirm !== undefined}
        title={
          activeConfirm
            ? t(activeConfirm.action === 'approve' ? 'reviews.confirm.title.approve' : 'reviews.confirm.title.reject')
            : ''
        }
        closeLabel={t('dialog.close')}
        onClose={closeConfirm}
        closeDisabled={confirmPending}
        initialFocusRef={cancelRef}
        footer={
          <>
            <Button ref={cancelRef} size="md" onClick={closeConfirm} disabled={confirmPending}>
              {t('common.cancel')}
            </Button>
            <Button
              size="md"
              variant={activeConfirm?.action === 'reject' ? 'danger' : 'primary'}
              onClick={() => {
                if (activeConfirm) void submitConfirm(activeConfirm)
              }}
              disabled={confirmPending}
            >
              {confirmPending
                ? t('reviews.confirm.pending')
                : t(
                    activeConfirm?.action === 'reject'
                      ? 'reviews.confirm.rejectButton'
                      : 'reviews.confirm.approveButton',
                  )}
            </Button>
          </>
        }
      >
        {activeConfirm ? (
          <>
            <p className="wc-hint">{t('reviews.confirm.readonlyNote')}</p>
            <p className="wc-muted">
              {t(
                activeConfirm.action === 'approve'
                  ? 'reviews.confirm.approveConsequence'
                  : 'reviews.confirm.rejectConsequence',
              )}
            </p>
            {mutationError ? (
              <Alert
                tone="error"
                role="alert"
                action={
                  <Button
                    size="sm"
                    disabled={confirmPending}
                    onClick={() => {
                      setConfirm(undefined)
                      manualRefresh()
                    }}
                  >
                    {t('reviews.confirm.refresh')}
                  </Button>
                }
              >
                {mutationError}
              </Alert>
            ) : null}
            {confirmPending ? <p className="wc-hint">{t('reviews.confirm.pendingHint')}</p> : null}
            <section className="wc-review-section" aria-label={t('reviews.draft.label')}>
              <h3 className="wc-review-section-title">{t('reviews.draft.label')}</h3>
              <p className="wc-review-draft-text">{activeConfirm.item.draft.text}</p>
            </section>
            <section className="wc-review-section" aria-label={t('reviews.target.label')}>
              <h3 className="wc-review-section-title">{t('reviews.target.label')}</h3>
              {activeConfirm.item.target ? (
                <TargetFacts target={activeConfirm.item.target} />
              ) : (
                <Alert tone="warning">{t('reviews.target.missing')}</Alert>
              )}
            </section>
          </>
        ) : null}
      </Modal>
    </div>
  )
}
