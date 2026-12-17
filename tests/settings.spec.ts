import { describe, expect, it } from 'vitest'
import { FIELDS } from '../src/shared/fields.ts'
import {
  ALL_CONVERSATION_TITLE,
  ALL_TARGET_ID,
  APPROVAL_MODES,
  REPLY_MODES,
  TARGET_KINDS,
} from '../src/shared/limits.ts'
import {
  AFTER_SALES_SUPPORT_PERSONA,
  EMPTY_PERSONA,
  PERSONA_PRESETS,
  WHALE_MAID_PERSONA,
} from '../src/shared/persona-defaults.ts'
import {
  SETTINGS_BLOCKS,
  SETTINGS_DEFAULTS,
  SettingsSchema,
  TargetRowSchema,
  TargetsSchema,
  type Settings,
} from '../src/shared/settings.ts'

function withPath(path: string, value: unknown): Settings {
  const clone = structuredClone(SETTINGS_DEFAULTS) as unknown as Record<string, unknown>
  const parts = path.split('.')
  let cursor: Record<string, unknown> = clone
  for (const part of parts.slice(0, -1)) {
    const next = cursor[part]
    if (typeof next !== 'object' || next === null) throw new Error(`Missing settings path: ${path}`)
    cursor = next as Record<string, unknown>
  }
  cursor[parts[parts.length - 1] as string] = value
  return clone as unknown as Settings
}

const fullPath = (block: string, path: string): string => `${block}.${path}`

describe('settings defaults', () => {
  it('matches the committed default snapshot', () => {
    expect(SETTINGS_DEFAULTS).toMatchSnapshot()
  })

  it('parses an empty object into the full default shape', () => {
    const parsed = SettingsSchema.parse({})
    expect(parsed).toEqual(SETTINGS_DEFAULTS)
    expect(parsed.persona.name).toBe('鲸鱼酱')
    expect(parsed.monitor.intervalSeconds).toBe(45)
    expect(parsed.targets.rows).toEqual([])
    expect(parsed.models.reply).toEqual({ provider: '', model: '', effort: '' })
    expect(parsed.knowledge.enabled).toBe(true)
    expect(parsed.knowledge.servers).toEqual([])
  })
})

describe('persona defaults and presets', () => {
  it('defaults to the empty persona, not a character template', () => {
    expect(SETTINGS_DEFAULTS.persona).toEqual(EMPTY_PERSONA)
    expect(SettingsSchema.parse({}).persona).toEqual(EMPTY_PERSONA)
    expect(EMPTY_PERSONA.name).toBe('鲸鱼酱')
    expect(EMPTY_PERSONA.identity).toBe('')
    expect(EMPTY_PERSONA.tone).toBe('')
    expect(EMPTY_PERSONA.language).toBe('auto')
    expect(EMPTY_PERSONA.signature).toBe('')
    expect(EMPTY_PERSONA.rules).toEqual([])
    expect(EMPTY_PERSONA.knowledge).toBe('')
    expect(EMPTY_PERSONA.samples).toEqual([])
  })

  it('mirrors the empty persona in the field registry', () => {
    const defaults = new Map(
      FIELDS.filter((field) => field.block === 'persona').map((field) => [field.path, field.defaultValue]),
    )
    for (const [path, value] of Object.entries(EMPTY_PERSONA)) {
      expect(defaults.get(path), path).toEqual(value)
    }
    expect(defaults.size).toBe(Object.keys(EMPTY_PERSONA).length)
  })

  it('does not share persona arrays between parses or with the frozen constant', () => {
    const first = SettingsSchema.parse({}).persona
    const second = SettingsSchema.parse({}).persona
    expect(first.rules).not.toBe(second.rules)
    expect(first.samples).not.toBe(second.samples)
    expect(first.rules).not.toBe(EMPTY_PERSONA.rules)
    first.rules.push('只有这一份草稿能看到')
    expect(second.rules).toEqual([])
    expect(EMPTY_PERSONA.rules).toEqual([])
  })

  it('ships the whale maid and after-sales support engineer as opt-in presets', () => {
    expect(PERSONA_PRESETS.map((preset) => preset.id)).toEqual(['whale-maid', 'after-sales-support-engineer'])
    const [maid, support] = PERSONA_PRESETS
    expect(maid?.name).toBe('蓝白鲸鱼女仆')
    expect(maid?.persona).toEqual(WHALE_MAID_PERSONA)
    expect(support?.name).toBe('产品售后技术支持工程师')
    expect(support?.persona).toEqual(AFTER_SALES_SUPPORT_PERSONA)
    for (const preset of PERSONA_PRESETS) {
      expect(preset.description.length).toBeGreaterThan(0)
      expect(preset.persona.language).toBe('zh-CN')
      expect(preset.persona.tone.length).toBeGreaterThan(0)
      expect(preset.persona.rules.length).toBeGreaterThan(0)
      expect(preset.persona.knowledge.length).toBeGreaterThan(0)
      expect(preset.persona.samples.length).toBeGreaterThan(0)
      expect(preset.persona).not.toEqual(EMPTY_PERSONA)
    }
  })

  it('keeps the after-sales engineer factual, practical and explicit about escalation limits', () => {
    expect(AFTER_SALES_SUPPORT_PERSONA.name).toBe('售后技术支持工程师')
    expect(AFTER_SALES_SUPPORT_PERSONA.allowEmoji).toBe(false)
    expect(AFTER_SALES_SUPPORT_PERSONA.samples.length).toBeGreaterThanOrEqual(3)
    expect(AFTER_SALES_SUPPORT_PERSONA.rules.length).toBeGreaterThanOrEqual(6)
    expect(AFTER_SALES_SUPPORT_PERSONA.identity).toContain('不代表 DeepSeek 官方客服')
    const guidance = [...AFTER_SALES_SUPPORT_PERSONA.rules, AFTER_SALES_SUPPORT_PERSONA.knowledge].join('\n')
    for (const phrase of ['绝不编造', '验证码', 'API Key', '人工支持', '已创建工单', 'SLA', '回退', '验证']) {
      expect(guidance).toContain(phrase)
    }
  })
})

describe('settings validation', () => {
  it('rejects unknown keys at the root and inside a block', () => {
    expect(SettingsSchema.safeParse({ ...SETTINGS_DEFAULTS, unexpected: true }).success).toBe(false)
    expect(SettingsSchema.safeParse({ monitor: { unexpected: true } }).success).toBe(false)
    expect(
      SettingsSchema.safeParse({ ...SETTINGS_DEFAULTS, monitor: { ...SETTINGS_DEFAULTS.monitor, extra: 1 } }).success,
    ).toBe(false)
  })

  it('enforces the lower and upper bound of every numeric field', () => {
    for (const field of FIELDS.filter((item) => item.type === 'number')) {
      const min = field.min
      const max = field.max
      expect(min, field.path).toEqual(expect.any(Number))
      expect(max, field.path).toEqual(expect.any(Number))
      const path = fullPath(field.block, field.path)
      expect(SettingsSchema.safeParse(withPath(path, min)).success, `${path}=min`).toBe(true)
      expect(SettingsSchema.safeParse(withPath(path, max)).success, `${path}=max`).toBe(true)
      expect(SettingsSchema.safeParse(withPath(path, (min as number) - 1)).success, `${path}=below`).toBe(false)
      expect(SettingsSchema.safeParse(withPath(path, (max as number) + 1)).success, `${path}=above`).toBe(false)
      expect(SettingsSchema.safeParse(withPath(path, (min as number) + 0.5)).success, `${path}=fraction`).toBe(false)
    }
  })

  it('accepts only declared enum values', () => {
    for (const field of FIELDS.filter((item) => item.type === 'enum')) {
      const path = fullPath(field.block, field.path)
      for (const option of field.options ?? []) {
        expect(SettingsSchema.safeParse(withPath(path, option)).success, `${path}=${option}`).toBe(true)
      }
      expect(SettingsSchema.safeParse(withPath(path, '__not-a-real-option__')).success, path).toBe(false)
    }
  })

  it('rejects wrong scalar types and malformed quiet-hour times', () => {
    expect(SettingsSchema.safeParse(withPath('monitor.enabled', 'yes')).success).toBe(false)
    expect(SettingsSchema.safeParse(withPath('persona.maxReplyChars', '300')).success).toBe(false)
    expect(SettingsSchema.safeParse(withPath('reply.allowedSenders', 'someone')).success).toBe(false)
    expect(SettingsSchema.safeParse(withPath('monitor.quietHours.start', '25:00')).success).toBe(false)
    expect(SettingsSchema.safeParse(withPath('monitor.quietHours.end', '8:00')).success).toBe(false)
    expect(SettingsSchema.safeParse(withPath('persona.language', 'fr')).success).toBe(false)
    expect(SettingsSchema.safeParse(withPath('tasks.permissionPreset', 'root')).success).toBe(false)
  })

  it('defaults the compose retry switch on and keeps the reply block strict', () => {
    expect(SETTINGS_DEFAULTS.reply.autoRetry).toBe(true)
    expect(SettingsSchema.parse({}).reply.autoRetry).toBe(true)
    expect(SettingsSchema.parse({ reply: { autoRetry: false } }).reply.autoRetry).toBe(false)
    expect(SettingsSchema.safeParse({ reply: { autoRetry: 'yes' } }).success).toBe(false)
    expect(SettingsSchema.safeParse({ reply: { autoRetry: true, extra: true } }).success).toBe(false)
  })

  it('validates target rows without accepting unknown row fields', () => {
    const valid = {
      kind: 'group',
      id: 'cid-example',
      label: 'AI工程师孵化中心',
      mentionOnly: true,
      replyMode: 'auto',
      enabled: true,
    }
    expect(
      SettingsSchema.safeParse({
        targets: { rows: [valid] },
      }).success,
    ).toBe(true)
    expect(SettingsSchema.safeParse({ targets: { rows: [{ ...valid, id: '' }] } }).success).toBe(false)
    expect(SettingsSchema.safeParse({ targets: { rows: [{ ...valid, kind: 'unknown' }] } }).success).toBe(false)
    expect(SettingsSchema.safeParse({ targets: { rows: [{ ...valid, extra: true }] } }).success).toBe(false)
    expect(SettingsSchema.safeParse({ targets: { rows: [{ ...valid, replyMode: 'shout' }] } }).success).toBe(false)
  })
})

describe('target approval mode', () => {
  const row = {
    kind: 'group',
    id: 'cid-example',
    label: 'AI工程师孵化中心',
    mentionOnly: true,
    replyMode: 'auto',
    enabled: true,
  }

  it('defaults a row that predates the field to manual', () => {
    const parsed = SettingsSchema.parse({ targets: { rows: [row] } })
    expect(parsed.targets.rows[0]?.approvalMode).toBe('manual')
    // A row written by an older host has no field at all; it must not be stored
    // as something the owner never chose.
    expect(TargetRowSchema.parse(row).approvalMode).toBe('manual')
    expect(SETTINGS_DEFAULTS.targets.rows).toEqual([])
  })

  it('accepts the three declared modes', () => {
    for (const approvalMode of APPROVAL_MODES) {
      expect(SettingsSchema.safeParse({ targets: { rows: [{ ...row, approvalMode }] } }).success, approvalMode).toBe(
        true,
      )
    }
    const parsed = SettingsSchema.parse({ targets: { rows: [{ ...row, approvalMode: 'auto-reject' }] } })
    expect(parsed.targets.rows[0]?.approvalMode).toBe('auto-reject')
  })

  it('rejects an unknown mode and an unknown row field', () => {
    expect(SettingsSchema.safeParse({ targets: { rows: [{ ...row, approvalMode: 'auto' }] } }).success).toBe(false)
    expect(SettingsSchema.safeParse({ targets: { rows: [{ ...row, approvalMode: true }] } }).success).toBe(false)
    expect(
      SettingsSchema.safeParse({ targets: { rows: [{ ...row, approvalMode: 'manual', autoApprove: true }] } }).success,
    ).toBe(false)
  })
})

describe('delivery settings', () => {
  it('defaults the block and sits right after tasks', () => {
    expect(SETTINGS_DEFAULTS.delivery).toEqual({
      enabled: true,
      maxRecipients: 5,
      maxFiles: 5,
      maxFileBytes: 20_971_520,
    })
    expect(SettingsSchema.parse({}).delivery).toEqual(SETTINGS_DEFAULTS.delivery)
    // The block order is shown in the panel, so it is part of the contract.
    expect(SETTINGS_BLOCKS.indexOf('delivery')).toBe(SETTINGS_BLOCKS.indexOf('tasks') + 1)
  })

  it('loads a settings row written before the block existed', () => {
    // A host that predates WS19 stores no `delivery` row at all. Parsing such a
    // value must yield the defaults without a migration or a warning.
    const legacy = structuredClone(SETTINGS_DEFAULTS) as unknown as Record<string, unknown>
    delete legacy['delivery']
    const parsed = SettingsSchema.parse(legacy)
    expect(parsed.delivery).toEqual(SETTINGS_DEFAULTS.delivery)
  })

  it('rejects unknown fields inside the block', () => {
    expect(SettingsSchema.safeParse({ delivery: { enabled: true, extra: true } }).success).toBe(false)
    expect(SettingsSchema.safeParse({ delivery: { send: true } }).success).toBe(false)
  })

  it('enforces the declared bounds of every delivery field', () => {
    for (const maxRecipients of [1, 10]) {
      expect(SettingsSchema.safeParse({ delivery: { maxRecipients } }).success, String(maxRecipients)).toBe(true)
    }
    for (const maxRecipients of [0, 11, 2.5]) {
      expect(SettingsSchema.safeParse({ delivery: { maxRecipients } }).success, String(maxRecipients)).toBe(false)
    }
    for (const maxFiles of [1, 10]) {
      expect(SettingsSchema.safeParse({ delivery: { maxFiles } }).success, String(maxFiles)).toBe(true)
    }
    for (const maxFiles of [0, 11, 2.5]) {
      expect(SettingsSchema.safeParse({ delivery: { maxFiles } }).success, String(maxFiles)).toBe(false)
    }
    for (const maxFileBytes of [1_048_576, 104_857_600]) {
      expect(SettingsSchema.safeParse({ delivery: { maxFileBytes } }).success, String(maxFileBytes)).toBe(true)
    }
    for (const maxFileBytes of [1_048_575, 104_857_601, 1024.5]) {
      expect(SettingsSchema.safeParse({ delivery: { maxFileBytes } }).success, String(maxFileBytes)).toBe(false)
    }
    expect(SettingsSchema.safeParse({ delivery: { enabled: 'yes' } }).success).toBe(false)
    expect(SettingsSchema.safeParse({ delivery: { enabled: false } }).success).toBe(true)
  })
})

describe('knowledge settings', () => {
  const baseServer = {
    id: 'kb-main',
    name: '产品手册',
    enabled: true,
    url: 'http://127.0.0.1:8787/mcp',
    auth: 'header',
    authHeader: 'X-API-Key',
    apiKey: 'secret',
    tool: 'query_knowledge',
    queryArgument: 'query',
    extraArguments: '{"limit":5}',
    timeoutMs: 5000,
    maxFacts: 4,
  }

  const parseKnowledge = (knowledge: unknown) => SettingsSchema.safeParse({ knowledge })
  const parseServers = (servers: readonly unknown[]) => parseKnowledge({ servers })

  it('defaults the block to enabled with no servers', () => {
    expect(SETTINGS_DEFAULTS.knowledge).toEqual({ enabled: true, servers: [] })
    expect(SettingsSchema.parse({ knowledge: {} }).knowledge).toEqual({ enabled: true, servers: [] })
  })

  it('parses a complete server row and fills defaults in a bare one', () => {
    const parsed = SettingsSchema.parse({ knowledge: { servers: [baseServer] } })
    expect(parsed.knowledge.servers[0]).toEqual(baseServer)

    const minimal = SettingsSchema.parse({ knowledge: { servers: [{ id: 'kb-main' }] } })
    expect(minimal.knowledge.servers[0]).toEqual({
      id: 'kb-main',
      name: '本地知识库',
      enabled: true,
      url: '',
      auth: 'header',
      authHeader: 'X-API-Key',
      apiKey: '',
      tool: 'query_knowledge',
      queryArgument: 'query',
      extraArguments: '{}',
      timeoutMs: 8000,
      maxFacts: 5,
    })
  })

  it('never trims or rewrites the API key secret', () => {
    const parsed = SettingsSchema.parse({ knowledge: { servers: [{ ...baseServer, apiKey: '  spaced secret  ' }] } })
    expect(parsed.knowledge.servers[0]?.apiKey).toBe('  spaced secret  ')
  })

  it('rejects unknown server fields and unknown block fields', () => {
    expect(parseServers([{ ...baseServer, extra: true }]).success).toBe(false)
    expect(parseKnowledge({ enabled: true, extra: true }).success).toBe(false)
    expect(parseKnowledge({ extra: true }).success).toBe(false)
    expect(parseKnowledge({ enabled: 'yes' }).success).toBe(false)
  })

  it('accepts only identifiers of 1-32 safe characters', () => {
    expect(parseServers([{ ...baseServer, id: 'A_b-9' }]).success).toBe(true)
    expect(parseServers([{ id: '  kb-main  ' }]).success).toBe(true)
    expect(parseServers([{ ...baseServer, id: '' }]).success).toBe(false)
    expect(parseServers([{ ...baseServer, id: 'has space' }]).success).toBe(false)
    expect(parseServers([{ ...baseServer, id: 'a/b' }]).success).toBe(false)
    expect(parseServers([{ ...baseServer, id: 'a'.repeat(33) }]).success).toBe(false)
    expect(parseServers([{}]).success).toBe(false)
  })

  it('accepts an empty URL or an http(s) URL only', () => {
    expect(parseServers([{ ...baseServer, url: '' }]).success).toBe(true)
    expect(parseServers([{ ...baseServer, url: 'https://kb.example.com/mcp' }]).success).toBe(true)
    expect(parseServers([{ ...baseServer, url: '  https://kb.example.com/mcp  ' }]).success).toBe(true)
    expect(parseServers([{ ...baseServer, url: 'ftp://kb.example.com/mcp' }]).success).toBe(false)
    expect(parseServers([{ ...baseServer, url: 'kb.example.com/mcp' }]).success).toBe(false)
    expect(parseServers([{ ...baseServer, url: 'localhost:8787' }]).success).toBe(false)
  })

  it('accepts only the declared auth modes', () => {
    for (const auth of ['none', 'header', 'bearer']) {
      expect(parseServers([{ ...baseServer, auth }]).success, auth).toBe(true)
    }
    expect(parseServers([{ ...baseServer, auth: 'digest' }]).success).toBe(false)
  })

  it('accepts extraArguments only as a JSON object', () => {
    expect(parseServers([{ ...baseServer, extraArguments: '{}' }]).success).toBe(true)
    expect(parseServers([{ ...baseServer, extraArguments: '' }]).success).toBe(true)
    for (const extraArguments of ['[]', 'null', '42', '"text"', 'true', '{bad json', '[1,2]']) {
      expect(parseServers([{ ...baseServer, extraArguments }]).success, extraArguments).toBe(false)
    }
  })

  it('enforces the declared timeout and fact bounds', () => {
    for (const timeoutMs of [1000, 30000]) {
      expect(parseServers([{ ...baseServer, timeoutMs }]).success, `timeoutMs=${timeoutMs}`).toBe(true)
    }
    for (const timeoutMs of [999, 30001, 1500.5]) {
      expect(parseServers([{ ...baseServer, timeoutMs }]).success, `timeoutMs=${timeoutMs}`).toBe(false)
    }
    for (const maxFacts of [1, 8]) {
      expect(parseServers([{ ...baseServer, maxFacts }]).success, `maxFacts=${maxFacts}`).toBe(true)
    }
    for (const maxFacts of [0, 9, 2.5]) {
      expect(parseServers([{ ...baseServer, maxFacts }]).success, `maxFacts=${maxFacts}`).toBe(false)
    }
  })

  it('caps the server list at three entries', () => {
    const rows = [0, 1, 2].map((index) => ({ ...baseServer, id: `kb-${index}` }))
    expect(parseServers(rows).success).toBe(true)
    expect(parseServers([...rows, { ...baseServer, id: 'kb-3' }]).success).toBe(false)
  })

  it('rejects duplicate server ids at the later row without echoing the key', () => {
    const result = parseServers([
      { ...baseServer, id: 'kb-dup' },
      { ...baseServer, id: 'kb-dup', apiKey: 'secret-value' },
    ])
    expect(result.success).toBe(false)
    if (result.success) return
    expect(result.error.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: ['knowledge', 'servers', 1, 'id'],
        }),
      ]),
    )
    expect(JSON.stringify(result.error.issues)).not.toContain('secret-value')
  })
})

describe('WS22 all-conversations target rows', () => {
  it('publishes four target kinds and the shared all constants', () => {
    expect(TARGET_KINDS).toEqual(['at-me', 'group', 'dm', 'all'])
    expect(ALL_TARGET_ID).toBe('@all')
    expect(ALL_CONVERSATION_TITLE).toBe('@全部')
  })

  it('keeps the old replyMode default for every pre-existing kind', () => {
    for (const kind of ['at-me', 'group', 'dm'] as const) {
      const parsed = TargetRowSchema.parse({ kind, id: `${kind}-1` })
      expect(parsed.replyMode, kind).toBe('auto')
    }
    // Explicit values on old rows are still preserved untouched.
    for (const replyMode of REPLY_MODES) {
      expect(TargetRowSchema.parse({ kind: 'group', id: 'cid-1', replyMode }).replyMode).toBe(replyMode)
    }
  })

  it('defaults only an all row with no replyMode to review, and keeps explicit modes', () => {
    const defaults = TargetRowSchema.parse({ kind: 'all', id: ALL_TARGET_ID })
    expect(defaults).toEqual({
      kind: 'all',
      id: '@all',
      label: '',
      mentionOnly: true,
      replyMode: 'review',
      approvalMode: 'manual',
      enabled: true,
    })
    for (const replyMode of REPLY_MODES) {
      expect(TargetRowSchema.parse({ kind: 'all', id: ALL_TARGET_ID, replyMode }).replyMode, replyMode).toBe(replyMode)
    }
    for (const approvalMode of ['manual', 'auto-approve', 'auto-reject'] as const) {
      expect(TargetRowSchema.parse({ kind: 'all', id: ALL_TARGET_ID, approvalMode }).approvalMode).toBe(approvalMode)
    }
    expect(TargetRowSchema.parse({ kind: 'all', id: ALL_TARGET_ID, mentionOnly: false }).mentionOnly).toBe(false)
    expect(TargetRowSchema.parse({ kind: 'all', id: ALL_TARGET_ID, enabled: false }).enabled).toBe(false)
  })

  it('requires the reserved @all id for an all row and rejects empty, other or padded ids', () => {
    for (const id of ['', '   ', 'all', 'group-1', 'open:abc', '@allx', 'x@all']) {
      const result = SettingsSchema.safeParse({ targets: { rows: [{ kind: 'all', id }] } })
      expect(result.success, JSON.stringify(id)).toBe(false)
    }
    expect(TargetRowSchema.parse({ kind: 'all', id: ' @all ' }).id).toBe('@all')
    // Other kinds never adopt the all-only restriction.
    expect(TargetRowSchema.parse({ kind: 'at-me', id: 'anything' }).id).toBe('anything')
    expect(TargetRowSchema.parse({ kind: 'dm', id: 'user-1' }).replyMode).toBe('auto')
  })

  it('allows at most one all row in targets.rows', () => {
    const all = { kind: 'all', id: ALL_TARGET_ID }
    expect(TargetsSchema.safeParse({ rows: [all] }).success).toBe(true)
    expect(TargetsSchema.safeParse({ rows: [{ kind: 'group', id: 'cid-1' }, all] }).success).toBe(true)
    const duplicate = TargetsSchema.safeParse({
      rows: [all, { kind: 'group', id: 'cid-1' }, { kind: 'all', id: ALL_TARGET_ID, enabled: false }],
    })
    expect(duplicate.success).toBe(false)
    if (!duplicate.success) {
      expect(duplicate.error.issues).toEqual([expect.objectContaining({ path: ['rows', 2] })])
    }
    // A disabled duplicate is still a duplicate: the singleton is structural.
    expect(TargetsSchema.safeParse({ rows: [{ ...all, enabled: false }, all] }).success).toBe(false)
  })

  it('keeps TargetsSchema a plain object and the default snapshot free of all rows', () => {
    expect(typeof TargetsSchema.shape).toBe('object')
    expect(SETTINGS_DEFAULTS.targets.rows).toEqual([])
    expect(SettingsSchema.parse({}).targets).toEqual({ rows: [] })
    const parsed = SettingsSchema.parse({ targets: { rows: [{ kind: 'all', id: ALL_TARGET_ID }] } })
    expect(parsed.targets.rows[0]).toMatchObject({ kind: 'all', id: '@all', replyMode: 'review', enabled: true })
  })
})
