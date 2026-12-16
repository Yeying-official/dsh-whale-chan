// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { zh } from '../src/client/locale.ts'
import { timeText } from '../src/client/format.ts'
import {
  failure,
  pathOf,
  queryOf,
  reply,
  renderPanel,
  requestBodies,
  requestCount,
  resetPanelTest,
  reviewActionFixture,
  reviewHistoryItemFixture,
  reviewItemFixture,
  reviewPage,
  reviewTargetFixture,
} from './client-harness.tsx'
import type { Reply, RequestInfo } from './client-harness.tsx'
import type { ReviewItem } from '../src/shared/models.ts'

afterEach(resetPanelTest)

function renderReviews(handler: Parameters<typeof renderPanel>[0]) {
  window.location.hash = '#reviews'
  return renderPanel(handler)
}

function routeHandler(
  get: (request: RequestInfo, call: number) => Reply,
  post?: (kind: 'approve' | 'reject', request: RequestInfo, call: number) => Reply,
) {
  let getCalls = 0
  let approveCalls = 0
  let rejectCalls = 0
  return (request: RequestInfo): Reply | undefined => {
    const path = pathOf(request.url)
    if (path === 'reviews' && request.method === 'GET') {
      getCalls += 1
      return get(request, getCalls)
    }
    const match = /^reviews\/(.+)\/(approve|reject)$/.exec(path)
    if (match && request.method === 'POST') {
      const kind = match[2] as 'approve' | 'reject'
      const call = kind === 'approve' ? ++approveCalls : ++rejectCalls
      const decisionId = decodeURIComponent(match[1] ?? '')
      if (post) return post(kind, request, call)
      return reply(
        200,
        reviewActionFixture(
          kind === 'reject' ? { decisionId, action: 'rejected', status: 'rejected', outboundId: null } : { decisionId },
        ),
      )
    }
    return undefined
  }
}

function targetName(item: ReviewItem): string {
  if (!item.target) return zh['reviews.target.missingShort']
  return item.target.title.trim().length > 0 ? item.target.title : item.target.threadKey
}

function approveName(item: ReviewItem): string {
  return zh['reviews.action.approveAria'].replace('{target}', targetName(item)).replace('{id}', item.id)
}

function rejectName(item: ReviewItem): string {
  return zh['reviews.action.rejectAria'].replace('{target}', targetName(item)).replace('{id}', item.id)
}

function cardDrafts(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('.wc-review-card .wc-review-draft-text'))
}

function findCardDraft(text: string): HTMLElement | undefined {
  return cardDrafts().find((node) => node.textContent === text)
}

async function waitForCardDraft(text: string): Promise<HTMLElement> {
  return waitFor(() => {
    const node = findCardDraft(text)
    expect(node).toBeTruthy()
    return node as HTMLElement
  })
}

describe('reviews page loading and paging', () => {
  it('requests the first page with limit 20, shows a skeleton and then the empty state', async () => {
    const view = renderReviews((request) => {
      if (pathOf(request.url) === 'reviews') return reply(200, reviewPage([]))
      return undefined
    })
    expect(document.querySelector('.wc-skeleton')).toBeTruthy()
    expect(await screen.findByText(zh['reviews.empty.title'])).toBeTruthy()
    expect(screen.getByText(zh['reviews.empty.hint'])).toBeTruthy()
    expect(screen.queryByRole('button', { name: /批准发送：/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /驳回草稿：/ })).toBeNull()
    const gets = view.fetchMock.mock.calls.filter(([input, init]) => {
      const url = new URL(String(input), 'http://127.0.0.1')
      return (init?.method ?? 'GET') === 'GET' && pathOf(url) === 'reviews'
    })
    expect(gets).toHaveLength(1)
    const firstUrl = new URL(String(gets[0]?.[0]), 'http://127.0.0.1')
    expect(queryOf(firstUrl, 'limit')).toBe('20')
    expect(queryOf(firstUrl, 'cursor')).toBeNull()
  })

  it('shows an initial error with retry and no action buttons, then loads after retry', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    const view = renderReviews(
      routeHandler((_request, call) =>
        call === 1 ? failure(503, 'reviews_unavailable') : reply(200, reviewPage([item])),
      ),
    )
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(zh['reviews.loadError'])).toBeTruthy()
    expect(within(alert).getByText(zh['reviews.error.unavailable'])).toBeTruthy()
    expect(screen.queryByRole('button', { name: approveName(item) })).toBeNull()
    expect(screen.queryByRole('button', { name: rejectName(item) })).toBeNull()
    expect(screen.queryByText(zh['reviews.empty.title'])).toBeNull()
    await user.click(within(alert).getByRole('button', { name: zh['common.retry'] }))
    await waitForCardDraft(item.draft.text)
    expect(requestCount(view.fetchMock, 'GET', 'reviews')).toBe(2)
  })

  it('manually refreshes the first page', async () => {
    const user = userEvent.setup()
    const first = reviewItemFixture({ id: 'decision-1', draft: { text: '第一份草稿', researched: false, sources: [] } })
    const second = reviewItemFixture({
      id: 'decision-2',
      draft: { text: '第二份草稿', researched: false, sources: [] },
      target: reviewTargetFixture({
        title: '另一个群',
        threadKey: 'group:cid-2',
        targetId: 'group-2',
        conversationId: 'cid-2',
      }),
    })
    let getCalls = 0
    renderReviews(
      routeHandler((_request, _call) => {
        getCalls += 1
        return reply(200, reviewPage([getCalls === 1 ? first : second]))
      }),
    )
    await waitForCardDraft(first.draft.text)
    await user.click(screen.getByRole('button', { name: zh['reviews.refreshAria'] }))
    await waitForCardDraft(second.draft.text)
    expect(findCardDraft(first.draft.text)).toBeUndefined()
    expect(getCalls).toBe(2)
  })

  it('loads more with the cursor, appends cards and hides the button on the last page', async () => {
    const user = userEvent.setup()
    const item1 = reviewItemFixture({ id: 'decision-1', draft: { text: '草稿一', researched: false, sources: [] } })
    const item2 = reviewItemFixture({ id: 'decision-2', draft: { text: '草稿二', researched: false, sources: [] } })
    const item3 = reviewItemFixture({ id: 'decision-3', draft: { text: '草稿三', researched: false, sources: [] } })
    const view = renderReviews(
      routeHandler((request, call) =>
        call === 1 ? reply(200, reviewPage([item1, item2], 'cursor-1')) : reply(200, reviewPage([item3], null)),
      ),
    )
    await waitForCardDraft(item1.draft.text)
    expect(findCardDraft(item2.draft.text)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: zh['reviews.loadMore'] }))
    await waitForCardDraft(item3.draft.text)
    expect(findCardDraft(item1.draft.text)).toBeTruthy()
    expect(findCardDraft(item2.draft.text)).toBeTruthy()
    const gets = view.fetchMock.mock.calls.filter(([input, init]) => {
      const url = new URL(String(input), 'http://127.0.0.1')
      return (init?.method ?? 'GET') === 'GET' && pathOf(url) === 'reviews'
    })
    expect(gets).toHaveLength(2)
    const secondUrl = new URL(String(gets[1]?.[0]), 'http://127.0.0.1')
    expect(queryOf(secondUrl, 'cursor')).toBe('cursor-1')
    expect(queryOf(secondUrl, 'limit')).toBe('20')
    expect(screen.queryByRole('button', { name: zh['reviews.loadMore'] })).toBeNull()
  })

  it('keeps loaded cards when loading more fails and retries the next page', async () => {
    const user = userEvent.setup()
    const item1 = reviewItemFixture({ id: 'decision-1', draft: { text: '已加载草稿', researched: false, sources: [] } })
    const item2 = reviewItemFixture({ id: 'decision-2', draft: { text: '下一页草稿', researched: false, sources: [] } })
    const view = renderReviews(
      routeHandler((request, call) => {
        if (call === 1) return reply(200, reviewPage([item1], 'cursor-1'))
        if (queryOf(request.url, 'cursor') === 'cursor-1' && call === 2) {
          return failure(503, 'reviews_unavailable')
        }
        return reply(200, reviewPage([item2], null))
      }),
    )
    await waitForCardDraft(item1.draft.text)
    await user.click(screen.getByRole('button', { name: zh['reviews.loadMore'] }))
    expect(await screen.findByText(zh['reviews.loadMoreError'])).toBeTruthy()
    expect(findCardDraft(item1.draft.text)).toBeTruthy()
    const approve = screen.getByRole('button', { name: approveName(item1) }) as HTMLButtonElement
    const reject = screen.getByRole('button', { name: rejectName(item1) }) as HTMLButtonElement
    expect(approve.disabled).toBe(false)
    expect(reject.disabled).toBe(false)
    await user.click(reject)
    let dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(zh['reviews.confirm.rejectConsequence'])).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: zh['common.cancel'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await user.click(approve)
    dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(zh['reviews.confirm.approveConsequence'])).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: zh['common.cancel'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(0)
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/reject')).toBe(0)
    await user.click(screen.getByRole('button', { name: zh['reviews.loadMoreRetry'] }))
    await waitForCardDraft(item2.draft.text)
    expect(findCardDraft(item1.draft.text)).toBeTruthy()
    expect(screen.queryByText(zh['reviews.loadMoreError'])).toBeNull()
    expect(requestCount(view.fetchMock, 'GET', 'reviews')).toBe(3)
    const getUrls = view.fetchMock.mock.calls
      .filter(([input, init]) => {
        const url = new URL(String(input), 'http://127.0.0.1')
        return (init?.method ?? 'GET') === 'GET' && pathOf(url) === 'reviews'
      })
      .map(([input]) => new URL(String(input), 'http://127.0.0.1'))
    expect(getUrls.map((url) => queryOf(url, 'cursor'))).toEqual([null, 'cursor-1', 'cursor-1'])
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(0)
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/reject')).toBe(0)
  })

  it('does not start a second load-more request while one is in flight', async () => {
    const user = userEvent.setup()
    const item1 = reviewItemFixture({ id: 'decision-1', draft: { text: '第一页草稿', researched: false, sources: [] } })
    const item2 = reviewItemFixture({ id: 'decision-2', draft: { text: '第二页草稿', researched: false, sources: [] } })
    const view = renderReviews(
      routeHandler((_request, call) =>
        call === 1 ? reply(200, reviewPage([item1], 'cursor-1')) : reply(200, reviewPage([item2], null)),
      ),
    )
    await waitForCardDraft(item1.draft.text)
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const baseFetch = view.fetchMock
    let moreRequests = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = new URL(String(input), 'http://127.0.0.1')
        if ((init?.method ?? 'GET') === 'GET' && pathOf(url) === 'reviews' && queryOf(url, 'cursor') === 'cursor-1') {
          moreRequests += 1
          await gate
        }
        return baseFetch(input, init)
      }),
    )
    const loadMore = screen.getByRole('button', { name: zh['reviews.loadMore'] }) as HTMLButtonElement
    await user.click(loadMore)
    expect(moreRequests).toBe(1)
    const inFlight = screen.getByRole('button', { name: zh['reviews.loadMore'] }) as HTMLButtonElement
    expect(inFlight.disabled).toBe(true)
    expect(inFlight.textContent).toBe(zh['common.loading'])
    expect((screen.getByRole('button', { name: approveName(item1) }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: rejectName(item1) }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(inFlight)
    await Promise.resolve()
    expect(moreRequests).toBe(1)
    release()
    await waitForCardDraft(item2.draft.text)
    expect(moreRequests).toBe(1)
  })
})

describe('reviews cards and read-only projection', () => {
  it('renders the draft verbatim, target fields and five ascending history entries without edit controls', async () => {
    const draftText = '  第一行\n\n第二行   😀\n保留空白  '
    const target = reviewTargetFixture({
      title: '小明私聊',
      conversationType: 'dm',
      threadKey: 'dm:user-1',
      targetId: 'dm-1',
      conversationId: 'cid-9',
      peer: 'open:peer-9',
    })
    const historyItems = [
      reviewHistoryItemFixture({
        id: 'h1',
        direction: 'incoming',
        authorId: 'user-1',
        authorName: '小明',
        text: '第一条\n历史',
        at: '2026-11-03T01:00:00.000Z',
      }),
      reviewHistoryItemFixture({
        id: 'h2',
        direction: 'outgoing',
        authorId: 'assistant',
        authorName: 'assistant',
        text: '第二条 😀 回复',
        at: '2026-11-03T01:01:00.000Z',
      }),
      reviewHistoryItemFixture({
        id: 'h3',
        direction: 'incoming',
        authorId: 'user-1',
        authorName: '小明',
        text: '第三条',
        at: '2026-11-03T01:02:00.000Z',
      }),
      reviewHistoryItemFixture({
        id: 'h4',
        direction: 'outgoing',
        authorId: 'assistant',
        authorName: 'assistant',
        text: '第四条',
        at: '2026-11-03T01:03:00.000Z',
      }),
      reviewHistoryItemFixture({
        id: 'h5',
        direction: 'incoming',
        authorId: 'user-1',
        authorName: '小明',
        text: '第五条',
        at: '2026-11-03T01:04:00.000Z',
      }),
    ]
    const item = reviewItemFixture({
      draft: { text: draftText, researched: true, sources: ['https://example.test/a'] },
      target,
      history: { status: 'ok', items: historyItems },
    })
    renderReviews(routeHandler(() => reply(200, reviewPage([item]))))
    const draft = await waitForCardDraft(draftText)
    expect(draft.textContent).toBe(draftText)
    expect(draft.tagName).toBe('P')
    const card = draft.closest('.wc-card') as HTMLElement
    expect(card).toBeTruthy()
    expect(within(card).getByText(target.title)).toBeTruthy()
    expect(within(card).getByText(zh['reviews.target.type.dm'])).toBeTruthy()
    expect(within(card).getByText(target.threadKey)).toBeTruthy()
    expect(within(card).getByText(target.targetId)).toBeTruthy()
    expect(within(card).getByText(target.conversationId)).toBeTruthy()
    expect(within(card).getByText(target.peer ?? '')).toBeTruthy()
    expect(within(card).getByText(zh['reviews.card.id'])).toBeTruthy()
    expect(within(card).getByText(item.id)).toBeTruthy()
    const historyNodes = Array.from(card.querySelectorAll<HTMLElement>('.wc-review-history-item'))
    expect(historyNodes).toHaveLength(5)
    historyItems.forEach((entry, index) => {
      const node = historyNodes[index]
      expect(node?.querySelector('.wc-review-history-text')?.textContent).toBe(entry.text)
      expect(node?.querySelector('time')?.getAttribute('datetime')).toBe(entry.at)
      expect(node?.textContent).toContain(timeText(entry.at))
    })
    expect(historyNodes[0]?.textContent).toContain(zh['reviews.history.direction.incoming'])
    expect(historyNodes[0]?.textContent).toContain('小明')
    expect(historyNodes[0]?.textContent).toContain('user-1')
    expect(historyNodes[1]?.textContent).toContain(zh['reviews.history.direction.outgoing'])
    expect(historyNodes[1]?.textContent).toContain(zh['reviews.history.author.assistant'])
    expect(historyNodes[1]?.textContent).not.toContain('assistant')
    expect(within(card).queryByRole('textbox')).toBeNull()
    expect(card.querySelector('textarea, input, select, [contenteditable="true"]')).toBeNull()
    expect((screen.getByRole('button', { name: approveName(item) }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: rejectName(item) }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('disables approval with a visible linked reason when history is unavailable, while rejection still works', async () => {
    const user = userEvent.setup()
    const unavailable = reviewItemFixture({
      id: 'decision-unavailable',
      draft: { text: '历史不可用草稿', researched: false, sources: [] },
      target: reviewTargetFixture({ title: '历史不可用群' }),
      history: { status: 'unavailable', items: [] },
    })
    const empty = reviewItemFixture({
      id: 'decision-empty',
      draft: { text: '历史为空草稿', researched: false, sources: [] },
      target: reviewTargetFixture({ title: '空历史群', threadKey: 'group:cid-empty', targetId: 'group-empty' }),
      history: { status: 'ok', items: [] },
    })
    let rejected = false
    const view = renderReviews(
      routeHandler(
        () => reply(200, reviewPage(rejected ? [empty] : [unavailable, empty])),
        (kind) => {
          expect(kind).toBe('reject')
          rejected = true
          return reply(
            200,
            reviewActionFixture({
              decisionId: unavailable.id,
              action: 'rejected',
              status: 'rejected',
              outboundId: null,
            }),
          )
        },
      ),
    )
    await waitForCardDraft(unavailable.draft.text)
    expect(screen.getByText(zh['reviews.history.unavailable'])).toBeTruthy()
    expect(screen.getByText(zh['reviews.history.empty'])).toBeTruthy()
    expect(screen.getByText(zh['reviews.approve.unavailable.history'])).toBeTruthy()
    const approveUnavailable = screen.getByRole('button', {
      name: approveName(unavailable),
    }) as HTMLButtonElement
    expect(approveUnavailable.disabled).toBe(true)
    const describedBy = approveUnavailable.getAttribute('aria-describedby')
    expect(describedBy).toBeTruthy()
    const describedIds = (describedBy ?? '').split(' ')
    expect(describedIds.length).toBeGreaterThanOrEqual(1)
    const describedText = describedIds.map((id) => document.getElementById(id)?.textContent ?? '').join(' ')
    expect(describedText).toContain(zh['reviews.history.unavailable'])
    expect(describedText).toContain(zh['reviews.approve.unavailable.history'])
    const rejectUnavailable = screen.getByRole('button', { name: rejectName(unavailable) }) as HTMLButtonElement
    expect(rejectUnavailable.disabled).toBe(false)
    expect((screen.getByRole('button', { name: approveName(empty) }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: rejectName(empty) }) as HTMLButtonElement).disabled).toBe(false)
    fireEvent.click(approveUnavailable)
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(rejectUnavailable)
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(zh['reviews.confirm.rejectConsequence'])).toBeTruthy()
    expect(dialog.querySelector('.wc-review-draft-text')?.textContent).toBe(unavailable.draft.text)
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.rejectButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(screen.getByText(zh['reviews.success.reject'])).toBeTruthy())
    expect(requestCount(view.fetchMock, 'POST', `reviews/${unavailable.id}/reject`)).toBe(1)
    expect(requestCount(view.fetchMock, 'POST', `reviews/${unavailable.id}/approve`)).toBe(0)
    await waitFor(() => expect(findCardDraft(unavailable.draft.text)).toBeUndefined())
    expect(findCardDraft(empty.draft.text)).toBeTruthy()
  })

  it('keeps a target-less card readable and rejectable while disabling approval with an explanation', async () => {
    const user = userEvent.setup()
    const draftText = '无目标草稿 😀\n保留换行'
    const item = reviewItemFixture({
      id: 'decision-null',
      draft: { text: draftText, researched: false, sources: [] },
      target: null,
      history: { status: 'ok', items: [] },
    })
    const view = renderReviews(routeHandler((_request, call) => reply(200, reviewPage(call === 1 ? [item] : []))))
    await waitForCardDraft(draftText)
    const approve = screen.getByRole('button', { name: approveName(item) }) as HTMLButtonElement
    const reject = screen.getByRole('button', { name: rejectName(item) }) as HTMLButtonElement
    expect(approve.disabled).toBe(true)
    expect(reject.disabled).toBe(false)
    expect(screen.getByText(zh['reviews.target.missing'])).toBeTruthy()
    expect(approve.getAttribute('aria-describedby')).toBeTruthy()
    await user.click(reject)
    const dialog = await screen.findByRole('dialog')
    expect(dialog.querySelector('.wc-review-draft-text')?.textContent).toBe(draftText)
    expect(within(dialog).getByText(zh['reviews.target.missing'])).toBeTruthy()
    expect(within(dialog).getByText(zh['reviews.confirm.rejectConsequence'])).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.rejectButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(screen.getByText(zh['reviews.success.reject'])).toBeTruthy())
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-null/reject')).toBe(1)
  })
})

describe('reviews decisions', () => {
  it('confirms approval with a read-only copy, posts only the decision id, announces queued state and reloads', async () => {
    const user = userEvent.setup()
    const draftText = '  原样\n草稿 😀  '
    const item = reviewItemFixture({
      draft: { text: draftText, researched: false, sources: [] },
      target: reviewTargetFixture({ title: '项目群', peer: undefined }),
    })
    let getCalls = 0
    let approved = false
    const view = renderReviews(
      routeHandler(
        (_request, _call) => {
          getCalls += 1
          return reply(200, reviewPage(approved ? [] : [item]))
        },
        (kind) => {
          expect(kind).toBe('approve')
          approved = true
          return reply(200, reviewActionFixture({ decisionId: item.id }))
        },
      ),
    )
    await waitForCardDraft(draftText)
    const trigger = screen.getByRole('button', { name: approveName(item) })
    await user.click(trigger)
    const dialog = await screen.findByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(within(dialog).getByText(zh['reviews.confirm.title.approve'])).toBeTruthy()
    expect(dialog.querySelector('.wc-review-draft-text')?.textContent).toBe(draftText)
    expect(within(dialog).getByText(zh['reviews.confirm.approveConsequence'])).toBeTruthy()
    expect(within(dialog).getByText(item.target?.title ?? '')).toBeTruthy()
    expect(within(dialog).getByText(item.target?.threadKey ?? '')).toBeTruthy()
    expect(within(dialog).getByText(item.target?.targetId ?? '')).toBeTruthy()
    expect(within(dialog).getByText(item.target?.conversationId ?? '')).toBeTruthy()
    expect(dialog.querySelector('textarea, input, select, [contenteditable="true"]')).toBeNull()
    const cancel = within(dialog).getByRole('button', { name: zh['common.cancel'] })
    expect(document.activeElement).toBe(cancel)
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(screen.getByText(zh['reviews.success.approve'])).toBeTruthy())
    const status = screen.getByText(zh['reviews.success.approve']).closest('[role="status"]')
    expect(status).toBeTruthy()
    expect(status?.getAttribute('aria-live')).toBe('polite')
    expect(status?.getAttribute('tabindex')).toBe('-1')
    await waitFor(() => expect(document.activeElement).toBe(status))
    expect(document.activeElement).not.toBe(document.body)
    expect(status?.textContent).not.toContain('已发送')
    expect(status?.textContent).not.toContain('已送达')
    expect(requestBodies(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toEqual([undefined])
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
    await waitFor(() => expect(getCalls).toBeGreaterThanOrEqual(2))
    expect(await screen.findByText(zh['reviews.empty.title'])).toBeTruthy()
    expect(findCardDraft(draftText)).toBeUndefined()
  })

  it('keeps the live region mounted and replaces its content for repeated identical success notices', async () => {
    const user = userEvent.setup()
    const item1 = reviewItemFixture({
      id: 'decision-1',
      draft: { text: '第一份批准草稿', researched: false, sources: [] },
    })
    const item2 = reviewItemFixture({
      id: 'decision-2',
      draft: { text: '第二份批准草稿', researched: false, sources: [] },
      target: reviewTargetFixture({
        title: '第二个群',
        threadKey: 'group:cid-2',
        targetId: 'group-2',
        conversationId: 'cid-2',
      }),
    })
    let approvedCount = 0
    renderReviews(
      routeHandler(
        (_request, _call) =>
          reply(200, reviewPage(approvedCount === 0 ? [item1, item2] : approvedCount === 1 ? [item2] : [])),
        () => {
          approvedCount += 1
          return reply(200, reviewActionFixture())
        },
      ),
    )
    await waitForCardDraft(item1.draft.text)
    const live = document.querySelector('.wc-review-live') as HTMLElement
    expect(live).toBeTruthy()
    expect(live.getAttribute('role')).toBe('status')
    expect(live.getAttribute('aria-live')).toBe('polite')
    expect(live.getAttribute('tabindex')).toBe('-1')
    expect(live.childElementCount).toBe(0)

    await user.click(screen.getByRole('button', { name: approveName(item1) }))
    let dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(live.textContent).toContain(zh['reviews.success.approve']))
    const firstNode = live.firstElementChild
    expect(firstNode).toBeTruthy()
    const firstText = live.textContent
    expect(document.querySelector('.wc-review-live')).toBe(live)

    await waitForCardDraft(item2.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item2) }))
    dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(approvedCount).toBe(2))
    await waitFor(() => expect(live.firstElementChild).not.toBe(firstNode))
    expect(live.textContent).toBe(firstText)
    expect(document.querySelector('.wc-review-live')).toBe(live)
    expect(live.getAttribute('role')).toBe('status')
    expect(live.getAttribute('aria-live')).toBe('polite')
    const css = readFileSync('src/client/client.css', 'utf8')
    const emptyRule = css.slice(
      css.indexOf('.wc-review-live:empty {'),
      css.indexOf('}', css.indexOf('.wc-review-live:empty {')) + 1,
    )
    expect(emptyRule).toContain('position: absolute')
    expect(emptyRule).toContain('clip:')
    expect(emptyRule).not.toContain('display: none')
    expect(emptyRule).not.toContain('visibility: hidden')
  })

  it('rejects after confirmation with only the reject request and the exact status copy', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    let rejected = false
    const view = renderReviews(
      routeHandler(
        (_request, _call) => reply(200, reviewPage(rejected ? [] : [item])),
        (kind, _request, _call) => {
          expect(kind).toBe('reject')
          rejected = true
          return reply(
            200,
            reviewActionFixture({
              decisionId: item.id,
              action: 'rejected',
              status: 'rejected',
              outboundId: null,
            }),
          )
        },
      ),
    )
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: rejectName(item) }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(zh['reviews.confirm.title.reject'])).toBeTruthy()
    expect(within(dialog).getByText(zh['reviews.confirm.rejectConsequence'])).toBeTruthy()
    expect(dialog.querySelector('.wc-review-draft-text')?.textContent).toBe(item.draft.text)
    expect(within(dialog).getByText(item.target?.title ?? '')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.rejectButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(screen.getByText(zh['reviews.success.reject'])).toBeTruthy())
    expect(requestBodies(view.fetchMock, 'POST', 'reviews/decision-1/reject')).toEqual([undefined])
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/reject')).toBe(1)
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(0)
    await waitFor(() => expect(findCardDraft(item.draft.text)).toBeUndefined())
    expect(await screen.findByText(zh['reviews.empty.title'])).toBeTruthy()
  })

  it('disables all actions while pending, ignores Escape and overlay, and does not double submit', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    const view = renderReviews(
      routeHandler(
        (_request, _call) => reply(200, reviewPage([item])),
        () => reply(200, reviewActionFixture()),
      ),
    )
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item) }))
    const dialog = await screen.findByRole('dialog')
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const baseFetch = view.fetchMock
    let postAttempts = 0
    const gated = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input), 'http://127.0.0.1')
      if ((init?.method ?? 'GET') === 'POST' && pathOf(url) === 'reviews/decision-1/approve') {
        postAttempts += 1
        await gate
      }
      return baseFetch(input, init)
    })
    vi.stubGlobal('fetch', gated)
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    const pendingButton = (await within(dialog).findByRole('button', {
      name: zh['reviews.confirm.pending'],
    })) as HTMLButtonElement
    expect(pendingButton.disabled).toBe(true)
    expect((within(dialog).getByRole('button', { name: zh['common.cancel'] }) as HTMLButtonElement).disabled).toBe(true)
    expect((within(dialog).getByRole('button', { name: zh['dialog.close'] }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: approveName(item) }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: rejectName(item) }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(pendingButton)
    expect(postAttempts).toBe(1)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeTruthy()
    fireEvent.mouseDown(document.querySelector('.wc-overlay') as Element)
    expect(screen.queryByRole('dialog')).toBeTruthy()
    expect(postAttempts).toBe(1)
    release()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(screen.getByText(zh['reviews.success.approve'])).toBeTruthy())
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
  })

  it('traps focus inside the dialog and restores it to the trigger on Escape and overlay close', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    renderReviews(routeHandler(() => reply(200, reviewPage([item]))))
    await waitForCardDraft(item.draft.text)
    const trigger = screen.getByRole('button', { name: approveName(item) })
    trigger.focus()
    await user.click(trigger)
    const dialog = await screen.findByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    const titleId = dialog.getAttribute('aria-labelledby')
    expect(titleId).toBeTruthy()
    expect(document.getElementById(titleId ?? '')?.textContent).toBe(zh['reviews.confirm.title.approve'])
    const cancel = within(dialog).getByRole('button', { name: zh['common.cancel'] })
    const confirm = within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] })
    const close = within(dialog).getByRole('button', { name: zh['dialog.close'] })
    expect(document.activeElement).toBe(cancel)
    await user.tab()
    expect(document.activeElement).toBe(confirm)
    await user.tab()
    expect(document.activeElement).toBe(close)
    await user.tab()
    expect(document.activeElement).toBe(cancel)
    await user.keyboard('{Shift>}{Tab}{/Shift}')
    expect(document.activeElement).toBe(close)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(trigger)
    await user.click(trigger)
    await screen.findByRole('dialog')
    fireEvent.mouseDown(document.querySelector('.wc-overlay') as Element)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(document.activeElement).toBe(trigger)
  })
})

describe('reviews failure recovery', () => {
  it.each([
    ['notReviewable', failure(409, 'notReviewable')],
    ['unknownDecision', failure(404, 'unknownDecision')],
  ] as const)('closes on %s, shows processed copy, reloads and never resubmits', async (_name, actionReply) => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    let getCalls = 0
    const view = renderReviews(
      routeHandler(
        (_request, _call) => {
          getCalls += 1
          return reply(200, reviewPage(getCalls === 1 ? [item] : []))
        },
        () => actionReply,
      ),
    )
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item) }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(getCalls).toBeGreaterThanOrEqual(2))
    expect(await screen.findByText(zh['reviews.notice.processedResolved'])).toBeTruthy()
    expect(screen.queryByText(zh['reviews.notice.processedPending'])).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
    expect(screen.queryByText(zh['reviews.success.approve'])).toBeNull()
    expect(await screen.findByText(zh['reviews.empty.title'])).toBeTruthy()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
  })

  it('keeps rejection available after reviewContextMissing, reloads and never reports success', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    const after = { ...item, target: null }
    let getCalls = 0
    const view = renderReviews(
      routeHandler(
        (_request, _call) => {
          getCalls += 1
          return reply(200, reviewPage(getCalls === 1 ? [item] : [after]))
        },
        () => failure(409, 'reviewContextMissing'),
      ),
    )
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item) }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(getCalls).toBeGreaterThanOrEqual(2))
    expect(await screen.findByText(zh['reviews.notice.contextMissingResolved'])).toBeTruthy()
    expect(screen.queryByText(zh['reviews.notice.contextMissingPending'])).toBeNull()
    expect(screen.getByText(zh['reviews.target.missing'])).toBeTruthy()
    expect((screen.getByRole('button', { name: rejectName(after) }) as HTMLButtonElement).disabled).toBe(false)
    expect((screen.getByRole('button', { name: approveName(after) }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByText(zh['reviews.success.approve'])).toBeNull()
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
  })

  it('keeps the dialog for manual retry after 503 without auto retrying', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    let getCalls = 0
    const view = renderReviews(
      routeHandler(
        (_request, _call) => {
          getCalls += 1
          return reply(200, reviewPage([item]))
        },
        (_kind, _request, call) =>
          call === 1 ? failure(503, 'reviews_unavailable') : reply(200, reviewActionFixture()),
      ),
    )
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item) }))
    let dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    expect(await within(dialog).findByText(zh['reviews.error.unavailable'])).toBeTruthy()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
    expect(getCalls).toBe(1)
    const retry = within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }) as HTMLButtonElement
    expect(retry.disabled).toBe(false)
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.refresh'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(getCalls).toBeGreaterThanOrEqual(2))
    expect(screen.queryByText(zh['reviews.error.unavailable'])).toBeNull()
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item) }))
    dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(screen.getByText(zh['reviews.success.approve'])).toBeTruthy())
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(2)
  })

  it('shows a localized failure and keeps the dialog for other server errors', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    renderReviews(
      routeHandler(
        () => reply(200, reviewPage([item])),
        () => failure(500, 'internal_error'),
      ),
    )
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item) }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    const expected = zh['reviews.error.actionFailed'].replace(
      '{message}',
      zh['errors.server'].replace('{status}', '500'),
    )
    expect(await within(dialog).findByText(expected)).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] })).toBeTruthy()
    expect(screen.queryByText(zh['reviews.success.approve'])).toBeNull()
  })

  it('clears a stale mutation error after a successful shell refresh reload', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    let getCalls = 0
    renderReviews(
      routeHandler(
        (_request, _call) => {
          getCalls += 1
          return reply(200, reviewPage([item]))
        },
        () => failure(503, 'reviews_unavailable'),
      ),
    )
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item) }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    expect(await within(dialog).findByText(zh['reviews.error.unavailable'])).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: zh['common.cancel'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(screen.getByText(zh['reviews.error.unavailable']).closest('[role="alert"]')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: zh['aria.refresh'] }))
    await waitFor(() => expect(getCalls).toBeGreaterThanOrEqual(2))
    await waitFor(() => expect(screen.queryByText(zh['reviews.error.unavailable'])).toBeNull())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('after a network failure reloads first, disables actions until confirmed, then restores a still-present card', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    let getCalls = 0
    const view = renderReviews(
      routeHandler(
        (_request, _call) => {
          getCalls += 1
          return reply(200, reviewPage([item]))
        },
        () => {
          throw new TypeError('network down')
        },
      ),
    )
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item) }))
    const dialog = await screen.findByRole('dialog')
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const baseFetch = view.fetchMock
    let holdGets = true
    let reloadAttempts = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = new URL(String(input), 'http://127.0.0.1')
        if (holdGets && (init?.method ?? 'GET') === 'GET' && pathOf(url) === 'reviews') {
          reloadAttempts += 1
          await gate
        }
        return baseFetch(input, init)
      }),
    )
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(await screen.findByText(zh['reviews.notice.unconfirmedPending'])).toBeTruthy()
    const live = document.querySelector('.wc-review-live')
    expect(live).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(live))
    expect(document.activeElement).not.toBe(document.body)
    await waitFor(() => expect(reloadAttempts).toBe(1))
    expect(screen.getByText(zh['reviews.action.unconfirmed'])).toBeTruthy()
    expect((screen.getByRole('button', { name: approveName(item) }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: rejectName(item) }) as HTMLButtonElement).disabled).toBe(true)
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
    expect(getCalls).toBe(1)
    release()
    await waitFor(() => expect(screen.getByText(zh['reviews.notice.unconfirmedStillPresent'])).toBeTruthy())
    await waitFor(() => expect(getCalls).toBe(3))
    const getUrls = view.fetchMock.mock.calls
      .filter(([input, init]) => {
        const url = new URL(String(input), 'http://127.0.0.1')
        return (init?.method ?? 'GET') === 'GET' && pathOf(url) === 'reviews'
      })
      .map(([input]) => new URL(String(input), 'http://127.0.0.1'))
    expect(getUrls.map((url) => queryOf(url, 'limit'))).toEqual(['20', '20', '100'])
    await waitFor(() =>
      expect((screen.getByRole('button', { name: approveName(item) }) as HTMLButtonElement).disabled).toBe(false),
    )
    expect((screen.getByRole('button', { name: rejectName(item) }) as HTMLButtonElement).disabled).toBe(false)
    expect(screen.queryByText(zh['reviews.action.unconfirmed'])).toBeNull()
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
    holdGets = false
  })

  it('after a network failure lets the reload remove an item already handled by the server', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    let getCalls = 0
    const view = renderReviews(
      routeHandler(
        (_request, _call) => {
          getCalls += 1
          return reply(200, reviewPage(getCalls === 1 ? [item] : []))
        },
        () => {
          throw new TypeError('network down')
        },
      ),
    )
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item) }))
    const dialog = await screen.findByRole('dialog')
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const baseFetch = view.fetchMock
    let reloadAttempts = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = new URL(String(input), 'http://127.0.0.1')
        if ((init?.method ?? 'GET') === 'GET' && pathOf(url) === 'reviews') {
          reloadAttempts += 1
          await gate
        }
        return baseFetch(input, init)
      }),
    )
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(reloadAttempts).toBe(1))
    expect((screen.getByRole('button', { name: approveName(item) }) as HTMLButtonElement).disabled).toBe(true)
    release()
    await waitFor(() => expect(screen.getByText(zh['reviews.notice.unconfirmedRemoved'])).toBeTruthy())
    await waitFor(() => expect(findCardDraft(item.draft.text)).toBeUndefined())
    expect(await screen.findByText(zh['reviews.empty.title'])).toBeTruthy()
    expect(screen.queryByRole('button', { name: approveName(item) })).toBeNull()
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
    expect(getCalls).toBe(3)
  })

  it('does not clear a page-2 unconfirmed item on a first-page-only reload and checks the full list before restoring it', async () => {
    const user = userEvent.setup()
    const item1 = reviewItemFixture({
      id: 'decision-1',
      draft: { text: '第一页草稿', researched: false, sources: [] },
      target: reviewTargetFixture({
        title: '第一页群',
        threadKey: 'group:cid-1',
        targetId: 'group-1',
        conversationId: 'cid-1',
      }),
    })
    const item2 = reviewItemFixture({
      id: 'decision-2',
      draft: { text: '第二页草稿', researched: false, sources: [] },
      target: reviewTargetFixture({
        title: '第二页群',
        threadKey: 'group:cid-2',
        targetId: 'group-2',
        conversationId: 'cid-2',
      }),
    })
    let processed = false
    let postCalls = 0
    const view = renderReviews(
      routeHandler(
        (request, _call) => {
          const limit = queryOf(request.url, 'limit')
          const cursor = queryOf(request.url, 'cursor')
          if (processed) return reply(200, reviewPage([], null))
          if (limit === '100') {
            if (cursor === null) return reply(200, reviewPage([item1], 'scan-cursor'))
            if (cursor === 'scan-cursor') return reply(200, reviewPage([item2], null))
          }
          if (cursor === 'page-2') return reply(200, reviewPage([item2], null))
          return reply(200, reviewPage([item1], 'page-2'))
        },
        (kind, _request) => {
          if (kind === 'approve') {
            postCalls += 1
            if (postCalls === 1) throw new TypeError('network down')
            processed = true
            return reply(200, reviewActionFixture({ decisionId: item2.id }))
          }
          return reply(
            200,
            reviewActionFixture({
              decisionId: item2.id,
              action: 'rejected',
              status: 'rejected',
              outboundId: null,
            }),
          )
        },
      ),
    )
    await waitForCardDraft(item1.draft.text)
    await user.click(screen.getByRole('button', { name: zh['reviews.loadMore'] }))
    await waitForCardDraft(item2.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item2) }))
    const dialog = await screen.findByRole('dialog')
    let releaseFirst!: () => void
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    let releaseScan!: () => void
    const scanGate = new Promise<void>((resolve) => {
      releaseScan = resolve
    })
    let firstReloadRequests = 0
    const scanRequests: string[] = []
    const baseFetch = view.fetchMock
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL, init?: RequestInit) => {
        const url = new URL(String(input), 'http://127.0.0.1')
        const method = init?.method ?? 'GET'
        if (method === 'GET' && pathOf(url) === 'reviews') {
          const cursor = queryOf(url, 'cursor')
          const limit = queryOf(url, 'limit')
          if (limit === '100') {
            scanRequests.push(cursor ?? '')
            await scanGate
          } else if (cursor === null) {
            firstReloadRequests += 1
            await firstGate
          }
        }
        return baseFetch(input, init)
      }),
    )
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(firstReloadRequests).toBe(1))
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-2/approve')).toBe(1)
    releaseFirst()
    await waitFor(() => expect(scanRequests).toEqual(['']))
    await waitFor(() => expect(findCardDraft(item2.draft.text)).toBeUndefined())
    expect(screen.queryByText(zh['reviews.notice.unconfirmedRemoved'])).toBeNull()
    expect(screen.getByText(zh['reviews.notice.unconfirmedPending'])).toBeTruthy()
    await user.click(screen.getByRole('button', { name: zh['reviews.loadMore'] }))
    await waitForCardDraft(item2.draft.text)
    expect((screen.getByRole('button', { name: approveName(item2) }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: rejectName(item2) }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getAllByText(zh['reviews.action.unconfirmed']).length).toBeGreaterThanOrEqual(1)
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-2/approve')).toBe(1)
    releaseScan()
    await waitFor(() => expect(screen.getByText(zh['reviews.notice.unconfirmedStillPresent'])).toBeTruthy())
    expect(scanRequests).toEqual(['', 'scan-cursor'])
    expect(screen.queryByText(zh['reviews.notice.unconfirmedRemoved'])).toBeNull()
    await waitFor(() =>
      expect((screen.getByRole('button', { name: approveName(item2) }) as HTMLButtonElement).disabled).toBe(false),
    )
    expect((screen.getByRole('button', { name: rejectName(item2) }) as HTMLButtonElement).disabled).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-2/approve')).toBe(1)
    await user.click(screen.getByRole('button', { name: approveName(item2) }))
    const retryDialog = await screen.findByRole('dialog')
    await user.click(within(retryDialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(screen.getByText(zh['reviews.success.approve'])).toBeTruthy())
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-2/approve')).toBe(2)
  })

  it('keeps the unconfirmed item disabled when the verification scan fails, then clears it after a successful rescan', async () => {
    const user = userEvent.setup()
    const item = reviewItemFixture()
    let scanCalls = 0
    let postCalls = 0
    const view = renderReviews(
      routeHandler(
        (request, _call) => {
          if (queryOf(request.url, 'limit') === '100') {
            scanCalls += 1
            if (scanCalls === 1) return failure(503, 'reviews_unavailable')
            return reply(200, reviewPage([item], null))
          }
          return reply(200, reviewPage([item], null))
        },
        () => {
          postCalls += 1
          throw new TypeError('network down')
        },
      ),
    )
    await waitForCardDraft(item.draft.text)
    await user.click(screen.getByRole('button', { name: approveName(item) }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: zh['reviews.confirm.approveButton'] }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(scanCalls).toBe(1))
    await waitFor(() => expect(screen.getByText(zh['reviews.notice.unconfirmedReloadFailed'])).toBeTruthy())
    expect(screen.getByText(zh['reviews.action.unconfirmed'])).toBeTruthy()
    expect((screen.getByRole('button', { name: approveName(item) }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: rejectName(item) }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.queryByText(zh['reviews.notice.unconfirmedRemoved'])).toBeNull()
    expect(screen.queryByText(zh['reviews.notice.unconfirmedStillPresent'])).toBeNull()
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
    expect(postCalls).toBe(1)
    await user.click(screen.getByRole('button', { name: zh['reviews.refreshAria'] }))
    await waitFor(() => expect(scanCalls).toBe(2))
    await waitFor(() => expect(screen.getByText(zh['reviews.notice.unconfirmedStillPresent'])).toBeTruthy())
    await waitFor(() =>
      expect((screen.getByRole('button', { name: approveName(item) }) as HTMLButtonElement).disabled).toBe(false),
    )
    expect((screen.getByRole('button', { name: rejectName(item) }) as HTMLButtonElement).disabled).toBe(false)
    expect(requestCount(view.fetchMock, 'POST', 'reviews/decision-1/approve')).toBe(1)
  })
})

describe('reviews styling and structure', () => {
  it('wraps long drafts and history, stacks on narrow screens and contains no edit controls', () => {
    const css = readFileSync('src/client/client.css', 'utf8')
    const draftRule = css.slice(
      css.indexOf('.wc-review-draft-text {'),
      css.indexOf('}', css.indexOf('.wc-review-draft-text {')) + 1,
    )
    expect(draftRule).toContain('white-space: pre-wrap')
    expect(draftRule).toContain('overflow-wrap: anywhere')
    const historyRule = css.slice(
      css.indexOf('.wc-review-history-text {'),
      css.indexOf('}', css.indexOf('.wc-review-history-text {')) + 1,
    )
    expect(historyRule).toContain('white-space: pre-wrap')
    expect(historyRule).toContain('overflow-wrap: anywhere')
    expect(css).toMatch(/@media \(max-width: 640px\) \{[\s\S]*\.wc-review-actions\s*\{[^}]*flex-direction:\s*column/)
    expect(css).toMatch(/@media \(max-width: 640px\) \{[\s\S]*\.wc-modal-foot\s*\{[^}]*flex-wrap:\s*wrap/)
    const source = readFileSync('src/client/pages/reviews.tsx', 'utf8')
    expect(source).not.toMatch(/<textarea/i)
    expect(source).not.toMatch(/contentEditable/i)
    expect(source).not.toMatch(/<input/i)
    expect(source).not.toMatch(/<select/i)
    expect(source).not.toContain('已发送')
    expect(source).not.toContain('已送达')
  })
})
