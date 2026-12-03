/**
 * The machine-readable delivery manifest a task worker appends to its report.
 *
 * WS19 keeps *deciding* to deliver apart from *sending*: the worker only names
 * the recipients and the workspace-relative files it produced, and the host
 * performs the send. This module is the whole parser. It is browser-safe (no
 * Node imports, no Zod), so the shared layer reads the same text the same way
 * the executor does.
 *
 * The manifest is one fenced code block whose info string is `whale-delivery`:
 *
 * ```whale-delivery
 * {"recipients":[{"kind":"user","name":"张三"}],"files":["report.md"]}
 * ```
 *
 * Fences follow CommonMark closely enough to be predictable. A fence line is
 * 0–3 leading spaces, then a run of at least three backticks or three tildes,
 * then an info string. A backtick fence's info string may not contain a
 * backtick, and a closing fence may carry nothing but whitespace after its run.
 * Four or more leading spaces is an indented code block, not a fence. A block is
 * closed only by a fence with the *same character* that is at least as long and
 * has no info string; the content of every fenced block is skipped, so a
 * manifest written inside another fenced block is an example, never a request.
 * Only a fence whose trimmed info string equals `whale-delivery`
 * (case-insensitively) is a manifest, and only manifest blocks are stripped: a
 * plain code block — backticks, tildes, or indented — stays exactly where the
 * worker put it.
 *
 * Failure is data, never an exception: a malformed manifest yields a stable
 * error code plus the report text with the block removed, so the task's summary
 * still posts and only the delivery is skipped. Stable codes:
 *
 * - `delivery_multiple` — more than one `whale-delivery` block;
 * - `delivery_unterminated` — the only manifest block never closed its fence;
 * - `delivery_invalid_json` — the block's body is not JSON;
 * - `delivery_invalid_shape` — not an object, `recipients`/`files` missing,
 *   empty or not arrays, or an entry that is not a usable recipient/file;
 * - `delivery_too_many_recipients` / `delivery_too_many_files` — over the limit;
 * - `delivery_unsafe_path` — a file path is absolute, drive-qualified, too
 *   long, contains a NUL, or traverses out of the workspace.
 */

/**
 * One person or group a task result is handed to.
 *
 * The parser cannot tell that `{ name: '张三' }` and
 * `{ name: '张三', userId: '260111' }` are the same person: it de-duplicates by
 * the identifier an entry *carries* (see `recipientKey`), not by the person the
 * identifier resolves to. The send path must therefore resolve addresses first
 * and de-duplicate by the resolved address, or one recipient could receive the
 * same result twice.
 */
export interface DeliveryRecipient {
  readonly kind: 'user' | 'group'
  readonly name?: string
  readonly userId?: string
  readonly openDingTalkId?: string
  readonly conversationId?: string
}

/** What one report asked to deliver: who, and which files of the workspace. */
export interface DeliveryManifest {
  readonly recipients: readonly DeliveryRecipient[]
  /** Workspace-relative paths, as the worker wrote them. */
  readonly files: readonly string[]
}

/** Bounds one manifest is checked against. */
export interface DeliveryLimits {
  readonly maxRecipients: number
  readonly maxFiles: number
  /** Not used while parsing; the caller applies it when it reads the files. */
  readonly maxFileBytes?: number
}

/** The report text without its manifest, plus the manifest or why it was refused. */
export interface DeliveryParseResult {
  /** The worker's report with every manifest block removed and the rest trimmed. */
  readonly text: string
  readonly manifest?: DeliveryManifest
  /** Stable error code; the task itself is never failed because of it. */
  readonly error?: string
}

/** A fence line: 0–3 spaces, one fence character repeated >= 3 times, then the rest. */
const FENCE_LINE = /^ {0,3}(`{3,}|~{3,})(.*)$/
/** Info string of the block this module reads. */
export const DELIVERY_INFO = 'whale-delivery'
const NAME_MAX = 80
const ID_MAX = 256
const FILE_PATH_MAX = 260
/** C0 control characters and DEL: never valid inside a recipient field. */
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/

/** One parsed fence line. */
export interface FenceLine {
  /** Which character the fence is made of. */
  readonly char: '`' | '~'
  /** Length of the fence run, always >= 3. */
  readonly length: number
  /** Whatever follows the run; only whitespace makes this a closing fence. */
  readonly info: string
}

/**
 * Parse one line as a CommonMark-style fence, or `undefined` when it is text.
 *
 * The rules that matter here:
 *
 * - 0–3 leading spaces; four or more is an indented code block, not a fence;
 * - a run of at least three backticks or three tildes, all of one character;
 * - a backtick fence's info string may not contain a backtick, so
 *   "```foo`bar" is ordinary text rather than an opening fence.
 *
 * Whether the fence is a closing candidate is decided by `info`: only
 * whitespace after the run means it can close a block.
 */
export function parseFenceLine(line: string): FenceLine | undefined {
  const match = FENCE_LINE.exec(line)
  if (match === null) return undefined
  const run = match[1] ?? ''
  const info = match[2] ?? ''
  const char = run.startsWith('~') ? '~' : '`'
  // A backtick fence's info string may not contain a backtick (CommonMark):
  // the line is ordinary text, so it can neither open nor close a block.
  if (char === '`' && info.includes('`')) return undefined
  return { char, length: run.length, info }
}

/** One line of the input together with the exact terminator it arrived with. */
interface SourceLine {
  readonly body: string
  readonly terminator: string
}

/**
 * One fenced block the scanner found.
 *
 * `close` is `undefined` when the block never closed its fence. `end` is the
 * block's last line either way — the closing fence itself, or the line before
 * the fence that ended an unclosed manifest block, or the last line of the file.
 */
interface FenceBlock {
  readonly open: number
  readonly close: number | undefined
  readonly end: number
  readonly manifest: boolean
}

/**
 * Split `text` into lines without losing their terminators.
 *
 * Keeping `\r\n` intact means stripping a manifest from a report written on
 * Windows leaves every other line byte-for-byte what the worker wrote.
 */
function toLines(text: string): SourceLine[] {
  const lines: SourceLine[] = []
  let start = 0
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char !== '\n' && char !== '\r') continue
    const terminator = char === '\r' && text[index + 1] === '\n' ? '\r\n' : char
    lines.push({ body: text.slice(start, index), terminator })
    index += terminator.length - 1
    start = index + 1
  }
  if (start < text.length) lines.push({ body: text.slice(start), terminator: '' })
  return lines
}

/**
 * Every fenced block in source order, with the manifest flag.
 *
 * The scan is single-pass and fence-aware: once a fence opens, its content is
 * skipped until a closing fence — the same character, at least as long, with no
 * info string. A tilde fence or a differently sized fence inside it is content,
 * so a manifest written inside another fenced block is an example and never a
 * request.
 *
 * An unclosed *manifest* block additionally ends at the next fence that could
 * have opened a sibling: the **same character**, a run at least as long, and an
 * info string. The worker evidently started another block instead of closing the
 * first, and swallowing the rest of the report would hide it. That block is
 * recorded as unterminated, and the sibling fence is scanned on its own, so a
 * truncated manifest followed by a complete one is reported as
 * `delivery_multiple` instead of as invalid JSON.
 *
 * Because both comparisons require the same character and the same or a longer
 * run, a 4-backtick unclosed manifest followed by a 3-backtick
 * `whale-delivery` fence is *not* split there: the shorter fence is content, so
 * the block stays open to the end of the report and is reported as
 * `delivery_unterminated`. That is the current behaviour, and
 * `tests/delivery-manifest.spec.ts` pins it.
 *
 * Trade-off: an unclosed *plain* code block follows the same rules and swallows
 * everything after it, including a `whale-delivery` block inside it. The
 * manifest then stays in the summary and nothing is delivered — the necessary
 * consequence of "ignore code-block content, strip only manifests". WS19-D
 * documents that consequence for the owner.
 */
function findBlocks(lines: readonly SourceLine[]): FenceBlock[] {
  const blocks: FenceBlock[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (line === undefined) break
    const opening = parseFenceLine(line.body)
    if (opening === undefined) {
      index += 1
      continue
    }
    const manifest = opening.info.trim().toLowerCase() === DELIVERY_INFO
    let close: number | undefined
    let boundary: number | undefined
    for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
      const candidate = lines[cursor]
      if (candidate === undefined) break
      const fence = parseFenceLine(candidate.body)
      // Only the same fence character, and a run at least as long, can end the
      // block; every other fence-looking line inside it is content.
      if (fence === undefined || fence.char !== opening.char || fence.length < opening.length) continue
      // A closing fence carries no info string.
      if (fence.info.trim() === '') {
        close = cursor
        break
      }
      // A manifest block stops at a sibling fence the worker meant to open.
      if (manifest) {
        boundary = cursor
        break
      }
    }
    if (close !== undefined) {
      blocks.push({ open: index, close, end: close, manifest })
      index = close + 1
      continue
    }
    if (boundary !== undefined) {
      // Unterminated, but bounded by the next fence: rescan that fence as a block.
      blocks.push({ open: index, close: undefined, end: boundary - 1, manifest })
      index = boundary
      continue
    }
    blocks.push({ open: index, close: undefined, end: lines.length - 1, manifest })
    index = lines.length
  }
  return blocks
}

/** `lines` with every line of `blocks` removed, then trimmed. */
function stripBlocks(lines: readonly SourceLine[], blocks: readonly FenceBlock[]): string {
  const removed = new Set<number>()
  for (const block of blocks) {
    for (let index = block.open; index <= block.end; index += 1) removed.add(index)
  }
  return lines
    .filter((_line, index) => !removed.has(index))
    .map((line) => `${line.body}${line.terminator}`)
    .join('')
    .trim()
}

/** The text a block carries, between its opening fence and its end. */
function blockBody(lines: readonly SourceLine[], block: FenceBlock): string {
  const end = block.close === undefined ? block.end + 1 : block.close
  return lines
    .slice(block.open + 1, end)
    .map((line) => line.body)
    .join('\n')
}

/**
 * Remove every `whale-delivery` block from `text` and return the trimmed rest.
 *
 * Only manifest blocks are removed: a plain code block stays exactly where the
 * worker put it. Exported for callers that only need the human-readable
 * summary; `parseDeliveryManifest` is the recommended entry point because it
 * also says why a manifest was refused.
 */
export function stripDeliveryBlocks(text: string): string {
  const lines = toLines(text)
  const manifests = findBlocks(lines).filter((block) => block.manifest)
  if (manifests.length === 0) return text.trim()
  return stripBlocks(lines, manifests)
}

/**
 * Read the delivery manifest out of a worker's final report.
 *
 * The returned `text` is always the report with the manifest block removed, so
 * a caller can post it as the task summary whether the manifest parsed or not.
 * When the report carries no manifest at all, `text` is the report trimmed and
 * nothing else changes — the pre-WS19 behaviour.
 *
 * De-duplication here is exact, by the identifier an entry carries: one person
 * written as `{ name }` in one entry and `{ name, userId }` in another yields
 * two entries. The send path must resolve addresses and de-duplicate by the
 * resolved address; see `DeliveryRecipient`.
 */
export function parseDeliveryManifest(text: string, limits: DeliveryLimits): DeliveryParseResult {
  const lines = toLines(text)
  const manifests = findBlocks(lines).filter((block) => block.manifest)
  // No manifest fence at all: the summary is the worker's own text, only trimmed.
  if (manifests.length === 0) return { text: text.trim() }
  const stripped = stripBlocks(lines, manifests)
  if (manifests.length > 1) return { text: stripped, error: 'delivery_multiple' }
  const block = manifests[0]
  if (block === undefined) return { text: stripped }
  if (block.close === undefined) return { text: stripped, error: 'delivery_unterminated' }
  const outcome = readManifest(blockBody(lines, block), limits)
  if ('manifest' in outcome) return { text: stripped, manifest: outcome.manifest }
  return { text: stripped, error: outcome.error }
}

type ManifestOutcome = { readonly manifest: DeliveryManifest } | { readonly error: string }
type FilesOutcome = { readonly files: readonly string[] } | { readonly error: string }

/** Validate the block's body; any defect rejects the whole manifest. */
function readManifest(source: string, limits: DeliveryLimits): ManifestOutcome {
  let value: unknown
  try {
    value = JSON.parse(source)
  } catch {
    return { error: 'delivery_invalid_json' }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return { error: 'delivery_invalid_shape' }
  }
  const record = value as Record<string, unknown>
  const rawRecipients = record['recipients']
  const rawFiles = record['files']
  if (!Array.isArray(rawRecipients) || !Array.isArray(rawFiles)) return { error: 'delivery_invalid_shape' }
  // An empty request is not a delivery: the worker should have written nothing.
  if (rawRecipients.length === 0 || rawFiles.length === 0) return { error: 'delivery_invalid_shape' }

  const recipients = readRecipients(rawRecipients)
  if (recipients === undefined) return { error: 'delivery_invalid_shape' }
  const files = readFiles(rawFiles)
  if ('error' in files) return { error: files.error }

  // Limits apply to the de-duplicated request: naming the same person twice is
  // not two recipients, and it must not push a valid manifest over the limit.
  if (recipients.length > limits.maxRecipients) return { error: 'delivery_too_many_recipients' }
  if (files.files.length > limits.maxFiles) return { error: 'delivery_too_many_files' }
  return { manifest: { recipients, files: files.files } }
}

/** Normalize and de-duplicate recipients; `undefined` when any entry is unusable. */
function readRecipients(raw: readonly unknown[]): DeliveryRecipient[] | undefined {
  const seen = new Set<string>()
  const recipients: DeliveryRecipient[] = []
  for (const entry of raw) {
    const recipient = readRecipient(entry)
    if (recipient === undefined) return undefined
    const key = recipientKey(recipient)
    if (seen.has(key)) continue
    seen.add(key)
    recipients.push(recipient)
  }
  return recipients
}

/**
 * One recipient, or `undefined` when it cannot be addressed.
 *
 * A half-valid entry is not dropped: delivering to fewer people than the task
 * asked for would be a silent partial success, so the whole manifest is refused
 * and the owner sees that the delivery was skipped.
 */
function readRecipient(raw: unknown): DeliveryRecipient | undefined {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined
  const entry = raw as Record<string, unknown>
  const rawKind = entry['kind']
  if (typeof rawKind !== 'string') return undefined
  const kind = rawKind.trim().toLowerCase()
  if (kind !== 'user' && kind !== 'group') return undefined

  const name = readText(entry['name'], NAME_MAX)
  const userId = readText(entry['userId'], ID_MAX, { identifier: true })
  const openDingTalkId = readText(entry['openDingTalkId'], ID_MAX, { identifier: true })
  const conversationId = readText(entry['conversationId'], ID_MAX, { identifier: true })
  if (!name.ok || !userId.ok || !openDingTalkId.ok || !conversationId.ok) return undefined

  // A recipient needs something addressable: an id, or a name the host may
  // resolve when it is unique.
  const identified =
    kind === 'user'
      ? userId.value !== undefined || openDingTalkId.value !== undefined || name.value !== undefined
      : conversationId.value !== undefined || name.value !== undefined
  if (!identified) return undefined

  const recipient: {
    kind: 'user' | 'group'
    name?: string
    userId?: string
    openDingTalkId?: string
    conversationId?: string
  } = { kind }
  if (name.value !== undefined) recipient.name = name.value
  if (userId.value !== undefined) recipient.userId = userId.value
  if (openDingTalkId.value !== undefined) recipient.openDingTalkId = openDingTalkId.value
  if (conversationId.value !== undefined) recipient.conversationId = conversationId.value
  return recipient
}

type TextOutcome = { readonly ok: true; readonly value: string | undefined } | { readonly ok: false }

/** Options of `readText`, used to make identifiers stricter than a display name. */
interface TextOptions {
  /** Identifier that a downstream CLI may read as an option: reject a leading `-`. */
  readonly identifier?: boolean
}

/**
 * Read one optional trimmed string field.
 *
 * A non-string, a value longer than the field's bound, or a value carrying a C0
 * control character is a hard refusal: a truncated id would address a different
 * person, a truncated name could match the wrong one, and a control character
 * would travel into an argument, a header or a log line unchanged.
 *
 * An identifier additionally refuses a leading `-`, because a downstream tool
 * that takes it as an argument could read it as an option.
 */
function readText(raw: unknown, max: number, options: TextOptions = {}): TextOutcome {
  if (raw === undefined || raw === null) return { ok: true, value: undefined }
  if (typeof raw !== 'string') return { ok: false }
  const value = raw.trim()
  if (value.length === 0) return { ok: true, value: undefined }
  if (value.length > max) return { ok: false }
  if (CONTROL_CHARS.test(value)) return { ok: false }
  if (options.identifier === true && value.startsWith('-')) return { ok: false }
  return { ok: true, value }
}

/**
 * The identity that makes two recipient entries the same entry.
 *
 * It is the first identifier an entry carries, so it merges exact repeats only.
 * Entries that name the same person through different identifiers stay separate
 * on purpose: the parser cannot resolve them, and the send path de-duplicates
 * by the address each one resolves to (see `DeliveryRecipient`).
 */
function recipientKey(recipient: DeliveryRecipient): string {
  const id = recipient.userId ?? recipient.openDingTalkId ?? recipient.conversationId ?? recipient.name ?? ''
  return `${recipient.kind}\u0000${id}`
}

/** Normalize and de-duplicate files; a path outside the workspace rejects the manifest. */
function readFiles(raw: readonly unknown[]): FilesOutcome {
  const seen = new Set<string>()
  const files: string[] = []
  for (const entry of raw) {
    if (typeof entry !== 'string') return { error: 'delivery_invalid_shape' }
    const path = entry.trim()
    if (path.length === 0) return { error: 'delivery_invalid_shape' }
    if (path.length > FILE_PATH_MAX) return { error: 'delivery_unsafe_path' }
    if (!isWorkspaceRelative(path)) return { error: 'delivery_unsafe_path' }
    if (seen.has(path)) continue
    seen.add(path)
    files.push(path)
  }
  return { files }
}

/**
 * Whether `path` stays inside the workspace it is resolved against.
 *
 * The host resolves these paths against the task workspace later, so this only
 * refuses shapes that could leave it: absolute POSIX paths, drive letters, UNC
 * prefixes, NUL bytes and `..` segments.
 */
function isWorkspaceRelative(path: string): boolean {
  if (path.includes('\u0000')) return false
  if (/^[A-Za-z]:/.test(path)) return false
  if (path.startsWith('/') || path.startsWith('\\')) return false
  return !path.split(/[\\/]/).includes('..')
}
