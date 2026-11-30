import { describe, expect, it } from 'vitest'
import {
  MAX_UNWRAP_DEPTH,
  cleanDocumentTitle,
  cleanFact,
  normalizeToolResult,
  stripCitationMarkers,
  unwrapJson,
} from '../src/knowledge/normalize.ts'
import { KNOWLEDGE_MAX_DOCUMENTS, KNOWLEDGE_TITLE_MAX_CHARS, MAX_FACT_CHARS } from '../src/brain/research.ts'

describe('normalize helpers', () => {
  it('strips both citation marker styles and normalizes whitespace', () => {
    expect(stripCitationMarkers('[1] 会议在 10:00 开始 【2】')).toBe(' 会议在 10:00 开始 ')
    expect(cleanFact('  [1]   会议\n在 10:00 开始 【2】 ')).toBe('会议 在 10:00 开始')
  })

  it('clips facts and document titles at their own ceilings', () => {
    expect([...cleanFact('很长的内容'.repeat(200))].length).toBeLessThanOrEqual(MAX_FACT_CHARS)
    expect([...cleanDocumentTitle('文档'.repeat(200))].length).toBeLessThanOrEqual(KNOWLEDGE_TITLE_MAX_CHARS)
  })

  it('unwraps JSON strings and `result` wrappers up to the depth bound', () => {
    expect(unwrapJson('{"answer":"x"}')).toEqual({ answer: 'x' })
    expect(unwrapJson({ result: '{"answer":"y"}' })).toEqual({ answer: 'y' })
    // At the bound the value is returned unchanged instead of parsed forever.
    let nested: unknown = { answer: 'z' }
    for (let depth = 0; depth < MAX_UNWRAP_DEPTH + 2; depth += 1) nested = { result: JSON.stringify(nested) }
    expect(unwrapJson(nested)).not.toBeUndefined()
  })
})

describe('normalizeToolResult', () => {
  it('keeps plain text as facts when the tool returns prose', () => {
    const normalized = normalizeToolResult(
      { texts: ['[1] 报销要提前三天提交', '报销要提前三天提交'], isError: false },
      5,
    )
    expect(normalized).toEqual({ facts: ['报销要提前三天提交'], documents: [] })
  })

  it('reads the OntoRAG `{result: "<json>"}` wrapper', () => {
    const inner = {
      answer: '报销流程分两步。',
      citations: [{ quote: '第一步：提交发票' }, { text: '第二步：等待审批' }],
      documents: [{ title: '报销手册', file_path: 'docs/报销.md' }, { name: '财务制度.pdf' }],
    }
    const normalized = normalizeToolResult(
      { texts: [JSON.stringify({ result: JSON.stringify(inner) })], isError: false },
      8,
    )
    expect(normalized.facts).toEqual(['报销流程分两步。', '第一步：提交发票', '第二步：等待审批'])
    expect(normalized.documents).toEqual(['报销手册', '财务制度.pdf'])
  })

  it('reads structured content, chunks, sources and metadata', () => {
    const normalized = normalizeToolResult(
      {
        texts: [],
        structured: {
          facts: ['事实一', '事实二'],
          chunks: [{ text: '片段内容' }],
          sources: [{ title: '来源标题', snippet: '来源摘要' }],
          metadata: { title: '元数据标题' },
        },
        isError: false,
      },
      8,
    )
    expect(normalized.facts).toEqual(['事实一', '事实二', '片段内容', '来源摘要'])
    expect(normalized.documents).toEqual(['来源标题', '元数据标题'])
  })

  it('accepts plain-string entries in document and source lists', () => {
    const simple = normalizeToolResult({ texts: [], structured: { documents: ['报销手册'] }, isError: false }, 8)
    expect(simple.documents).toEqual(['报销手册'])

    const mixed = normalizeToolResult(
      {
        texts: [],
        structured: {
          documents: [{ title: '手册 A' }, '手册 B'],
          sources: ['来源标题', { title: '来源 B', snippet: '来源摘要' }],
        },
        isError: false,
      },
      8,
    )
    expect(mixed.facts).toEqual(['来源摘要'])
    expect(mixed.documents).toEqual(['来源标题', '来源 B', '手册 A', '手册 B'])
  })

  it('deduplicates case-insensitively, caps facts and documents, and clips titles', () => {
    const facts = ['Same fact', ' same FACT ', '', ...Array.from({ length: 10 }, (_, index) => `事实 ${index}`)]
    const documents = Array.from({ length: 8 }, (_, index) => ({ title: `文档 ${index} ${'长'.repeat(200)}` }))
    const normalized = normalizeToolResult({ texts: [], structured: { facts, documents }, isError: false }, 3)
    expect(normalized.facts).toEqual(['Same fact', '事实 0', '事实 1'])
    expect(normalized.documents).toHaveLength(KNOWLEDGE_MAX_DOCUMENTS)
    for (const title of normalized.documents) expect([...title].length).toBeLessThanOrEqual(KNOWLEDGE_TITLE_MAX_CHARS)
  })

  it('ignores raw JSON blobs, non-text values and error results', () => {
    expect(normalizeToolResult({ texts: ['{"broken": '], isError: false }, 8).facts).toEqual([])
    expect(normalizeToolResult({ texts: ['[{"broken": '], isError: false }, 8).facts).toEqual([])
    // A bracketed prose line is text, not a malformed JSON array.
    expect(normalizeToolResult({ texts: ['[公告] 报销要提前三天'], isError: false }, 8).facts).toEqual([
      '[公告] 报销要提前三天',
    ])
    expect(
      normalizeToolResult({ texts: [], structured: { facts: [1, 2, null, { text: 'x' }] }, isError: false }, 8),
    ).toEqual({ facts: [], documents: [] })
    expect(normalizeToolResult({ texts: ['boom'], isError: true }, 8)).toEqual({ facts: [], documents: [] })
  })

  it('returns nothing for a zero fact limit but still reads documents', () => {
    const normalized = normalizeToolResult(
      { texts: [], structured: { facts: ['事实'], documents: [{ title: '文档' }] }, isError: false },
      0,
    )
    expect(normalized.facts).toEqual([])
    expect(normalized.documents).toEqual(['文档'])
  })
})
