// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { zh } from '../src/client/locale.ts'
import {
  approvalFixture,
  failure,
  pathOf,
  reply,
  renderPanel,
  requestBodies,
  requestCount,
  resetPanelTest,
  settingsFixture,
  taskDetailFixture,
  taskFixture,
  tasksPage,
} from './client-harness.tsx'
import type { Reply } from './client-harness.tsx'
import type { TaskDeliveryView } from '../src/shared/models.ts'

afterEach(resetPanelTest)

function renderTasks(handler: Parameters<typeof renderPanel>[0], options: Parameters<typeof renderPanel>[1] = {}) {
  window.location.hash = '#tasks'
  return renderPanel(handler, options)
}

function baseHandler(detail: unknown, actions: Record<string, Reply> = {}) {
  return (request: { url: URL; method: string }) => {
    const path = pathOf(request.url)
    if (path === 'tasks') return reply(200, tasksPage([taskFixture()]))
    if (path === 'tasks/task-1' && request.method === 'GET') return reply(200, detail)
    if (path === 'settings') {
      return reply(
        200,
        settingsFixture({ tasks: { value: { ...settingsDefaults(), workspaceRoot: 'C:\\work' }, revision: 2 } }),
      )
    }
    if (path.startsWith('tasks/task-1/') && request.method === 'POST') {
      const action = path.split('/').pop() ?? ''
      const canned = actions[action]
      if (canned) return canned
      return reply(200, { task: taskFixture({ status: 'queued' }), approval: approvalFixture({ status: 'approved' }) })
    }
    return undefined
  }
}

function settingsDefaults() {
  const value = settingsFixture().blocks.tasks.value
  return { ...(value as Record<string, unknown>) }
}

async function openDetail(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: zh['tasks.open'] }))
  await screen.findByText(zh['tasks.approval.title'])
}

describe('tasks page', () => {
  it('filters with the wire status query', async () => {
    const user = userEvent.setup()
    const view = renderTasks((request) => {
      const path = pathOf(request.url)
      if (path === 'tasks') return reply(200, tasksPage([taskFixture({ status: 'failed' })]))
      return undefined
    })
    await screen.findByText('整理周报')
    await user.click(screen.getByRole('button', { name: zh['tasks.status.failed'] }))
    await waitFor(() => {
      const calls = view.fetchMock.mock.calls.filter(
        ([input]) => pathOf(new URL(String(input), 'http://127.0.0.1')) === 'tasks',
      )
      expect(
        calls.some(([input]) => new URL(String(input), 'http://127.0.0.1').searchParams.get('status') === 'failed'),
      ).toBe(true)
    })
  })

  it('opens a detail with brief, approval, source messages and execution limits', async () => {
    const user = userEvent.setup()
    renderTasks(baseHandler(taskDetailFixture()))
    await openDetail(user)
    expect(screen.getAllByText('整理周报').length).toBeGreaterThan(0)
    expect(screen.getByText(zh['tasks.detail.brief'])).toBeTruthy()
    expect(screen.getAllByText(zh['tasks.approval.pending']).length).toBeGreaterThan(0)
    expect(screen.getByText('帮我整理一下周报')).toBeTruthy()
    expect(screen.getByText(zh['tasks.detail.executionUnavailable'])).toBeTruthy()
  })

  it('validates the approve workspace before sending a request', async () => {
    const user = userEvent.setup()
    const view = renderTasks(baseHandler(taskDetailFixture()))
    await openDetail(user)
    await user.click(screen.getByRole('button', { name: zh['tasks.action.approve'] }))
    const input = await screen.findByLabelText(zh['tasks.approve.workspace'])
    await user.type(input, 'relative/path')
    await user.click(screen.getByRole('button', { name: zh['tasks.approve.confirm'] }))
    expect(await screen.findByText(zh['tasks.approve.workspaceInvalid'])).toBeTruthy()
    expect(requestBodies(view.fetchMock, 'POST', 'tasks/task-1/approve')).toHaveLength(0)
  })

  it('approves with workspace and note and refreshes the detail', async () => {
    const user = userEvent.setup()
    const view = renderTasks(baseHandler(taskDetailFixture()))
    await openDetail(user)
    await user.click(screen.getByRole('button', { name: zh['tasks.action.approve'] }))
    await user.type(await screen.findByLabelText(zh['tasks.approve.workspace']), 'C:\\work\\task')
    await user.type(screen.getByLabelText(zh['tasks.approve.note']), '可以')
    await user.click(screen.getByRole('button', { name: zh['tasks.approve.confirm'] }))
    await waitFor(() =>
      expect(requestBodies(view.fetchMock, 'POST', 'tasks/task-1/approve')).toEqual([
        { approvalId: 'approval-1', workspace: 'C:\\work\\task', note: '可以' },
      ]),
    )
    expect(await screen.findByText(zh['tasks.approve.success'])).toBeTruthy()
    await waitFor(() => expect(requestCount(view.fetchMock, 'GET', 'tasks/task-1')).toBeGreaterThanOrEqual(2))
  })

  it('reports a refused approval and reloads the detail', async () => {
    const user = userEvent.setup()
    const view = renderTasks(baseHandler(taskDetailFixture(), { approve: failure(409, 'alreadyDecided') }))
    await openDetail(user)
    await user.click(screen.getByRole('button', { name: zh['tasks.action.approve'] }))
    await user.click(screen.getByRole('button', { name: zh['tasks.approve.confirm'] }))
    const expected = zh['errors.refused'].replace('{code}', 'alreadyDecided')
    await waitFor(() =>
      expect(screen.getAllByRole('alert').some((node) => node.textContent?.includes(expected))).toBe(true),
    )
    await waitFor(() => expect(requestCount(view.fetchMock, 'GET', 'tasks/task-1')).toBeGreaterThanOrEqual(2))
  })

  it('disables approval but allows retry only for failed tasks', async () => {
    const user = userEvent.setup()
    const failed = taskDetailFixture({
      task: taskFixture({ status: 'failed' }),
      approval: approvalFixture({ status: 'approved' }),
    })
    renderTasks(baseHandler(failed))
    await openDetail(user)
    expect((screen.getByRole('button', { name: zh['tasks.action.approve'] }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: zh['tasks.action.reject'] }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: zh['tasks.action.retry'] }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('cancels a running task with an optional reason', async () => {
    const user = userEvent.setup()
    const running = taskDetailFixture({
      task: taskFixture({ status: 'running' }),
      approval: approvalFixture({ status: 'approved' }),
    })
    const view = renderTasks(baseHandler(running))
    await openDetail(user)
    expect((screen.getByRole('button', { name: zh['tasks.action.approve'] }) as HTMLButtonElement).disabled).toBe(true)
    const cancel = screen.getByRole('button', { name: zh['tasks.action.cancel'] }) as HTMLButtonElement
    expect(cancel.disabled).toBe(false)
    await user.click(cancel)
    await user.type(screen.getByLabelText(zh['tasks.cancel.reason']), '不需要了')
    await user.click(screen.getByRole('button', { name: zh['tasks.cancel.confirm'] }))
    await waitFor(() =>
      expect(requestBodies(view.fetchMock, 'POST', 'tasks/task-1/cancel')).toEqual([{ reason: '不需要了' }]),
    )
  })

  it('opens the execution session when the detail exposes one', async () => {
    const user = userEvent.setup()
    const openSession = vi.fn(async () => {})
    const detail = taskDetailFixture(
      {},
      { assignment: { sessionId: 'sess-1', workspace: 'C:\\work', state: 'running', outcome: null } },
    )
    renderTasks(baseHandler(detail), { openSession })
    await openDetail(user)
    await user.click(await screen.findByRole('button', { name: zh['tasks.detail.openSession'] }))
    await waitFor(() => expect(openSession).toHaveBeenCalledWith('sess-1'))
  })

  it('shows the unavailable session hint when the assignment has no session id', async () => {
    const user = userEvent.setup()
    const detail = taskDetailFixture({}, { assignment: { workspace: 'C:\\work', state: 'pending', outcome: null } })
    renderTasks(baseHandler(detail))
    await openDetail(user)
    expect(await screen.findByText(zh['tasks.sessionUnavailable'])).toBeTruthy()
  })

  it('closes the approval dialog with Escape', async () => {
    const user = userEvent.setup()
    renderTasks(baseHandler(taskDetailFixture()))
    await openDetail(user)
    await user.click(screen.getByRole('button', { name: zh['tasks.action.approve'] }))
    expect(await screen.findByRole('dialog')).toBeTruthy()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('completes the approval with the keyboard', async () => {
    const user = userEvent.setup()
    const view = renderTasks(baseHandler(taskDetailFixture()))
    await openDetail(user)
    await user.click(screen.getByRole('button', { name: zh['tasks.action.approve'] }))
    const input = await screen.findByLabelText(zh['tasks.approve.workspace'])
    await user.type(input, 'C:\\work\\task')
    await user.tab()
    await user.tab()
    await user.tab()
    expect(document.activeElement?.textContent).toBe(zh['tasks.approve.confirm'])
    await user.keyboard('{Enter}')
    await waitFor(() =>
      expect(requestBodies(view.fetchMock, 'POST', 'tasks/task-1/approve')).toEqual([
        { approvalId: 'approval-1', workspace: 'C:\\work\\task' },
      ]),
    )
  })

  it('renders an empty list when no task matches', async () => {
    renderTasks((request) => {
      if (pathOf(request.url) === 'tasks') return reply(200, tasksPage([], null))
      return undefined
    })
    expect(await screen.findByText(zh['tasks.empty'])).toBeTruthy()
  })
})

describe('task delivery', () => {
  function renderDetail(delivery: TaskDeliveryView | null) {
    return renderTasks(baseHandler(taskDetailFixture({ delivery })))
  }

  it('shows a finished delivery with counts, recipients, files and items', async () => {
    const user = userEvent.setup()
    const delivery: TaskDeliveryView = {
      state: 'done',
      counts: { sent: 1, unknown: 1, failed: 0, gone: 0, skipped: 0 },
      recipients: [
        { kind: 'user', label: '张三' },
        { kind: 'group', label: '项目大群' },
      ],
      files: ['reports/week.md', 'reports/summary.csv'],
      items: [
        { recipient: '张三', kind: 'user', file: 'reports/week.md', state: 'sent' },
        { recipient: '项目大群', kind: 'group', file: 'reports/summary.csv', state: 'unknown' },
      ],
    }
    renderDetail(delivery)
    await openDetail(user)

    expect(screen.getByText(zh['tasks.delivery.title'])).toBeTruthy()
    expect(screen.getByText(zh['tasks.delivery.state.done'])).toBeTruthy()
    expect(screen.getByText(`${zh['tasks.delivery.count.sent']} 1`)).toBeTruthy()
    expect(screen.getByText(`${zh['tasks.delivery.count.unknown']} 1`)).toBeTruthy()
    expect(screen.queryByText(`${zh['tasks.delivery.count.failed']} 0`)).toBeNull()
    expect(screen.queryByText(`${zh['tasks.delivery.count.skipped']} 0`)).toBeNull()
    expect(screen.getByText(zh['tasks.delivery.recipients'])).toBeTruthy()
    expect(screen.getByText(zh['tasks.delivery.files'], { selector: 'dt' })).toBeTruthy()
    expect(screen.getAllByText('张三').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('项目大群').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('reports/week.md').length).toBeGreaterThanOrEqual(1)
    expect(screen.getAllByText('reports/summary.csv').length).toBeGreaterThanOrEqual(1)

    const table = screen.getByRole('table', { name: zh['tasks.delivery.items'] })
    expect(within(table).getByText(zh['tasks.delivery.item.recipient'])).toBeTruthy()
    expect(within(table).getByText(zh['tasks.delivery.item.file'])).toBeTruthy()
    expect(within(table).getByText(zh['tasks.delivery.item.state'])).toBeTruthy()
    expect(within(table).getByText(zh['tasks.delivery.item.error'])).toBeTruthy()
    expect(within(table).getByText(zh['tasks.delivery.itemState.sent'])).toBeTruthy()
    expect(within(table).getByText(zh['tasks.delivery.itemState.unknown'])).toBeTruthy()
  })

  it('shows a failed delivery with gone items and stable error codes', async () => {
    const user = userEvent.setup()
    const delivery: TaskDeliveryView = {
      state: 'failed',
      counts: { sent: 0, unknown: 0, failed: 1, gone: 1, skipped: 0 },
      recipients: [{ kind: 'group', label: '项目大群' }],
      files: ['reports/week.md'],
      items: [
        {
          recipient: '项目大群',
          kind: 'group',
          file: 'reports/week.md',
          state: 'gone',
          error: 'recipient_not_found',
        },
        { recipient: '张三', kind: 'user', file: '*', state: 'failed', error: 'dws exited with code 2' },
      ],
    }
    renderDetail(delivery)
    await openDetail(user)

    expect(screen.getByText(zh['tasks.delivery.state.failed'])).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain(zh['tasks.delivery.note.failed'])
    expect(screen.getByText(`${zh['tasks.delivery.count.failed']} 1`)).toBeTruthy()
    expect(screen.getByText(`${zh['tasks.delivery.count.gone']} 1`)).toBeTruthy()
    expect(screen.queryByText(`${zh['tasks.delivery.count.sent']} 0`)).toBeNull()

    const table = screen.getByRole('table', { name: zh['tasks.delivery.items'] })
    expect(within(table).getByText(zh['tasks.delivery.itemState.gone'])).toBeTruthy()
    expect(within(table).getByText(zh['tasks.delivery.itemState.failed'])).toBeTruthy()
    expect(within(table).getByText(zh['tasks.delivery.reason.recipient_not_found'])).toBeTruthy()
    // Error text the dictionary does not know stays visible exactly as the host sent it.
    expect(within(table).getByText('dws exited with code 2')).toBeTruthy()
  })

  it('shows a skipped delivery with its reason', async () => {
    const user = userEvent.setup()
    const delivery: TaskDeliveryView = {
      state: 'skipped',
      reason: 'delivery_disabled',
      counts: { sent: 0, unknown: 0, failed: 0, gone: 0, skipped: 0 },
      recipients: [{ kind: 'user', label: '李四' }],
      files: ['reports/plan.md'],
      items: [],
    }
    renderDetail(delivery)
    await openDetail(user)

    expect(screen.getByText(zh['tasks.delivery.state.skipped'])).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain(zh['tasks.delivery.note.skipped'])
    expect(screen.getByText(zh['tasks.delivery.reason'])).toBeTruthy()
    expect(screen.getByText(zh['tasks.delivery.reason.delivery_disabled'])).toBeTruthy()
    expect(screen.getByText('李四')).toBeTruthy()
    expect(screen.getByText('reports/plan.md')).toBeTruthy()
    // A skipped run has no item results and no non-zero counts, so neither block appears.
    expect(screen.queryByRole('table', { name: zh['tasks.delivery.items'] })).toBeNull()
    expect(screen.queryByText(zh['tasks.delivery.counts'])).toBeNull()
  })

  it('shows an unknown skip reason exactly as the host sent it', async () => {
    const user = userEvent.setup()
    const delivery: TaskDeliveryView = {
      state: 'skipped',
      reason: 'delivery_from_the_future',
      counts: { sent: 0, unknown: 0, failed: 0, gone: 0, skipped: 0 },
      recipients: [],
      files: [],
      items: [],
    }
    renderDetail(delivery)
    await openDetail(user)

    expect(screen.getByText(zh['tasks.delivery.reason'])).toBeTruthy()
    expect(screen.getByText('delivery_from_the_future')).toBeTruthy()
  })

  it('shows a whole-run failure without counts or item results', async () => {
    const user = userEvent.setup()
    const delivery: TaskDeliveryView = {
      state: 'failed',
      reason: 'workspace_missing',
      counts: { sent: 0, unknown: 0, failed: 0, gone: 0, skipped: 0 },
      recipients: [],
      files: [],
      items: [],
    }
    renderDetail(delivery)
    await openDetail(user)

    const badge = screen.getByText(zh['tasks.delivery.state.failed']).closest('.wc-badge')
    expect(badge?.getAttribute('data-tone')).toBe('error')
    expect(screen.getByRole('alert').textContent).toContain(zh['tasks.delivery.note.failed'])
    expect(screen.getByText(zh['tasks.delivery.reason.workspace_missing'])).toBeTruthy()
    expect(screen.queryByText(zh['tasks.delivery.counts'])).toBeNull()
    expect(screen.queryByRole('table', { name: zh['tasks.delivery.items'] })).toBeNull()
    const card = screen.getByText(zh['tasks.delivery.title']).closest('section')
    expect(within(card as HTMLElement).getAllByText('—')).toHaveLength(2)
  })

  it('falls back to the raw state and item state when the host adds a new one', async () => {
    const user = userEvent.setup()
    const delivery = {
      state: 'retrying',
      counts: { sent: 0, unknown: 0, failed: 0, gone: 0, skipped: 0 },
      recipients: [{ kind: 'user', label: '张三' }],
      files: ['reports/week.md'],
      items: [{ recipient: '张三', kind: 'user', file: 'reports/week.md', state: 'retrying' }],
    } as unknown as TaskDeliveryView
    renderDetail(delivery)
    await openDetail(user)

    expect(screen.queryByText('tasks.delivery.state.retrying')).toBeNull()
    expect(screen.queryByText('tasks.delivery.itemState.retrying')).toBeNull()
    const badges = screen.getAllByText('retrying').map((node) => node.closest('.wc-badge'))
    expect(badges).toHaveLength(2)
    expect(badges.map((badge) => badge?.getAttribute('data-tone'))).toEqual(['neutral', 'neutral'])
  })

  it('hides the delivery card when the host omits the field', async () => {
    const user = userEvent.setup()
    const detail = taskDetailFixture()
    expect('delivery' in detail).toBe(false)
    renderTasks(baseHandler(detail))
    await openDetail(user)
    expect(screen.queryByText(zh['tasks.delivery.title'])).toBeNull()
  })

  it('hides the delivery card when the host has no record', async () => {
    const user = userEvent.setup()
    renderDetail(null)
    await openDetail(user)
    expect(screen.queryByText(zh['tasks.delivery.title'])).toBeNull()
  })
})
