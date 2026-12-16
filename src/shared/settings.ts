/**
 * Frozen settings contract shared by the host and the browser.
 *
 * Every block is strict: unknown keys are rejected rather than silently kept.
 * Numeric boundaries come from `limits.ts`; the same values are mirrored by the
 * field registry in `fields.ts` and checked by `tests/contract.spec.ts`.
 */
import { z } from 'zod'
import {
  ALL_TARGET_ID,
  APPROVAL_MODES,
  KNOWLEDGE_AUTH_MODES,
  LOG_LEVELS,
  LIMITS,
  PERMISSION_PRESETS,
  PERSONA_LANGUAGES,
  REPLY_MODES,
  TARGET_KINDS,
} from './limits.ts'
import { EMPTY_PERSONA } from './persona-defaults.ts'

export const SETTINGS_BLOCKS = [
  'monitor',
  'targets',
  'persona',
  'reply',
  'research',
  'knowledge',
  'tasks',
  'delivery',
  'models',
  'dws',
  'advanced',
] as const

export type SettingsBlock = (typeof SETTINGS_BLOCKS)[number]
export const SettingsBlockSchema = z.enum(SETTINGS_BLOCKS)

const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/

export const QuietHoursSchema = z
  .object({
    enabled: z.boolean().default(true),
    start: z.string().regex(TIME_OF_DAY, 'Expected HH:mm').default('22:00'),
    end: z.string().regex(TIME_OF_DAY, 'Expected HH:mm').default('08:00'),
  })
  .strict()

/** Input shape of one target row, before the per-kind `replyMode` default is filled. */
const TargetRowInput = z
  .object({
    kind: z.enum(TARGET_KINDS),
    id: z.string().trim().min(1),
    label: z.string().trim().default(''),
    mentionOnly: z.boolean().default(true),
    // Deliberately optional here: the default depends on the kind. Only a row
    // whose kind is `all` defaults to `review`; every other row (including every
    // row persisted before WS22) keeps the original `auto` default below.
    replyMode: z.enum(REPLY_MODES).optional(),
    // A row persisted before this field existed parses as `manual`, so upgrading
    // never starts deciding tasks automatically.
    approvalMode: z.enum(APPROVAL_MODES).default('manual'),
    enabled: z.boolean().default(true),
  })
  .strict()
  .superRefine((row, context) => {
    // `all` is a logical target: its id is the reserved source marker that
    // policy and health match on, never a conversation the owner typed.
    if (row.kind === 'all' && row.id !== ALL_TARGET_ID) {
      context.addIssue({
        code: 'custom',
        path: ['id'],
        message: `an all target must use the fixed id ${ALL_TARGET_ID}`,
      })
    }
  })

/**
 * One persisted target row.
 *
 * `replyMode` is the only field whose missing-value default depends on `kind`:
 * a missing value on an `all` row is `review` (drafts first), while any other
 * row keeps `auto`. An explicit value is always kept as written.
 */
export const TargetRowSchema = TargetRowInput.transform((row) => ({
  ...row,
  replyMode: row.replyMode ?? (row.kind === 'all' ? 'review' : 'auto'),
}))

export const MonitorSchema = z
  .object({
    enabled: z.boolean().default(true),
    intervalSeconds: z
      .number()
      .int()
      .min(LIMITS.monitor.intervalSeconds.min)
      .max(LIMITS.monitor.intervalSeconds.max)
      .default(45),
    catchUpMinutes: z
      .number()
      .int()
      .min(LIMITS.monitor.catchUpMinutes.min)
      .max(LIMITS.monitor.catchUpMinutes.max)
      .default(10),
    quietHours: QuietHoursSchema.default(QuietHoursSchema.parse({})),
    replyDuringQuiet: z.boolean().default(false),
    paused: z.boolean().default(false),
    maxTargets: z.number().int().min(LIMITS.monitor.maxTargets.min).max(LIMITS.monitor.maxTargets.max).default(10),
  })
  .strict()

export const TargetsSchema = z
  .object({
    // The singleton check lives on the array field, not on the object, so
    // TargetsSchema keeps its plain object shape for the settings contract.
    rows: z
      .array(TargetRowSchema)
      .default([])
      .superRefine((rows, context) => {
        const second = rows.findIndex(
          (row, index) => row.kind === 'all' && rows.slice(0, index).some((r) => r.kind === 'all'),
        )
        if (second >= 0) {
          context.addIssue({
            code: 'custom',
            path: [second],
            message: `at most one all target row is allowed (id ${ALL_TARGET_ID})`,
          })
        }
      }),
  })
  .strict()

export const PersonaSchema = z
  .object({
    name: z.string().trim().min(1).default(EMPTY_PERSONA.name),
    identity: z.string().default(EMPTY_PERSONA.identity),
    tone: z.string().default(EMPTY_PERSONA.tone),
    language: z.enum(PERSONA_LANGUAGES).default(EMPTY_PERSONA.language),
    signature: z.string().default(EMPTY_PERSONA.signature),
    // Array defaults are factories so parsed values never share the constant's arrays.
    rules: z.array(z.string()).default(() => [...EMPTY_PERSONA.rules]),
    knowledge: z.string().default(EMPTY_PERSONA.knowledge),
    samples: z.array(z.string()).default(() => [...EMPTY_PERSONA.samples]),
    allowEmoji: z.boolean().default(EMPTY_PERSONA.allowEmoji),
    maxReplyChars: z
      .number()
      .int()
      .min(LIMITS.persona.maxReplyChars.min)
      .max(LIMITS.persona.maxReplyChars.max)
      .default(EMPTY_PERSONA.maxReplyChars),
  })
  .strict()

export const ReplySchema = z
  .object({
    autoReply: z.boolean().default(true),
    allowedSenders: z.array(z.string()).default([]),
    blockedSenders: z.array(z.string()).default([]),
    maxPerConversationPerHour: z
      .number()
      .int()
      .min(LIMITS.reply.maxPerConversationPerHour.min)
      .max(LIMITS.reply.maxPerConversationPerHour.max)
      .default(20),
    minGapSeconds: z.number().int().min(LIMITS.reply.minGapSeconds.min).max(LIMITS.reply.minGapSeconds.max).default(8),
    ignoreBroadcast: z.boolean().default(true),
    requireMentionInGroups: z.boolean().default(true),
    ackOnTaskCapture: z.boolean().default(true),
    declineOnReject: z.boolean().default(false),
    autoRetry: z.boolean().default(true),
  })
  .strict()

export const ResearchSchema = z
  .object({
    enabled: z.boolean().default(true),
    onQuestionsOnly: z.boolean().default(true),
    maxResults: z.number().int().min(LIMITS.research.maxResults.min).max(LIMITS.research.maxResults.max).default(5),
    timeoutMs: z.number().int().min(LIMITS.research.timeoutMs.min).max(LIMITS.research.timeoutMs.max).default(8000),
    includeCitations: z.boolean().default(true),
    cacheMinutes: z
      .number()
      .int()
      .min(LIMITS.research.cacheMinutes.min)
      .max(LIMITS.research.cacheMinutes.max)
      .default(30),
  })
  .strict()

/** A URL is either intentionally blank (not configured yet) or an HTTP(S) endpoint. */
const HTTP_URL = /^https?:\/\//

/** Extra MCP arguments must be a JSON object literal; an empty string means `{}`. */
function isJsonObject(value: string): boolean {
  if (value.trim() === '') return true
  try {
    const parsed: unknown = JSON.parse(value)
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
  } catch {
    return false
  }
}

export const KnowledgeServerSchema = z
  .object({
    id: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{1,32}$/, 'Expected 1-32 of A-Z a-z 0-9 _ -'),
    name: z.string().trim().min(1).max(80).default('本地知识库'),
    enabled: z.boolean().default(true),
    url: z
      .string()
      .trim()
      .max(2048)
      .refine((value) => value === '' || HTTP_URL.test(value), {
        message: 'Expected an http:// or https:// URL',
      })
      .default(''),
    auth: z.enum(KNOWLEDGE_AUTH_MODES).default('header'),
    authHeader: z.string().trim().min(1).max(64).default('X-API-Key'),
    // The API key is a secret: it is never trimmed or otherwise rewritten.
    apiKey: z.string().max(512).default(''),
    tool: z.string().trim().min(1).max(80).default('query_knowledge'),
    queryArgument: z.string().trim().min(1).max(80).default('query'),
    extraArguments: z.string().max(4096).refine(isJsonObject, { message: 'Expected a JSON object' }).default('{}'),
    timeoutMs: z.number().int().min(LIMITS.knowledge.timeoutMs.min).max(LIMITS.knowledge.timeoutMs.max).default(8000),
    maxFacts: z.number().int().min(LIMITS.knowledge.maxFacts.min).max(LIMITS.knowledge.maxFacts.max).default(5),
  })
  .strict()

export const KnowledgeSchema = z
  .object({
    enabled: z.boolean().default(true),
    servers: z.array(KnowledgeServerSchema).max(LIMITS.knowledge.maxServers).default([]),
  })
  .strict()
  .superRefine((value, context) => {
    // Ids identify one server in the status cache and in the probe route, so a
    // duplicate would make one row shadow another. The issue path points at the
    // later row, which is the one the owner has to change.
    const seen = new Set<string>()
    value.servers.forEach((server, index) => {
      if (seen.has(server.id)) {
        context.addIssue({
          code: 'custom',
          path: ['servers', index, 'id'],
          message: 'Knowledge server ids must be unique',
        })
      }
      seen.add(server.id)
    })
  })

export const TasksSchema = z
  .object({
    enabled: z.boolean().default(true),
    approvalTtlHours: z
      .number()
      .int()
      .min(LIMITS.tasks.approvalTtlHours.min)
      .max(LIMITS.tasks.approvalTtlHours.max)
      .default(24),
    maxOpen: z.number().int().min(LIMITS.tasks.maxOpen.min).max(LIMITS.tasks.maxOpen.max).default(10),
    workspaceRoot: z.string().default(''),
    permissionPreset: z.enum(PERMISSION_PRESETS).default('workspace-write'),
    timeoutMinutes: z
      .number()
      .int()
      .min(LIMITS.tasks.timeoutMinutes.min)
      .max(LIMITS.tasks.timeoutMinutes.max)
      .default(20),
    maxConcurrent: z.number().int().min(LIMITS.tasks.maxConcurrent.min).max(LIMITS.tasks.maxConcurrent.max).default(2),
  })
  .strict()

/**
 * Bounds of one task-result delivery (WS19).
 *
 * `maxRecipients` and `maxFiles` are enforced by `parseDeliveryManifest` on the
 * manifest a worker appends to its report. The send path (`effects-delivery`)
 * reads `enabled` and `maxFileBytes` before it touches a file. Every key has a
 * default, so a block persisted before this one existed still parses without a
 * migration.
 */
export const DeliverySchema = z
  .object({
    enabled: z.boolean().default(true),
    maxRecipients: z
      .number()
      .int()
      .min(LIMITS.delivery.maxRecipients.min)
      .max(LIMITS.delivery.maxRecipients.max)
      .default(5),
    maxFiles: z.number().int().min(LIMITS.delivery.maxFiles.min).max(LIMITS.delivery.maxFiles.max).default(5),
    maxFileBytes: z
      .number()
      .int()
      .min(LIMITS.delivery.maxFileBytes.min)
      .max(LIMITS.delivery.maxFileBytes.max)
      .default(20_971_520),
  })
  .strict()

export const ModelRouteSchema = z
  .object({
    provider: z.string().trim().default(''),
    model: z.string().trim().default(''),
    effort: z.string().trim().default(''),
  })
  .strict()

export const ModelsSchema = z
  .object({
    reply: ModelRouteSchema.default(ModelRouteSchema.parse({})),
    worker: ModelRouteSchema.default(ModelRouteSchema.parse({})),
  })
  .strict()

export const DwsSchema = z
  .object({
    binaryPath: z.string().trim().min(1).default('dws'),
    profile: z.string().trim().default(''),
    eventTtlHours: z.number().int().min(LIMITS.dws.eventTtlHours.min).max(LIMITS.dws.eventTtlHours.max).default(24),
    restartBackoffMaxSeconds: z
      .number()
      .int()
      .min(LIMITS.dws.restartBackoffMaxSeconds.min)
      .max(LIMITS.dws.restartBackoffMaxSeconds.max)
      .default(60),
    debug: z.boolean().default(false),
  })
  .strict()

export const AdvancedSchema = z
  .object({
    logLevel: z.enum(LOG_LEVELS).default('info'),
    auditRetentionDays: z
      .number()
      .int()
      .min(LIMITS.advanced.auditRetentionDays.min)
      .max(LIMITS.advanced.auditRetentionDays.max)
      .default(30),
    dryRun: z.boolean().default(false),
    debugPayloads: z.boolean().default(false),
  })
  .strict()

/**
 * The complete persisted settings shape. `parse({})` yields every default, so
 * the host can treat a missing section as an empty user overlay.
 */
export const SettingsSchema = z
  .object({
    monitor: MonitorSchema.default(MonitorSchema.parse({})),
    targets: TargetsSchema.default(TargetsSchema.parse({})),
    // A factory keeps every parse's persona arrays independent; a shared default
    // object would hand the same arrays to every caller that omits the block.
    persona: PersonaSchema.default(() => PersonaSchema.parse({})),
    reply: ReplySchema.default(ReplySchema.parse({})),
    research: ResearchSchema.default(ResearchSchema.parse({})),
    knowledge: KnowledgeSchema.default(KnowledgeSchema.parse({})),
    tasks: TasksSchema.default(TasksSchema.parse({})),
    // A block persisted before WS19 has no `delivery` row; the default block
    // parses into place without a migration.
    delivery: DeliverySchema.default(DeliverySchema.parse({})),
    models: ModelsSchema.default(ModelsSchema.parse({})),
    dws: DwsSchema.default(DwsSchema.parse({})),
    advanced: AdvancedSchema.default(AdvancedSchema.parse({})),
  })
  .strict()

export type Settings = z.infer<typeof SettingsSchema>
export type MonitorSettings = z.infer<typeof MonitorSchema>
export type TargetRow = z.infer<typeof TargetRowSchema>
export type PersonaSettings = z.infer<typeof PersonaSchema>
export type ReplySettings = z.infer<typeof ReplySchema>
export type ResearchSettings = z.infer<typeof ResearchSchema>
export type KnowledgeSettings = z.infer<typeof KnowledgeSchema>
export type TaskSettings = z.infer<typeof TasksSchema>
export type DeliverySettings = z.infer<typeof DeliverySchema>
export type ModelRoute = z.infer<typeof ModelRouteSchema>
export type DwsSettings = z.infer<typeof DwsSchema>
export type AdvancedSettings = z.infer<typeof AdvancedSchema>

/** Latest complete default settings, used by the host and by contract tests. */
export const SETTINGS_DEFAULTS: Settings = SettingsSchema.parse({})

export type BlockValue<K extends SettingsBlock> = Settings[K]
