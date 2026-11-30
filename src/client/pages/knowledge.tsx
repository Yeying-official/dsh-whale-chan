/**
 * Knowledge tab: configure local knowledge-base MCP servers, save the
 * `knowledge` settings block, probe connectivity and run a retrieval test.
 *
 * The wire contract is frozen in `src/shared/models.ts`. `GET knowledge` only
 * reports server state (never the API key), `POST knowledge/test` probes one
 * saved server and `POST knowledge/search` answers one query. Both probes read
 * the saved block on the host, so this page disables them while the draft is
 * dirty and says why.
 */
import { useEffect, useState } from 'react'
import { ApiError, call, isRecord, useApi, useMutation } from '../api.ts'
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Skeleton } from '../controls.tsx'
import { asError, errorText } from '../errors.ts'
import {
  EnumField,
  FieldRow,
  FormActions,
  NumberField,
  SwitchField,
  TextField,
  blockValue,
  issueFieldMap,
} from '../fields.tsx'
import { usePanel } from '../provider.tsx'
import { KNOWLEDGE_AUTH_MODES, LIMITS } from '../../shared/limits.ts'
import type { ApiIssue } from '../api.ts'
import type { BadgeTone } from '../controls.tsx'
import type { T } from '../locale.ts'
import type { KnowledgeAuthMode } from '../../shared/limits.ts'
import type {
  KnowledgeSearchResult,
  KnowledgeServerState,
  KnowledgeServerStatusView,
  KnowledgeServerTestView,
} from '../../shared/models.ts'

const BLOCK = 'knowledge' as const

const MAX_SERVERS = LIMITS.knowledge.maxServers
const MIN_TIMEOUT_MS = LIMITS.knowledge.timeoutMs.min
const MAX_TIMEOUT_MS = LIMITS.knowledge.timeoutMs.max
const MIN_FACTS = LIMITS.knowledge.maxFacts.min
const MAX_FACTS = LIMITS.knowledge.maxFacts.max

/** Bounded rendering of one answer; the host already caps what it merges. */
const MAX_FACTS_SHOWN = 20
const MAX_FACT_CHARS = 400

const DEFAULT_AUTH_HEADER = 'X-API-Key'
const DEFAULT_TOOL = 'query_knowledge'
const DEFAULT_QUERY_ARGUMENT = 'query'
const DEFAULT_EXTRA_ARGUMENTS = '{}'
const DEFAULT_TIMEOUT_MS = 8000
const DEFAULT_MAX_FACTS = 5

const ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/
const HTTP_URL = /^https?:\/\//

/** One editable server row; `number | ''` keeps a cleared number field empty. */
interface KnowledgeServerDraft {
  readonly id: string
  readonly name: string
  readonly enabled: boolean
  readonly url: string
  readonly auth: KnowledgeAuthMode
  readonly authHeader: string
  readonly apiKey: string
  readonly tool: string
  readonly queryArgument: string
  readonly extraArguments: string
  readonly timeoutMs: number | ''
  readonly maxFacts: number | ''
}

interface DraftErrors {
  readonly rows: Readonly<Record<number, Readonly<Record<string, string>>>>
  readonly block: Readonly<Record<string, string>>
}

const NO_ERRORS: DraftErrors = { rows: {}, block: {} }

const STATE_TONES: Record<KnowledgeServerState, BadgeTone> = {
  unknown: 'neutral',
  ready: 'success',
  error: 'error',
  unconfigured: 'warning',
  disabled: 'neutral',
}

/**
 * Contract defaults of one `KnowledgeServerSchema` row.
 *
 * The schema's default name is a Chinese literal, so the panel fills the
 * localized default name instead: client sources must not carry copy outside
 * the dictionaries. Every other value mirrors the frozen defaults, and `id` is
 * generated per draft because the id is user-chosen.
 */
function newServer(id: string, name: string): KnowledgeServerDraft {
  return {
    id,
    name,
    enabled: true,
    url: '',
    auth: 'header',
    authHeader: DEFAULT_AUTH_HEADER,
    apiKey: '',
    tool: DEFAULT_TOOL,
    queryArgument: DEFAULT_QUERY_ARGUMENT,
    extraArguments: DEFAULT_EXTRA_ARGUMENTS,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    maxFacts: DEFAULT_MAX_FACTS,
  }
}

/** Pick the first free `mcp-N` id; the row cap keeps this loop tiny. */
function nextServerId(rows: readonly KnowledgeServerDraft[]): string {
  const used = new Set(rows.map((row) => row.id))
  for (let index = 1; index <= MAX_SERVERS + 1; index += 1) {
    const id = `mcp-${index}`
    if (!used.has(id)) return id
  }
  return `mcp-${rows.length + 1}`
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function isAuthMode(value: unknown): value is KnowledgeAuthMode {
  return value === 'none' || value === 'header' || value === 'bearer'
}

/** Read the draft rows out of the saved `knowledge` block. */
function rowsFromValue(value: unknown): KnowledgeServerDraft[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item): KnowledgeServerDraft[] => {
    if (!isRecord(item)) return []
    return [
      {
        id: asString(item['id'], ''),
        name: asString(item['name'], ''),
        enabled: item['enabled'] !== false,
        url: asString(item['url'], ''),
        auth: isAuthMode(item['auth']) ? item['auth'] : 'header',
        authHeader: asString(item['authHeader'], DEFAULT_AUTH_HEADER),
        // The API key is a secret and is never rewritten by the panel.
        apiKey: asString(item['apiKey'], ''),
        tool: asString(item['tool'], DEFAULT_TOOL),
        queryArgument: asString(item['queryArgument'], DEFAULT_QUERY_ARGUMENT),
        extraArguments: asString(item['extraArguments'], DEFAULT_EXTRA_ARGUMENTS),
        timeoutMs: asNumber(item['timeoutMs'], DEFAULT_TIMEOUT_MS),
        maxFacts: asNumber(item['maxFacts'], DEFAULT_MAX_FACTS),
      },
    ]
  })
}

/** The complete wire row; every field is sent so the host never fills a default. */
function toWire(rows: readonly KnowledgeServerDraft[]): readonly Record<string, unknown>[] {
  return rows.map((row) => ({
    id: row.id.trim(),
    name: row.name.trim(),
    enabled: row.enabled,
    url: row.url.trim(),
    auth: row.auth,
    // The schema requires a non-empty header name even for the other modes, so
    // a hidden, empty field falls back to the contract default instead of a 400.
    authHeader: row.authHeader.trim() || DEFAULT_AUTH_HEADER,
    apiKey: row.apiKey,
    tool: row.tool.trim(),
    queryArgument: row.queryArgument.trim(),
    extraArguments: row.extraArguments.trim() === '' ? DEFAULT_EXTRA_ARGUMENTS : row.extraArguments.trim(),
    timeoutMs: typeof row.timeoutMs === 'number' ? row.timeoutMs : DEFAULT_TIMEOUT_MS,
    maxFacts: typeof row.maxFacts === 'number' ? row.maxFacts : DEFAULT_MAX_FACTS,
  }))
}

/** Extra MCP arguments are a JSON object literal or blank. */
function isJsonObject(text: string): boolean {
  if (text.trim() === '') return true
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
  } catch {
    return false
  }
}

/** Stable DOM id of one row field, used for focus after a validation failure. */
function rowFieldId(index: number, field: string): string {
  return `wc-knowledge-${index}-${field}`
}

/** Validate the whole draft locally; the host stays authoritative. */
function validateRows(rows: readonly KnowledgeServerDraft[], t: T): DraftErrors {
  const errors: Record<number, Record<string, string>> = {}
  const ids = new Map<string, number>()
  rows.forEach((row, index) => {
    const current: Record<string, string> = {}
    const id = row.id.trim()
    if (!ID_PATTERN.test(id)) current['id'] = t('knowledge.error.id')
    else if (ids.has(id)) current['id'] = t('knowledge.error.idDuplicate')
    else ids.set(id, index)
    if (row.name.trim() === '') current['name'] = t('knowledge.error.name')
    const url = row.url.trim()
    if (url !== '' && !HTTP_URL.test(url)) current['url'] = t('knowledge.error.url')
    if (row.auth === 'header' && row.authHeader.trim() === '') {
      current['authHeader'] = t('knowledge.error.authHeader')
    }
    if (row.tool.trim() === '') current['tool'] = t('knowledge.error.tool')
    if (row.queryArgument.trim() === '') current['queryArgument'] = t('knowledge.error.queryArgument')
    if (!isJsonObject(row.extraArguments)) current['extraArguments'] = t('knowledge.error.extraArguments')
    if (
      typeof row.timeoutMs !== 'number' ||
      !Number.isInteger(row.timeoutMs) ||
      row.timeoutMs < MIN_TIMEOUT_MS ||
      row.timeoutMs > MAX_TIMEOUT_MS
    ) {
      current['timeoutMs'] = t('knowledge.error.timeout', { min: MIN_TIMEOUT_MS, max: MAX_TIMEOUT_MS })
    }
    if (
      typeof row.maxFacts !== 'number' ||
      !Number.isInteger(row.maxFacts) ||
      row.maxFacts < MIN_FACTS ||
      row.maxFacts > MAX_FACTS
    ) {
      current['maxFacts'] = t('knowledge.error.maxFacts', { min: MIN_FACTS, max: MAX_FACTS })
    }
    if (Object.keys(current).length > 0) errors[index] = current
  })
  return { rows: errors, block: {} }
}

/** Map `400 invalid_settings` issues onto the matching row field or a general line. */
function issuesToErrors(issues: readonly ApiIssue[]): DraftErrors {
  const rows: Record<number, Record<string, string>> = {}
  const block: Record<string, string> = {}
  for (const [path, message] of Object.entries(issueFieldMap(BLOCK, issues))) {
    const match = /^servers\.(\d+)(?:\.(.+))?$/.exec(path)
    if (match?.[1] !== undefined) {
      const index = Number(match[1])
      rows[index] = { ...(rows[index] ?? {}), [match[2] ?? '']: message }
    } else {
      block[path] = message
    }
  }
  return { rows, block }
}

function focusFirstError(errors: DraftErrors): void {
  for (const key of Object.keys(errors.rows)) {
    const index = Number(key)
    for (const field of Object.keys(errors.rows[index] ?? {})) {
      if (field === '') continue
      const element = document.getElementById(rowFieldId(index, field))
      if (!element) continue
      element.focus()
      return
    }
  }
}

/** Clip one host-provided fact for display; the list stays bounded. */
function clip(text: string): string {
  return text.length > MAX_FACT_CHARS ? `${text.slice(0, MAX_FACT_CHARS)}…` : text
}

function reasonLabel(result: KnowledgeSearchResult, t: T): string {
  const reason = result.reason ?? 'error'
  return t(`knowledge.search.reason.${reason}` as 'knowledge.search.reason.error')
}

interface ServerCardProps {
  readonly index: number
  readonly row: KnowledgeServerDraft
  readonly status: KnowledgeServerStatusView | undefined
  readonly errors: Readonly<Record<string, string>> | undefined
  readonly testResult: KnowledgeServerTestView | undefined
  readonly testError: string | undefined
  readonly testing: boolean
  readonly disabled: boolean
  readonly canTest: boolean
  readonly canRemove: boolean
  readonly onChange: (patch: Partial<KnowledgeServerDraft>) => void
  readonly onRemove: () => void
  readonly onTest: () => void
}

/** One server card: identity, connection, tool and bound fields plus its state. */
function ServerCard({
  index,
  row,
  status,
  errors,
  testResult,
  testError,
  testing,
  disabled,
  canTest,
  canRemove,
  onChange,
  onRemove,
  onTest,
}: ServerCardProps) {
  const { t } = usePanel()
  const field = (name: string) => rowFieldId(index, name)
  const state: KnowledgeServerState = status?.state ?? 'unknown'
  const label = row.name.trim() || t('knowledge.server.untitled')
  const rowError = errors?.['']

  return (
    <section className="wc-knowledge-server" aria-label={t('knowledge.server.label', { index: index + 1 })}>
      <header className="wc-knowledge-server-head">
        <div className="wc-knowledge-server-title">
          <span className="wc-cell-title">{label}</span>
          {/* The id is generated, so a row error about it has no input to focus. */}
          <span className="wc-cell-meta" id={field('id')} tabIndex={-1}>
            {row.id.trim() || t('knowledge.server.noId')}
          </span>
        </div>
        <div className="wc-knowledge-server-actions">
          <Badge tone={STATE_TONES[state]}>
            {t(`knowledge.status.state.${state}` as 'knowledge.status.state.ready')}
          </Badge>
          <Button
            size="sm"
            onClick={onTest}
            disabled={!canTest || testing}
            aria-label={t('knowledge.server.testAria', { name: label })}
          >
            {testing ? t('knowledge.server.testing') : t('knowledge.server.test')}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={onRemove}
            disabled={!canRemove}
            aria-label={t('knowledge.server.removeAria', { name: label })}
          >
            {t('common.delete')}
          </Button>
        </div>
      </header>
      {errors?.['id'] ? (
        <p className="wc-field-error" role="alert">
          {errors['id']}
        </p>
      ) : null}
      {rowError ? (
        <p className="wc-field-error" role="alert">
          {rowError}
        </p>
      ) : null}
      <div className="wc-form-grid">
        <FieldRow label={t('knowledge.server.name')} labelFor={field('name')} error={errors?.['name']}>
          <TextField
            id={field('name')}
            value={row.name}
            placeholder={t('knowledge.server.namePlaceholder')}
            disabled={disabled}
            onChange={(next) => onChange({ name: next })}
          />
        </FieldRow>
        <FieldRow
          label={t('knowledge.server.url')}
          labelFor={field('url')}
          hint={t('knowledge.server.urlHint')}
          error={errors?.['url']}
        >
          <TextField
            id={field('url')}
            value={row.url}
            placeholder={t('knowledge.server.urlPlaceholder')}
            disabled={disabled}
            onChange={(next) => onChange({ url: next })}
          />
        </FieldRow>
        <FieldRow
          label={t('knowledge.server.tool')}
          labelFor={field('tool')}
          hint={t('knowledge.server.toolHint')}
          error={errors?.['tool']}
        >
          <TextField
            id={field('tool')}
            value={row.tool}
            placeholder={t('knowledge.server.toolPlaceholder')}
            disabled={disabled}
            onChange={(next) => onChange({ tool: next })}
          />
        </FieldRow>
        <FieldRow
          label={t('knowledge.server.queryArgument')}
          labelFor={field('queryArgument')}
          hint={t('knowledge.server.queryArgumentHint')}
          error={errors?.['queryArgument']}
        >
          <TextField
            id={field('queryArgument')}
            value={row.queryArgument}
            disabled={disabled}
            onChange={(next) => onChange({ queryArgument: next })}
          />
        </FieldRow>
        <FieldRow
          label={t('knowledge.server.auth')}
          labelFor={field('auth')}
          hint={t('knowledge.server.authHint')}
          error={errors?.['auth']}
        >
          <EnumField
            id={field('auth')}
            value={row.auth}
            options={KNOWLEDGE_AUTH_MODES}
            optionLabel={(option) => t(`knowledge.server.auth.${option}` as 'knowledge.server.auth.header')}
            disabled={disabled}
            onChange={(next) => onChange({ auth: next as KnowledgeAuthMode })}
          />
        </FieldRow>
        {row.auth === 'header' ? (
          <FieldRow
            label={t('knowledge.server.authHeader')}
            labelFor={field('authHeader')}
            hint={t('knowledge.server.authHeaderHint')}
            error={errors?.['authHeader']}
          >
            <TextField
              id={field('authHeader')}
              value={row.authHeader}
              disabled={disabled}
              onChange={(next) => onChange({ authHeader: next })}
            />
          </FieldRow>
        ) : null}
        {row.auth !== 'none' ? (
          <FieldRow
            label={t('knowledge.server.apiKey')}
            labelFor={field('apiKey')}
            hint={t('knowledge.server.apiKeyHint')}
            error={errors?.['apiKey']}
          >
            <TextField
              id={field('apiKey')}
              type="password"
              value={row.apiKey}
              disabled={disabled}
              onChange={(next) => onChange({ apiKey: next })}
            />
          </FieldRow>
        ) : null}
        <FieldRow
          label={t('knowledge.server.extraArguments')}
          labelFor={field('extraArguments')}
          hint={t('knowledge.server.extraArgumentsHint')}
          error={errors?.['extraArguments']}
          className="wc-field-wide"
        >
          <TextField
            id={field('extraArguments')}
            multiline
            rows={2}
            value={row.extraArguments}
            placeholder={t('knowledge.server.extraArgumentsPlaceholder')}
            disabled={disabled}
            onChange={(next) => onChange({ extraArguments: next })}
          />
        </FieldRow>
        <FieldRow
          label={t('knowledge.server.timeoutMs')}
          labelFor={field('timeoutMs')}
          hint={t('knowledge.server.timeoutHint', { min: MIN_TIMEOUT_MS, max: MAX_TIMEOUT_MS })}
          error={errors?.['timeoutMs']}
        >
          <NumberField
            id={field('timeoutMs')}
            value={row.timeoutMs}
            min={MIN_TIMEOUT_MS}
            max={MAX_TIMEOUT_MS}
            unit={t('settings.unit.milliseconds')}
            disabled={disabled}
            onChange={(next) => onChange({ timeoutMs: next })}
          />
        </FieldRow>
        <FieldRow
          label={t('knowledge.server.maxFacts')}
          labelFor={field('maxFacts')}
          hint={t('knowledge.server.maxFactsHint', { min: MIN_FACTS, max: MAX_FACTS })}
          error={errors?.['maxFacts']}
        >
          <NumberField
            id={field('maxFacts')}
            value={row.maxFacts}
            min={MIN_FACTS}
            max={MAX_FACTS}
            unit={t('settings.unit.count')}
            disabled={disabled}
            onChange={(next) => onChange({ maxFacts: next })}
          />
        </FieldRow>
        <div className="wc-field-wide">
          <SwitchField
            id={field('enabled')}
            checked={row.enabled}
            label={t('knowledge.server.enabled')}
            hint={t('knowledge.server.enabledHint')}
            disabled={disabled}
            onChange={(next) => onChange({ enabled: next })}
          />
        </div>
      </div>
      {status?.lastError ? (
        <p className="wc-field-error" role="alert">
          {t('knowledge.status.lastError', { message: status.lastError })}
        </p>
      ) : null}
      {status?.tools !== undefined && status.tools.length > 0 ? (
        <p className="wc-cell-meta">{t('knowledge.server.tools', { tools: status.tools.join(', ') })}</p>
      ) : null}
      {testResult ? (
        <div className="wc-knowledge-result" role="status">
          <div className="wc-chips">
            <Badge tone={testResult.ok ? 'success' : 'error'}>
              {testResult.ok
                ? t('knowledge.server.testOk', { latency: testResult.latencyMs })
                : t('knowledge.server.testFailed')}
            </Badge>
            <span className="wc-cell-meta">
              {testResult.toolFound ? t('knowledge.server.toolFound') : t('knowledge.server.toolMissing')}
            </span>
            <span className="wc-cell-meta">
              {t('knowledge.server.testTools', {
                tools: testResult.tools.length > 0 ? testResult.tools.join(', ') : t('common.notAvailable'),
              })}
            </span>
            <span className="wc-cell-meta">{t('knowledge.server.testCheckedAt', { time: testResult.checkedAt })}</span>
          </div>
          {testResult.error ? (
            <p className="wc-field-error" role="alert">
              {t('knowledge.server.testError', { message: testResult.error })}
            </p>
          ) : null}
        </div>
      ) : null}
      {testError ? (
        <Alert tone="error" role="alert">
          {t('knowledge.server.testError', { message: testError })}
        </Alert>
      ) : null}
    </section>
  )
}

/** One merged retrieval answer: degradation, facts, documents and per-server state. */
function SearchResult({ result }: { result: KnowledgeSearchResult }) {
  const { t } = usePanel()
  const facts = result.facts.slice(0, MAX_FACTS_SHOWN)
  const documents = result.documents.slice(0, MAX_FACTS_SHOWN)
  const clipped = result.facts.length > facts.length || result.documents.length > documents.length

  return (
    <div className="wc-knowledge-result" role="status">
      <div className="wc-chips">
        <Badge tone={result.degraded ? 'warning' : 'success'}>
          {result.degraded
            ? t('knowledge.search.degraded', { reason: reasonLabel(result, t) })
            : t('knowledge.search.complete')}
        </Badge>
        <Badge tone="neutral">{t('knowledge.search.factsCount', { count: result.facts.length })}</Badge>
        <Badge tone="neutral">{t('knowledge.search.documentsCount', { count: result.documents.length })}</Badge>
      </div>
      {facts.length > 0 ? (
        <section className="wc-knowledge-group">
          <h3 className="wc-knowledge-subhead">{t('knowledge.search.facts')}</h3>
          <ul className="wc-knowledge-list">
            {facts.map((fact, index) => (
              <li key={index}>{clip(fact)}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {documents.length > 0 ? (
        <section className="wc-knowledge-group">
          <h3 className="wc-knowledge-subhead">{t('knowledge.search.documents')}</h3>
          <ul className="wc-knowledge-list">
            {documents.map((document, index) => (
              <li className="wc-mono" key={index}>
                {clip(document)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {facts.length === 0 && documents.length === 0 ? <EmptyState title={t('knowledge.search.empty')} /> : null}
      {clipped ? <p className="wc-hint">{t('knowledge.search.clipped', { count: MAX_FACTS_SHOWN })}</p> : null}
      {result.servers.length > 0 ? (
        <section className="wc-knowledge-group">
          <h3 className="wc-knowledge-subhead">{t('knowledge.search.servers')}</h3>
          <ul className="wc-health-list">
            {result.servers.map((server) => (
              <li className="wc-health-row" key={server.id}>
                <div>
                  <span className="wc-health-name">{server.id}</span>
                  {server.error ? <span className="wc-health-detail-text">{server.error}</span> : null}
                </div>
                <Badge tone={server.ok ? 'success' : 'error'}>
                  {server.ok
                    ? t('knowledge.search.serverOk', { latency: server.latencyMs })
                    : t('knowledge.search.serverFailed')}
                </Badge>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}

export function KnowledgePage() {
  const { t, refreshToken, notify } = usePanel()
  const settingsApi = useApi((signal) => call('GET settings', { signal }), { deps: [refreshToken] })
  const knowledgeApi = useApi((signal) => call('GET knowledge', { signal }), { deps: [refreshToken] })
  const [enabled, setEnabled] = useState(true)
  const [rows, setRows] = useState<readonly KnowledgeServerDraft[]>([])
  const [revision, setRevision] = useState<number>()
  const [initialized, setInitialized] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [conflict, setConflict] = useState(false)
  const [errors, setErrors] = useState<DraftErrors>(NO_ERRORS)
  const [testResults, setTestResults] = useState<Readonly<Record<string, KnowledgeServerTestView>>>({})
  const [testErrors, setTestErrors] = useState<Readonly<Record<string, string>>>({})
  const [testingId, setTestingId] = useState<string>()
  const [query, setQuery] = useState('')
  const [searchResult, setSearchResult] = useState<KnowledgeSearchResult>()
  const probe = useMutation((serverId: string) => call('POST knowledge/test', { body: { serverId } }))
  const search = useMutation((text: string) => call('POST knowledge/search', { body: { query: text } }))

  useEffect(() => {
    if (dirty || !settingsApi.data) return
    const block = settingsApi.data.blocks.knowledge
    const value = blockValue(BLOCK, block.value)
    setEnabled(value['enabled'] !== false)
    setRows(rowsFromValue(value['servers']))
    setRevision(block.revision)
    setErrors(NO_ERRORS)
    setConflict(false)
    setInitialized(true)
  }, [settingsApi.data]) // eslint-disable-line react-hooks/exhaustive-deps -- a dirty draft must survive server refreshes

  const reload = () => {
    settingsApi.reload()
    knowledgeApi.reload()
  }

  const updateRow = (index: number, patch: Partial<KnowledgeServerDraft>) => {
    setRows((current) => current.map((row, position) => (position === index ? { ...row, ...patch } : row)))
    setDirty(true)
    setErrors((current) => {
      const rowErrors = { ...(current.rows[index] ?? {}) }
      for (const name of Object.keys(patch)) delete rowErrors[name]
      const nextRows = { ...current.rows }
      if (Object.keys(rowErrors).length > 0) nextRows[index] = rowErrors
      else delete nextRows[index]
      return { rows: nextRows, block: current.block }
    })
  }

  const addServer = () => {
    if (rows.length >= MAX_SERVERS) return
    setRows([...rows, newServer(nextServerId(rows), t('knowledge.server.defaultName'))])
    setDirty(true)
  }

  const removeServer = (index: number) => {
    setRows((current) => current.filter((_row, position) => position !== index))
    setDirty(true)
    setErrors(NO_ERRORS)
  }

  const save = async () => {
    if (revision === undefined) return
    const nextErrors = validateRows(rows, t)
    if (Object.keys(nextErrors.rows).length > 0 || Object.keys(nextErrors.block).length > 0) {
      setErrors(nextErrors)
      focusFirstError(nextErrors)
      return
    }
    setSaving(true)
    setConflict(false)
    setErrors(NO_ERRORS)
    try {
      const result = await call('PUT settings/:block', {
        params: { block: BLOCK },
        body: { value: { enabled, servers: toWire(rows) }, revision },
      })
      const value = blockValue(BLOCK, result.value)
      setEnabled(value['enabled'] !== false)
      setRows(rowsFromValue(value['servers']))
      setRevision(result.revision)
      setDirty(false)
      notify(t('knowledge.saved'))
      reload()
    } catch (failure) {
      const error = asError(failure)
      if (error instanceof ApiError && error.conflict) {
        setRevision(error.actualRevision ?? revision)
        setConflict(true)
        reload()
        notify(t('errors.conflict'), 'error')
      } else if (error instanceof ApiError && error.status === 400) {
        setErrors(issuesToErrors(error.issues))
        notify(errorText(error, t), 'error')
      } else {
        notify(errorText(error, t), 'error')
      }
    } finally {
      setSaving(false)
    }
  }

  const resetDraft = () => {
    setDirty(false)
    setConflict(false)
    setErrors(NO_ERRORS)
    reload()
  }

  const runProbe = async (serverId: string) => {
    setTestingId(serverId)
    setTestErrors((current) => {
      const next = { ...current }
      delete next[serverId]
      return next
    })
    setTestResults((current) => {
      const next = { ...current }
      delete next[serverId]
      return next
    })
    try {
      const result = await probe.run(serverId)
      const found = result.results.find((entry) => entry.id === serverId) ?? result.results[0]
      // Key the outcome by the card that asked, so a host-side id echo cannot hide it.
      if (found) setTestResults((current) => ({ ...current, [serverId]: found }))
      // A probe is also how the host refreshes its cached `GET knowledge` state.
      knowledgeApi.reload()
    } catch (failure) {
      setTestErrors((current) => ({ ...current, [serverId]: errorText(asError(failure), t) }))
    } finally {
      setTestingId(undefined)
    }
  }

  const runSearch = async () => {
    const text = query.trim()
    if (text === '') return
    setSearchResult(undefined)
    try {
      setSearchResult(await search.run(text))
    } catch {
      // `useMutation` keeps the failure; the card renders it.
    }
  }

  const statuses = knowledgeApi.data?.servers ?? []
  const statusById = new Map(statuses.map((entry) => [entry.id, entry] as const))
  const checkedAt = knowledgeApi.data?.checkedAt ?? null
  const loadError = settingsApi.error
  const searchBlocked = dirty || !enabled
  const canTest = !dirty && !saving && revision !== undefined && !probe.pending
  const unknownHint =
    enabled && statuses.some((entry) => entry.enabled && entry.state === 'unknown') && !dirty
      ? t('knowledge.status.unknownHint')
      : undefined
  const searchHint = dirty
    ? t('knowledge.search.blockedDirty')
    : !enabled
      ? t('knowledge.search.blockedDisabled')
      : t('knowledge.search.hint')

  return (
    <div className="wc-page">
      <PageHeader title={t('tabs.knowledge')} subtitle={t('knowledge.subtitle')} />
      {loadError ? (
        <Alert
          tone="error"
          role="alert"
          title={t('knowledge.loadError')}
          action={
            <Button size="sm" onClick={reload}>
              {t('common.retry')}
            </Button>
          }
        >
          {errorText(loadError, t)}
        </Alert>
      ) : null}
      {!initialized && settingsApi.loading ? <Skeleton label={t('common.loading')} rows={6} /> : null}
      {initialized ? (
        <Card
          title={t('settings.knowledge.servers.label')}
          actions={
            <>
              {dirty ? <Badge tone="warning">{t('common.dirty')}</Badge> : null}
              <Button size="sm" onClick={reload} disabled={saving}>
                {t('common.reload')}
              </Button>
            </>
          }
        >
          <SwitchField
            id="wc-knowledge-enabled"
            checked={enabled}
            label={t('settings.knowledge.enabled.label')}
            hint={t('settings.knowledge.enabled.hint')}
            disabled={saving}
            onChange={(next) => {
              setEnabled(next)
              setDirty(true)
            }}
          />
          <div className="wc-knowledge-status">
            <h3 className="wc-knowledge-subhead">{t('knowledge.status.title')}</h3>
            {knowledgeApi.error ? (
              <Alert tone="info" role="status">
                {t('knowledge.status.unavailable')}
              </Alert>
            ) : null}
            <p className="wc-hint">
              {checkedAt !== null ? t('knowledge.status.checkedAt', { time: checkedAt }) : t('knowledge.status.never')}
            </p>
            {statuses.length > 0 ? (
              <ul className="wc-knowledge-status-list">
                {statuses.map((entry) => (
                  <li className="wc-knowledge-status-row" key={entry.id}>
                    <div>
                      <span className="wc-health-name">{entry.name || entry.id}</span>
                      {entry.lastError ? <span className="wc-health-detail-text">{entry.lastError}</span> : null}
                    </div>
                    <div className="wc-knowledge-server-state">
                      {entry.latencyMs !== undefined ? (
                        <span className="wc-cell-meta">
                          {t('knowledge.server.latency', { latency: entry.latencyMs })}
                        </span>
                      ) : null}
                      <Badge tone={STATE_TONES[entry.state]}>
                        {t(`knowledge.status.state.${entry.state}` as 'knowledge.status.state.ready')}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            ) : rows.length > 0 ? (
              <p className="wc-muted">{t('knowledge.status.empty')}</p>
            ) : null}
            {unknownHint ? <p className="wc-hint">{unknownHint}</p> : null}
          </div>
          <p className="wc-hint wc-knowledge-hint">{t('knowledge.servers.hint')}</p>
          {rows.length === 0 ? (
            <EmptyState title={t('knowledge.servers.empty')} hint={t('knowledge.servers.emptyHint')} />
          ) : null}
          <div className="wc-knowledge-servers">
            {rows.map((row, index) => (
              <ServerCard
                key={index}
                index={index}
                row={row}
                status={statusById.get(row.id.trim())}
                errors={errors.rows[index]}
                testResult={testResults[row.id.trim()]}
                testError={testErrors[row.id.trim()]}
                testing={testingId === row.id.trim()}
                disabled={saving || revision === undefined}
                canTest={canTest && row.id.trim() !== ''}
                canRemove={!saving}
                onChange={(patch) => updateRow(index, patch)}
                onRemove={() => removeServer(index)}
                onTest={() => void runProbe(row.id.trim())}
              />
            ))}
          </div>
          <div className="wc-action-row wc-knowledge-add">
            <Button size="sm" onClick={addServer} disabled={saving || rows.length >= MAX_SERVERS}>
              {t('knowledge.servers.add')}
            </Button>
            {rows.length >= MAX_SERVERS ? (
              <span className="wc-hint">{t('knowledge.servers.max', { count: MAX_SERVERS })}</span>
            ) : null}
          </div>
          {Object.entries(errors.block).map(([path, message]) => (
            <p className="wc-field-error" role="alert" key={path}>
              {message}
            </p>
          ))}
          {Object.entries(errors.rows).map(([index, rowErrors]) =>
            rowErrors[''] ? (
              <p className="wc-field-error" role="alert" key={index}>
                {t('knowledge.rowError', { index: Number(index) + 1, message: rowErrors[''] })}
              </p>
            ) : null,
          )}
          {conflict ? (
            <div className="wc-knowledge-conflict">
              <Alert
                tone="warning"
                role="alert"
                action={
                  <Button size="sm" onClick={resetDraft}>
                    {t('knowledge.reloadDraft')}
                  </Button>
                }
              >
                {t('knowledge.conflict')}
              </Alert>
            </div>
          ) : null}
          <FormActions
            dirty={dirty}
            saving={saving}
            saveLabel={t('knowledge.save')}
            savingLabel={t('common.saving')}
            resetLabel={t('common.reset')}
            dirtyLabel={t('knowledge.dirty')}
            onSave={() => void save()}
            onReset={resetDraft}
            disabled={revision === undefined}
          />
        </Card>
      ) : null}
      <Card
        title={t('knowledge.search.title')}
        actions={
          <Button
            size="sm"
            variant="primary"
            onClick={() => void runSearch()}
            disabled={query.trim() === '' || searchBlocked || saving || search.pending}
          >
            {search.pending ? t('knowledge.search.running') : t('knowledge.search.run')}
          </Button>
        }
      >
        <p className="wc-hint">{searchHint}</p>
        <div className="wc-toolbar wc-knowledge-toolbar">
          <FieldRow label={t('knowledge.search.query')} labelFor="wc-knowledge-search-query">
            <TextField
              id="wc-knowledge-search-query"
              value={query}
              placeholder={t('knowledge.search.queryPlaceholder')}
              disabled={search.pending}
              onChange={setQuery}
            />
          </FieldRow>
        </div>
        {search.error ? (
          <div className="wc-knowledge-result">
            <Alert tone="error" role="alert">
              {errorText(search.error, t)}
            </Alert>
          </div>
        ) : null}
        {searchResult ? <SearchResult result={searchResult} /> : null}
      </Card>
      <Card title={t('knowledge.help.title')}>
        <ul className="wc-knowledge-list">
          <li>{t('knowledge.help.transport')}</li>
          <li>{t('knowledge.help.secret')}</li>
          <li>{t('knowledge.help.tool')}</li>
          <li>{t('knowledge.help.example')}</li>
        </ul>
      </Card>
    </div>
  )
}
