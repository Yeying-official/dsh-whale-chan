/**
 * Product-wide constants and numeric boundaries shared by the host and the browser.
 *
 * This module is the single source for limits used by the settings schema, the
 * field registry and the contract tests. It must stay free of Node.js imports so
 * that the client bundle can include it.
 */

export const PLUGIN_NAME = 'dsh-whale-chan-assistant' as const
export const PLUGIN_DISPLAY_NAME = 'DSH助理 · 钉钉助理' as const
export const PLUGIN_VERSION = '0.12.1' as const
export const PANEL_ID = 'whale-chan' as const
export const DEFAULT_STATE_DIR = '~/.dsh-whale-chan' as const
export const DEFAULT_LOCALE = 'zh' as const

export const LIMITS = {
  monitor: {
    intervalSeconds: { min: 15, max: 300 },
    catchUpMinutes: { min: 0, max: 120 },
    maxTargets: { min: 1, max: 20 },
  },
  persona: {
    maxReplyChars: { min: 1, max: 800 },
  },
  reply: {
    maxPerConversationPerHour: { min: 1, max: 60 },
    minGapSeconds: { min: 3, max: 120 },
  },
  research: {
    maxResults: { min: 1, max: 8 },
    timeoutMs: { min: 1000, max: 20000 },
    cacheMinutes: { min: 0, max: 1440 },
  },
  knowledge: {
    maxServers: 3,
    timeoutMs: { min: 1000, max: 30000 },
    maxFacts: { min: 1, max: 8 },
  },
  tasks: {
    approvalTtlHours: { min: 1, max: 168 },
    maxOpen: { min: 1, max: 50 },
    timeoutMinutes: { min: 1, max: 120 },
    maxConcurrent: { min: 1, max: 4 },
  },
  /**
   * Bounds of one task-result delivery.
   *
   * The worker may ask the plugin to hand a task's results to people or groups,
   * but only within these bounds: a manifest that names more recipients or
   * files, or a file above the byte limit, is refused as a whole. The defaults
   * are the middle of the road: five recipients, five files and 20 MiB each.
   */
  delivery: {
    maxRecipients: { min: 1, max: 10 },
    maxFiles: { min: 1, max: 10 },
    maxFileBytes: { min: 1_048_576, max: 104_857_600 },
  },
  dws: {
    eventTtlHours: { min: 1, max: 720 },
    restartBackoffMaxSeconds: { min: 10, max: 300 },
  },
  advanced: {
    auditRetentionDays: { min: 1, max: 365 },
  },
} as const

export type LogLevel = 'info' | 'debug' | 'warn' | 'error'
export const LOG_LEVELS = ['info', 'debug', 'warn', 'error'] as const satisfies readonly LogLevel[]

export type PermissionPreset = 'workspace-write' | 'danger-full-access'
export const PERMISSION_PRESETS = [
  'workspace-write',
  'danger-full-access',
] as const satisfies readonly PermissionPreset[]

/**
 * Kinds of a persisted target row.
 *
 * `at-me`, `group` and `dm` each subscribe one concrete stream. `all` is the
 * WS22 logical target: one row that expands into two physical subscriptions
 * (every group message and every one-to-one message the account receives).
 * Messages and threads never carry `all`; they keep the concrete `group`/`dm`
 * kind, and `@all` only marks where they came from.
 */
export type TargetKind = 'at-me' | 'group' | 'dm' | 'all'
export const TARGET_KINDS = ['at-me', 'group', 'dm', 'all'] as const satisfies readonly TargetKind[]

/** Reserved id of the single `all` target row; never an argv value for dws. */
export const ALL_TARGET_ID = '@all' as const

/** Generic display title of a group thread fed only by the all-conversations stream. */
export const ALL_CONVERSATION_TITLE = '@全部' as const

export type ReplyMode = 'auto' | 'review' | 'off'
export const REPLY_MODES = ['auto', 'review', 'off'] as const satisfies readonly ReplyMode[]

/**
 * What happens to a task captured from one target.
 *
 * `manual` keeps the approval gate a person operates in the panel. The two
 * automatic modes decide at capture time, before a person could act, and the
 * decision is recorded as made by `approval-mode` rather than by the owner.
 */
export type ApprovalMode = 'manual' | 'auto-approve' | 'auto-reject'
export const APPROVAL_MODES = ['manual', 'auto-approve', 'auto-reject'] as const satisfies readonly ApprovalMode[]

export type PersonaLanguage = 'auto' | 'zh-CN' | 'en'
export const PERSONA_LANGUAGES = ['auto', 'zh-CN', 'en'] as const satisfies readonly PersonaLanguage[]

/** How one knowledge-base MCP server authenticates its requests. */
export type KnowledgeAuthMode = 'none' | 'header' | 'bearer'
export const KNOWLEDGE_AUTH_MODES = ['none', 'header', 'bearer'] as const satisfies readonly KnowledgeAuthMode[]
