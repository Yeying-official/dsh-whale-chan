// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'
import { zh } from '../src/client/locale.ts'
import {
  NOW,
  failure,
  pathOf,
  reply,
  renderPanel,
  requestBodies,
  requestCount,
  resetPanelTest,
  settingsFixture,
} from './client-harness.tsx'
import type { Handler, Reply } from './client-harness.tsx'
import type { KnowledgeSearchResult, KnowledgeServerTestView, KnowledgeView } from '../src/shared/models.ts'

afterEach(resetPanelTest)

type WireRow = Record<string, unknown>

interface PutBody {
  readonly value: { readonly enabled: boolean; readonly servers: readonly WireRow[] }
  readonly revision: number
}

interface KnowledgeHandlerOptions {
  readonly rows?: readonly WireRow[]
  readonly revision?: () => number
  readonly put?: (body: PutBody) => Reply
  readonly knowledge?: () => Reply
  readonly test?: (body: { readonly serverId?: string }) => Reply
  readonly search?: (body: { readonly query: string }) => Reply
}

/** One complete wire row; the page always sends every field explicitly. */
function serverRow(overrides: WireRow = {}): WireRow {
  return {
    id: 'mcp-1',
    name: 'Alpha',
    enabled: true,
    url: 'http://127.0.0.1:51154/mcp',
    auth: 'header',
    authHeader: 'X-API-Key',
    apiKey: 'secret-key',
    tool: 'query_knowledge',
    queryArgument: 'query',
    extraArguments: '{"mode":"mix"}',
    timeoutMs: 8000,
    maxFacts: 5,
    ...overrides,
  }
}

function knowledgeView(overrides: Partial<KnowledgeView> = {}): KnowledgeView {
  return {
    enabled: true,
    servers: [
      {
        id: 'mcp-1',
        name: 'Alpha',
        enabled: true,
        url: 'http://127.0.0.1:51154/mcp',
        auth: 'header',
        tool: 'query_knowledge',
        state: 'ready',
        tools: ['query_knowledge'],
        latencyMs: 12,
        checkedAt: NOW,
      },
    ],
    checkedAt: NOW,
    ...overrides,
  }
}

function testView(overrides: Partial<KnowledgeServerTestView> = {}): KnowledgeServerTestView {
  return {
    id: 'mcp-1',
    ok: true,
    latencyMs: 23,
    tools: ['query_knowledge'],
    toolFound: true,
    checkedAt: NOW,
    ...overrides,
  }
}

function searchView(overrides: Partial<KnowledgeSearchResult> = {}): KnowledgeSearchResult {
  return { query: '进度', degraded: false, facts: [], documents: [], servers: [], ...overrides }
}

function knowledgeHandler(options: KnowledgeHandlerOptions = {}): Handler {
  const rows = options.rows ?? [serverRow()]
  return (request) => {
    const path = pathOf(request.url)
    if (path === 'settings' && request.method === 'GET') {
      return reply(
        200,
        settingsFixture({
          knowledge: { value: { enabled: true, servers: rows }, revision: options.revision?.() ?? 1 },
        }),
      )
    }
    if (path === 'settings/knowledge' && request.method === 'PUT') {
      const body = request.body as PutBody
      if (options.put) return options.put(body)
      return reply(200, { block: 'knowledge', value: body.value, revision: body.revision + 1 })
    }
    if (path === 'knowledge' && request.method === 'GET') return options.knowledge?.() ?? reply(200, knowledgeView())
    if (path === 'knowledge/test' && request.method === 'POST') {
      return options.test?.(request.body as { serverId?: string }) ?? reply(200, { results: [testView()] })
    }
    if (path === 'knowledge/search' && request.method === 'POST') {
      return options.search?.(request.body as { query: string }) ?? reply(200, searchView())
    }
    return undefined
  }
}

function renderKnowledge(options: KnowledgeHandlerOptions = {}) {
  window.location.hash = '#knowledge'
  return renderPanel(knowledgeHandler(options))
}

function region(index: number): HTMLElement {
  return screen.getByRole('region', { name: zh['knowledge.server.label'].replace('{index}', String(index)) })
}

const saveName = (): string => zh['knowledge.save']
const masterSwitch = (): HTMLElement => screen.getByRole('switch', { name: zh['settings.knowledge.enabled.label'] })

describe('knowledge page', () => {
  it('renders the master switch, a server card and its cached state', async () => {
    renderKnowledge()
    expect(await screen.findByDisplayValue('Alpha')).toBeTruthy()
    expect(masterSwitch().getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText(zh['knowledge.status.checkedAt'].replace('{time}', NOW))).toBeTruthy()
    const card = region(1)
    expect(within(card).getByText(zh['knowledge.status.state.ready'])).toBeTruthy()
    expect(within(card).getByText(zh['knowledge.server.tools'].replace('{tools}', 'query_knowledge'))).toBeTruthy()
    expect(within(card).getByLabelText(zh['knowledge.server.url'])).toBeTruthy()
  })

  it('saves the knowledge block with its revision and every row field', async () => {
    const user = userEvent.setup()
    const view = renderKnowledge()
    await screen.findByDisplayValue('Alpha')
    await user.click(masterSwitch())
    const name = within(region(1)).getByLabelText(zh['knowledge.server.name'])
    await user.clear(name)
    await user.type(name, '项目知识库')
    await user.click(screen.getByRole('button', { name: saveName() }))
    await waitFor(() => expect(requestBodies(view.fetchMock, 'PUT', 'settings/knowledge')).toHaveLength(1))
    const body = requestBodies(view.fetchMock, 'PUT', 'settings/knowledge')[0] as PutBody
    expect(body.revision).toBe(1)
    expect(body.value.enabled).toBe(false)
    expect(body.value.servers).toHaveLength(1)
    expect(body.value.servers[0]).toEqual({
      id: 'mcp-1',
      name: '项目知识库',
      enabled: true,
      url: 'http://127.0.0.1:51154/mcp',
      auth: 'header',
      authHeader: 'X-API-Key',
      apiKey: 'secret-key',
      tool: 'query_knowledge',
      queryArgument: 'query',
      extraArguments: '{"mode":"mix"}',
      timeoutMs: 8000,
      maxFacts: 5,
    })
    expect(await screen.findByText(zh['knowledge.saved'])).toBeTruthy()
  })

  it('keeps the draft and retries with the actual revision after a 409', async () => {
    const user = userEvent.setup()
    let revision = 1
    let writes = 0
    const view = renderKnowledge({
      revision: () => revision,
      put: (body) => {
        writes += 1
        if (writes === 1) {
          revision = 5
          return failure(409, 'settings_conflict', { actualRevision: 5 })
        }
        return reply(200, { block: 'knowledge', value: body.value, revision: body.revision + 1 })
      },
    })
    await screen.findByDisplayValue('Alpha')
    const name = within(region(1)).getByLabelText(zh['knowledge.server.name'])
    await user.clear(name)
    await user.type(name, '保留的草稿')
    await user.click(screen.getByRole('button', { name: saveName() }))
    expect(await screen.findByText(zh['knowledge.conflict'])).toBeTruthy()
    await waitFor(() => expect(requestBodies(view.fetchMock, 'PUT', 'settings/knowledge')).toHaveLength(1))
    expect((within(region(1)).getByLabelText(zh['knowledge.server.name']) as HTMLInputElement).value).toBe('保留的草稿')
    await user.click(screen.getByRole('button', { name: saveName() }))
    await waitFor(() => expect(requestBodies(view.fetchMock, 'PUT', 'settings/knowledge')).toHaveLength(2))
    expect((requestBodies(view.fetchMock, 'PUT', 'settings/knowledge')[1] as PutBody).revision).toBe(5)
  })

  it('maps 400 issues onto the matching row field and a general alert', async () => {
    const user = userEvent.setup()
    renderKnowledge({
      put: () =>
        failure(400, 'invalid_settings', {
          issues: [
            { path: 'servers.0.tool', message: 'tool must be read-only' },
            { path: 'enabled', message: 'enabled is invalid' },
          ],
        }),
    })
    await screen.findByDisplayValue('Alpha')
    await user.click(masterSwitch())
    await user.click(screen.getByRole('button', { name: saveName() }))
    expect(await screen.findByText('tool must be read-only')).toBeTruthy()
    expect(screen.getByText('enabled is invalid')).toBeTruthy()
    const tool = within(region(1)).getByLabelText(zh['knowledge.server.tool'])
    expect(tool.getAttribute('aria-invalid')).toBe('true')
  })

  it('adds and removes servers and stops at the three-server cap', async () => {
    const user = userEvent.setup()
    renderKnowledge()
    await screen.findByDisplayValue('Alpha')
    await user.click(screen.getByRole('button', { name: zh['knowledge.servers.add'] }))
    expect(screen.getAllByRole('region', { name: /^服务器/ })).toHaveLength(2)
    const added = region(2)
    expect((within(added).getByLabelText(zh['knowledge.server.name']) as HTMLInputElement).value).toBe(
      zh['knowledge.server.defaultName'],
    )
    expect(within(added).getByText('mcp-2')).toBeTruthy()
    await user.click(
      within(added).getByRole('button', {
        name: zh['knowledge.server.removeAria'].replace('{name}', zh['knowledge.server.defaultName']),
      }),
    )
    expect(screen.getAllByRole('region', { name: /^服务器/ })).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: zh['knowledge.servers.add'] }))
    await user.click(screen.getByRole('button', { name: zh['knowledge.servers.add'] }))
    expect(screen.getAllByRole('region', { name: /^服务器/ })).toHaveLength(3)
    expect((screen.getByRole('button', { name: zh['knowledge.servers.add'] }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(zh['knowledge.servers.max'].replace('{count}', '3'))).toBeTruthy()
  })

  it('blocks an invalid URL and invalid extra arguments locally', async () => {
    const user = userEvent.setup()
    const view = renderKnowledge()
    await screen.findByDisplayValue('Alpha')
    const url = within(region(1)).getByLabelText(zh['knowledge.server.url'])
    await user.clear(url)
    await user.type(url, 'ftp://127.0.0.1/mcp')
    const extra = within(region(1)).getByLabelText(zh['knowledge.server.extraArguments'])
    await user.clear(extra)
    await user.type(extra, 'not-json')
    await user.click(screen.getByRole('button', { name: saveName() }))
    expect(await screen.findByText(zh['knowledge.error.url'])).toBeTruthy()
    expect(screen.getByText(zh['knowledge.error.extraArguments'])).toBeTruthy()
    expect(url.getAttribute('aria-invalid')).toBe('true')
    expect(requestCount(view.fetchMock, 'PUT', 'settings/knowledge')).toBe(0)
  })

  it('blocks a duplicate server id loaded from the saved value', async () => {
    const user = userEvent.setup()
    const view = renderKnowledge({
      rows: [serverRow({ name: 'First' }), serverRow({ name: 'Second' })],
    })
    await screen.findByDisplayValue('First')
    await user.click(masterSwitch())
    await user.click(screen.getByRole('button', { name: saveName() }))
    expect(await screen.findByText(zh['knowledge.error.idDuplicate'])).toBeTruthy()
    expect(requestCount(view.fetchMock, 'PUT', 'settings/knowledge')).toBe(0)
  })

  it('posts {serverId} and renders the probe tools, latency and outcome', async () => {
    const user = userEvent.setup()
    const view = renderKnowledge({
      test: () =>
        reply(200, {
          results: [testView({ latencyMs: 23, tools: ['query_knowledge', 'read_doc'], toolFound: true })],
        }),
    })
    await screen.findByDisplayValue('Alpha')
    await user.click(
      within(region(1)).getByRole('button', {
        name: zh['knowledge.server.testAria'].replace('{name}', 'Alpha'),
      }),
    )
    await waitFor(() => expect(requestBodies(view.fetchMock, 'POST', 'knowledge/test')).toHaveLength(1))
    expect(requestBodies(view.fetchMock, 'POST', 'knowledge/test')[0]).toEqual({ serverId: 'mcp-1' })
    expect(await within(region(1)).findByText(zh['knowledge.server.testOk'].replace('{latency}', '23'))).toBeTruthy()
    expect(within(region(1)).getByText(zh['knowledge.server.toolFound'])).toBeTruthy()
    expect(
      within(region(1)).getByText(zh['knowledge.server.testTools'].replace('{tools}', 'query_knowledge, read_doc')),
    ).toBeTruthy()
  })

  it('renders a failed probe and a 404 unknown-server error', async () => {
    const user = userEvent.setup()
    renderKnowledge({
      test: () =>
        reply(200, {
          results: [testView({ ok: false, tools: [], toolFound: false, error: 'ECONNREFUSED' })],
        }),
    })
    await screen.findByDisplayValue('Alpha')
    await user.click(
      within(region(1)).getByRole('button', { name: zh['knowledge.server.testAria'].replace('{name}', 'Alpha') }),
    )
    expect(await within(region(1)).findByText(zh['knowledge.server.testFailed'])).toBeTruthy()
    expect(within(region(1)).getByText(zh['knowledge.server.toolMissing'])).toBeTruthy()
    expect(
      within(region(1)).getByText(zh['knowledge.server.testError'].replace('{message}', 'ECONNREFUSED')),
    ).toBeTruthy()
  })

  it('reports a 404 unknown server on the failing card', async () => {
    const user = userEvent.setup()
    renderKnowledge({ test: () => failure(404, 'unknown_server') })
    await screen.findByDisplayValue('Alpha')
    await user.click(
      within(region(1)).getByRole('button', { name: zh['knowledge.server.testAria'].replace('{name}', 'Alpha') }),
    )
    expect(
      await within(region(1)).findByText(zh['knowledge.server.testError'].replace('{message}', zh['errors.missing'])),
    ).toBeTruthy()
  })

  it('disables both probes while the draft is dirty', async () => {
    const user = userEvent.setup()
    const view = renderKnowledge()
    await screen.findByDisplayValue('Alpha')
    await user.click(masterSwitch())
    expect(
      (
        within(region(1)).getByRole('button', {
          name: zh['knowledge.server.testAria'].replace('{name}', 'Alpha'),
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true)
    expect((screen.getByRole('button', { name: zh['knowledge.search.run'] }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(zh['knowledge.search.blockedDirty'])).toBeTruthy()
    expect(requestCount(view.fetchMock, 'POST', 'knowledge/test')).toBe(0)
    expect(requestCount(view.fetchMock, 'POST', 'knowledge/search')).toBe(0)
  })

  it('posts {query} and renders facts, documents, degradation and per-server outcomes', async () => {
    const user = userEvent.setup()
    const result = searchView({
      query: '进度',
      degraded: true,
      reason: 'partial',
      facts: ['第一个事实', '第二个事实'],
      documents: ['doc-a'],
      servers: [
        { id: 'mcp-1', ok: true, latencyMs: 11 },
        { id: 'mcp-2', ok: false, latencyMs: 40, error: 'server exploded' },
      ],
    })
    const view = renderKnowledge({ search: () => reply(200, result) })
    await screen.findByDisplayValue('Alpha')
    await user.type(screen.getByLabelText(zh['knowledge.search.query']), '进度')
    await user.click(screen.getByRole('button', { name: zh['knowledge.search.run'] }))
    await waitFor(() => expect(requestBodies(view.fetchMock, 'POST', 'knowledge/search')).toHaveLength(1))
    expect(requestBodies(view.fetchMock, 'POST', 'knowledge/search')[0]).toEqual({ query: '进度' })
    expect(
      await screen.findByText(
        zh['knowledge.search.degraded'].replace('{reason}', zh['knowledge.search.reason.partial']),
      ),
    ).toBeTruthy()
    expect(screen.getByText('第一个事实')).toBeTruthy()
    expect(screen.getByText('doc-a')).toBeTruthy()
    expect(screen.getByText(zh['knowledge.search.factsCount'].replace('{count}', '2'))).toBeTruthy()
    expect(screen.getByText(zh['knowledge.search.documentsCount'].replace('{count}', '1'))).toBeTruthy()
    expect(screen.getByText(zh['knowledge.search.serverOk'].replace('{latency}', '11'))).toBeTruthy()
    expect(screen.getByText(zh['knowledge.search.serverFailed'])).toBeTruthy()
    expect(screen.getByText('server exploded')).toBeTruthy()
    expect(screen.getByText(zh['knowledge.search.servers'])).toBeTruthy()
  })

  it('shows the empty retrieval state', async () => {
    const user = userEvent.setup()
    renderKnowledge({ search: () => reply(200, searchView()) })
    await screen.findByDisplayValue('Alpha')
    await user.type(screen.getByLabelText(zh['knowledge.search.query']), '进度')
    await user.click(screen.getByRole('button', { name: zh['knowledge.search.run'] }))
    expect(await screen.findByText(zh['knowledge.search.empty'])).toBeTruthy()
  })

  it('reports an offline retrieval failure', async () => {
    const user = userEvent.setup()
    renderKnowledge({ search: () => failure(0, 'offline') })
    await screen.findByDisplayValue('Alpha')
    await user.type(screen.getByLabelText(zh['knowledge.search.query']), '进度')
    await user.click(screen.getByRole('button', { name: zh['knowledge.search.run'] }))
    expect(await screen.findByText(zh['overview.errorOffline'])).toBeTruthy()
  })

  it('keeps the form usable when GET knowledge fails', async () => {
    const user = userEvent.setup()
    const view = renderKnowledge({ knowledge: () => failure(503, 'state_unavailable') })
    await screen.findByDisplayValue('Alpha')
    expect(await screen.findByText(zh['knowledge.status.unavailable'])).toBeTruthy()
    const name = within(region(1)).getByLabelText(zh['knowledge.server.name'])
    expect((name as HTMLInputElement).disabled).toBe(false)
    await user.clear(name)
    await user.type(name, '离线仍可编辑')
    await user.click(screen.getByRole('button', { name: saveName() }))
    await waitFor(() => expect(requestBodies(view.fetchMock, 'PUT', 'settings/knowledge')).toHaveLength(1))
  })

  it('shows the unknown-state hint after a save the host has not refreshed', async () => {
    renderKnowledge({
      knowledge: () =>
        reply(
          200,
          knowledgeView({
            checkedAt: null,
            servers: [{ ...knowledgeView().servers[0]!, state: 'unknown', lastError: 'not probed yet' }],
          }),
        ),
    })
    expect(await screen.findByText(zh['knowledge.status.unknownHint'])).toBeTruthy()
    expect(screen.getByText(zh['knowledge.status.never'])).toBeTruthy()
    expect(screen.getAllByText(/not probed yet/).length).toBeGreaterThan(0)
  })

  it('shows auth fields conditionally and masks the API key', async () => {
    const user = userEvent.setup()
    renderKnowledge()
    await screen.findByDisplayValue('Alpha')
    const card = region(1)
    const auth = within(card).getByLabelText(zh['knowledge.server.auth'])
    const apiKey = within(card).getByLabelText(zh['knowledge.server.apiKey']) as HTMLInputElement
    expect(apiKey.type).toBe('password')
    expect(within(card).getByLabelText(zh['knowledge.server.authHeader'])).toBeTruthy()

    await user.selectOptions(auth, 'bearer')
    expect(within(card).queryByLabelText(zh['knowledge.server.authHeader'])).toBeNull()
    expect(within(card).getByLabelText(zh['knowledge.server.apiKey'])).toBeTruthy()

    await user.selectOptions(auth, 'none')
    expect(within(card).queryByLabelText(zh['knowledge.server.apiKey'])).toBeNull()
    expect(within(card).queryByLabelText(zh['knowledge.server.authHeader'])).toBeNull()

    await user.selectOptions(auth, 'header')
    expect(within(card).getByLabelText(zh['knowledge.server.authHeader'])).toBeTruthy()
  })
})
