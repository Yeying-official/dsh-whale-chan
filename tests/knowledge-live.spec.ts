/**
 * Gated acceptance test against a real OntoRAG MCP knowledge server.
 *
 * It is skipped unless `WHALE_KNOWLEDGE_LIVE=1`, so CI and a normal `pnpm test`
 * never need the service. When enabled it reads the endpoint, the API key file
 * and the query from the environment and drives the real stack through
 * `McpKnowledgeReader` and `KnowledgeService` — never a raw `fetch`.
 *
 * The test logs a latency, a fact count and at most a 120-character preview. It
 * never prints the API key, the key-file path or a full document answer.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { KnowledgeService } from '../src/knowledge/service.ts'
import { McpKnowledgeReader } from '../src/knowledge/reader.ts'
import { SettingsSchema, type KnowledgeSettings } from '../src/shared/settings.ts'

const LIVE = process.env['WHALE_KNOWLEDGE_LIVE'] === '1'

/** Run the suite only when the owner explicitly opted in. */
function describeLive(name: string, factory: () => void): void {
  if (LIVE) describe(name, factory)
  else describe.skip(name, factory)
}

function env(name: string, fallback: string): string {
  const value = process.env[name]
  return value === undefined || value.trim() === '' ? fallback : value.trim()
}

const LIVE_URL = env('WHALE_KNOWLEDGE_URL', 'http://127.0.0.1:51154/mcp')
const LIVE_QUERY = env('WHALE_KNOWLEDGE_QUERY', 'iMeter8 是什么产品')
const LIVE_TIMEOUT_MS = 15_000
const MAX_PREVIEW_CHARS = 120

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Read the first API key from the JSON key file the environment names.
 *
 * The path and the value are secrets of the deployment: a failure names only
 * the environment variable, never either value.
 */
function readApiKey(): string {
  const file = process.env['WHALE_KNOWLEDGE_KEY_FILE']
  if (file === undefined || file.trim() === '') {
    throw new Error('WHALE_KNOWLEDGE_KEY_FILE must name the key file when WHALE_KNOWLEDGE_LIVE=1')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown
  } catch {
    throw new Error('WHALE_KNOWLEDGE_KEY_FILE could not be read as a JSON key file')
  }
  if (!isRecord(parsed) || !Array.isArray(parsed['keys']) || parsed['keys'].length === 0) {
    throw new Error('The key file must contain a non-empty "keys" array')
  }
  const first = parsed['keys'][0]
  if (!isRecord(first) || typeof first['key'] !== 'string' || first['key'].length === 0) {
    throw new Error('The first key entry must carry a non-empty "key" string')
  }
  return first['key']
}

/** The live deployment settings, parsed through the frozen schema. */
function liveSettings(apiKey: string): KnowledgeSettings {
  return SettingsSchema.parse({
    knowledge: {
      enabled: true,
      servers: [
        {
          id: 'live',
          name: 'OntoRAG live',
          enabled: true,
          url: LIVE_URL,
          auth: 'header',
          authHeader: 'X-API-Key',
          apiKey,
          tool: 'query_knowledge',
          queryArgument: 'query',
          extraArguments: '{}',
          timeoutMs: LIVE_TIMEOUT_MS,
          maxFacts: 5,
        },
      ],
    },
  }).knowledge
}

function readerFor(settings: () => KnowledgeSettings): McpKnowledgeReader {
  return new McpKnowledgeReader({ settings, now: () => new Date() })
}

function serviceFor(settings: () => KnowledgeSettings): KnowledgeService {
  return new KnowledgeService({ settings, now: () => new Date() })
}

/** Whether a serialized value contains the secret, without ever printing it. */
function leaks(text: string, secret: string): boolean {
  return secret.length > 0 && text.includes(secret)
}

/** One line of a fact, bounded so a datasheet answer never lands in the log. */
function previewFact(fact: string): string {
  return [...fact.replace(/\s+/gu, ' ').trim()].slice(0, MAX_PREVIEW_CHARS).join('')
}

describeLive('live MCP knowledge acceptance', () => {
  it(
    'lists query_knowledge and answers with real facts through the reader',
    async () => {
      const apiKey = readApiKey()
      const settings = () => liveSettings(apiKey)
      const reader = readerFor(settings)
      const signal = new AbortController().signal
      const server = settings().servers[0]
      if (server === undefined) throw new Error('The live settings must configure one knowledge server')

      const probe = await reader.probe(server, signal)
      expect(probe.ok).toBe(true)
      expect(probe.tools).toContain('query_knowledge')
      expect(probe.toolFound).toBe(true)

      const outcome = await reader.search(LIVE_QUERY, { limit: 8 }, signal)
      expect(outcome.facts.length).toBeGreaterThan(0)
      expect(outcome.facts.some((fact) => /iMeter|CET|电能质量/iu.test(fact))).toBe(true)
      expect(leaks(JSON.stringify(outcome), apiKey)).toBe(false)

      const firstFact = outcome.facts[0] ?? ''
      console.log(
        `[knowledge-live] tools=${probe.tools.length} toolFound=${String(probe.toolFound)} ` +
          `probeLatency=${probe.latencyMs}ms searchLatency=${outcome.servers[0]?.latencyMs ?? 'n/a'}ms ` +
          `facts=${outcome.facts.length} documents=${outcome.documents.length} preview=${previewFact(firstFact)}`,
      )
    },
    LIVE_TIMEOUT_MS + 15_000,
  )

  it(
    'never serializes the API key from the gateway view or a panel search',
    async () => {
      const apiKey = readApiKey()
      const settings = () => liveSettings(apiKey)
      const service = serviceFor(settings)
      try {
        const view = service.view()
        expect(leaks(JSON.stringify(view), apiKey)).toBe(false)

        const panel = await service.searchForPanel(LIVE_QUERY)
        expect(panel.facts.length).toBeGreaterThan(0)
        expect(leaks(JSON.stringify(panel), apiKey)).toBe(false)
        console.log(
          `[knowledge-live] panel facts=${panel.facts.length} documents=${panel.documents.length} ` +
            `serverLatency=${panel.servers[0]?.latencyMs ?? 'n/a'}ms degraded=${String(panel.degraded)}`,
        )
      } finally {
        await service.dispose()
      }
    },
    LIVE_TIMEOUT_MS + 15_000,
  )

  it(
    'maps a wrong API key to a per-server unauthorized failure without leaking it',
    async () => {
      const realKey = readApiKey()
      const wrongKey = 'live-acceptance-wrong-key-000000000000'
      const settings = () => liveSettings(wrongKey)
      const reader = readerFor(settings)
      const outcome = await reader.search(LIVE_QUERY, { limit: 8 }, new AbortController().signal)

      expect(outcome.facts).toEqual([])
      expect(outcome.servers).toHaveLength(1)
      expect(outcome.servers[0]).toMatchObject({ id: 'live', ok: false, error: 'unauthorized' })
      expect(leaks(JSON.stringify(outcome), wrongKey)).toBe(false)
      expect(leaks(JSON.stringify(outcome), realKey)).toBe(false)
    },
    LIVE_TIMEOUT_MS + 15_000,
  )
})
