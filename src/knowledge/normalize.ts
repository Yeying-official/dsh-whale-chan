/**
 * Turns one MCP tool result into the facts and document names a prompt may use.
 *
 * A knowledge server returns free-form content: one text block of prose, one
 * JSON document, or an OntoRAG-style wrapper (`{ "result": "{\"answer\": …}" }`).
 * This module accepts all three, unwraps nested JSON a bounded number of times,
 * and keeps only the fields the reply path asked for. Everything else — raw JSON
 * blobs, images, non-text content and error results — is ignored.
 *
 * Document names are titles, never links: the reply prompt must not turn a local
 * file name into a citation. Facts are deduplicated case-insensitively and
 * clipped to the same ceiling web facts use, so a chatty server cannot crowd the
 * prompt.
 */
import { clip, normalizeWhitespace } from '../brain/format.ts'
import { KNOWLEDGE_MAX_DOCUMENTS, KNOWLEDGE_TITLE_MAX_CHARS, MAX_FACT_CHARS } from '../brain/research.ts'

/** How many nested JSON strings may be unwrapped before the value is treated as data. */
export const MAX_UNWRAP_DEPTH = 4

/** The subset of a `tools/call` result this module reads. */
export interface ToolResultLike {
  readonly texts: readonly string[]
  readonly structured?: unknown
  readonly isError: boolean
}

export interface NormalizedKnowledge {
  readonly facts: string[]
  readonly documents: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Remove `[1]` and `【1】` style citation markers a server copied from its source. */
export function stripCitationMarkers(text: string): string {
  return text.replace(/\[\d+\]/gu, '').replace(/【\d+】/gu, '')
}

/** Normalize and clip one fact; returns `''` when nothing usable remains. */
export function cleanFact(value: string, limit = MAX_FACT_CHARS): string {
  return clip(normalizeWhitespace(stripCitationMarkers(value)), limit)
}

/** Normalize and clip one document title; returns `''` when nothing usable remains. */
export function cleanDocumentTitle(value: string, limit = KNOWLEDGE_TITLE_MAX_CHARS): string {
  return clip(normalizeWhitespace(stripCitationMarkers(value)), limit)
}

function parseJson(text: string): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch {
    return { ok: false }
  }
}

/**
 * Recursively unwrap JSON strings and `{ result: "<json>" }` wrappers.
 *
 * The depth bound keeps a malicious or malformed server from making the client
 * parse unbounded nested strings; once the bound is reached the value is
 * returned unchanged and simply not interpreted further.
 */
export function unwrapJson(value: unknown, depth = 0): unknown {
  if (depth >= MAX_UNWRAP_DEPTH) return value
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[') && !trimmed.startsWith('"')) return value
    const parsed = parseJson(trimmed)
    if (!parsed.ok) return value
    return unwrapJson(parsed.value, depth + 1)
  }
  if (isRecord(value) && typeof value['result'] === 'string') {
    const parsed = parseJson(value['result'])
    if (parsed.ok) return unwrapJson(parsed.value, depth + 1)
  }
  return value
}

/** Whether a text that failed to parse is still a JSON-shaped blob to ignore. */
function looksLikeJsonBlob(text: string): boolean {
  const trimmed = text.trim()
  if (trimmed.startsWith('{')) return true
  // A bracketed prose line ("[公告] …") is not a JSON blob; a malformed array
  // that carries object syntax is.
  return trimmed.startsWith('[') && trimmed.includes('":')
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string')
}

/**
 * Normalize one tool result.
 *
 * `limit` bounds the facts, and the document list is bounded independently by
 * `KNOWLEDGE_MAX_DOCUMENTS`. An error result contributes nothing at all: its
 * text is an error message, not knowledge.
 */
export function normalizeToolResult(result: ToolResultLike, limit: number): NormalizedKnowledge {
  const facts: string[] = []
  const documents: string[] = []
  if (result.isError) return { facts, documents }

  const maxFacts = Math.max(0, Math.trunc(limit))
  const seenFacts = new Set<string>()
  const seenDocuments = new Set<string>()

  const addFact = (candidate: unknown): void => {
    if (typeof candidate !== 'string' || facts.length >= maxFacts) return
    const fact = cleanFact(candidate)
    if (fact.length === 0) return
    const key = fact.toLowerCase()
    if (seenFacts.has(key)) return
    seenFacts.add(key)
    facts.push(fact)
  }

  const addDocument = (candidate: unknown): void => {
    if (typeof candidate !== 'string' || documents.length >= KNOWLEDGE_MAX_DOCUMENTS) return
    const title = cleanDocumentTitle(candidate)
    if (title.length === 0) return
    const key = title.toLowerCase()
    if (seenDocuments.has(key)) return
    seenDocuments.add(key)
    documents.push(title)
  }

  const visitList = (value: unknown, visit: (item: Record<string, unknown>) => void): void => {
    if (!Array.isArray(value)) return
    for (const item of value) {
      if (isRecord(item)) visit(item)
    }
  }

  /** Lists that accept either an object row or a bare title string. */
  const visitTitleList = (value: unknown, visit: (item: string | Record<string, unknown>) => void): void => {
    if (!Array.isArray(value)) return
    for (const item of value) {
      if (typeof item === 'string' || isRecord(item)) visit(item)
    }
  }

  const visitValue = (value: unknown, depth: number): void => {
    if (depth > MAX_UNWRAP_DEPTH) return
    if (Array.isArray(value)) {
      for (const item of value) visitValue(item, depth + 1)
      return
    }
    if (!isRecord(value)) return
    addFact(value['answer'])
    for (const fact of stringArray(value['facts'])) addFact(fact)
    visitList(value['citations'], (item) => {
      addFact(item['quote'])
      addFact(item['text'])
    })
    visitList(value['chunks'], (item) => {
      addFact(item['text'])
    })
    visitTitleList(value['sources'], (item) => {
      if (typeof item === 'string') {
        addDocument(item)
        return
      }
      addFact(item['snippet'])
      addDocument(item['title'])
    })
    visitTitleList(value['documents'], (item) => {
      if (typeof item === 'string') {
        addDocument(item)
        return
      }
      addDocument(item['title'] ?? item['file_path'] ?? item['name'])
    })
    const metadata = value['metadata']
    if (isRecord(metadata)) addDocument(metadata['title'])
    const nested = value['result']
    if (typeof nested === 'string') {
      const parsed = parseJson(nested)
      if (parsed.ok) visitValue(parsed.value, depth + 1)
    } else if (isRecord(nested) || Array.isArray(nested)) {
      visitValue(nested, depth + 1)
    }
  }

  const visitText = (text: string): void => {
    const trimmed = text.trim()
    if (trimmed.length === 0) return
    const parsed = parseJson(trimmed)
    if (!parsed.ok) {
      if (!looksLikeJsonBlob(trimmed)) addFact(trimmed)
      return
    }
    if (typeof parsed.value === 'string') addFact(parsed.value)
    else visitValue(unwrapJson(parsed.value), 0)
  }

  for (const text of result.texts) {
    if (typeof text === 'string') visitText(text)
  }
  if (result.structured !== undefined) {
    if (typeof result.structured === 'string') visitText(result.structured)
    else visitValue(unwrapJson(result.structured), 0)
  }
  return { facts, documents }
}
