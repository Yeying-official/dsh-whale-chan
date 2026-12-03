/**
 * WS19 delivery-manifest parser.
 *
 * The parser is the only thing that reads the block a worker appends to its
 * report, so these tests pin the contract the executor and the (later) sender
 * rely on: the report text always comes back without the block, and every
 * refusal is a stable code instead of an exception.
 */
import { describe, expect, it } from 'vitest'
import {
  parseDeliveryManifest,
  stripDeliveryBlocks,
  type DeliveryLimits,
  type DeliveryManifest,
} from '../src/shared/delivery.ts'

const LIMITS: DeliveryLimits = { maxRecipients: 5, maxFiles: 5 }

/** Wrap a manifest body in the fence the worker is told to write. */
function fenced(body: string, marker = '```whale-delivery'): string {
  // The closing fence must be at least as long as the opening one.
  const fence = /^(`{3,})/.exec(marker)?.[1] ?? '```'
  return [marker, body, fence].join('\n')
}

/** A manifest object serialized as the block body. */
function bodyOf(manifest: unknown): string {
  return JSON.stringify(manifest)
}

describe('a report without a manifest', () => {
  it('returns the text trimmed and reports nothing else', () => {
    const result = parseDeliveryManifest('  已完成，见 notes.md。  ', LIMITS)
    expect(result).toEqual({ text: '已完成，见 notes.md。' })
    expect(result.manifest).toBeUndefined()
    expect(result.error).toBeUndefined()
  })

  it('keeps Windows line endings untouched', () => {
    const source = '第一行。\r\n第二行。\r\n'
    expect(parseDeliveryManifest(source, LIMITS)).toEqual({ text: '第一行。\r\n第二行。' })
  })

  it('does not treat an unrelated fenced block as a manifest', () => {
    const source = ['说明：', '', '```json', '{"recipients":[]}', '```'].join('\n')
    expect(parseDeliveryManifest(source, LIMITS).text).toBe(source)
  })

  it('ignores a manifest example nested in a longer fenced block', () => {
    const example = ['````markdown', '```whale-delivery', '{"recipients":[],"files":[]}', '```', '````'].join('\n')
    const source = ['下面是一个示例：', '', example].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    // The 3-backtick manifest sits inside a 4-backtick block, so it is content.
    expect(result).toEqual({ text: source })
  })

  it('ignores a manifest line inside another fenced block', () => {
    const source = [
      '说明：',
      '',
      '```json',
      '```whale-delivery',
      '{"recipients":[{"kind":"user","userId":"u1"}],"files":["a.md"]}',
      '```',
    ].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.error).toBeUndefined()
    expect(result.manifest).toBeUndefined()
    expect(result.text).toBe(source)
  })

  it('leaves an unclosed plain code block in the report untouched', () => {
    const source = ['完成了。', '', '```text', '这段代码块没有闭合。'].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.error).toBeUndefined()
    expect(result.manifest).toBeUndefined()
    expect(result.text).toBe(source)
  })
})

describe('a valid manifest', () => {
  const manifest = {
    recipients: [
      // An LLM may add explanatory fields; they are ignored, the name is trimmed.
      { kind: 'user', name: ' 张三 ', note: '直属上级' },
      // The same recipient twice: one delivery.
      { kind: 'user', name: '张三' },
      { kind: 'user', userId: '260111' },
      { kind: 'group', name: '项目群', conversationId: 'cid-1' },
    ],
    files: ['report.md', 'out/纪要.md', 'report.md'],
  }
  const report = ['已完成三点纪要。', '', fenced(bodyOf(manifest))].join('\n')

  it('returns the stripped report and the normalized manifest', () => {
    const expected: DeliveryManifest = {
      recipients: [
        { kind: 'user', name: '张三' },
        { kind: 'user', userId: '260111' },
        { kind: 'group', name: '项目群', conversationId: 'cid-1' },
      ],
      files: ['report.md', 'out/纪要.md'],
    }
    const result = parseDeliveryManifest(report, LIMITS)
    expect(result.error).toBeUndefined()
    expect(result.text).toBe('已完成三点纪要。')
    expect(result.manifest).toEqual(expected)
  })

  it('merges only exact duplicates and leaves mixed identifiers to the send path', () => {
    // The parser cannot know that `{name}` and `{name, userId}` are the same
    // person, so it keeps both. The send path must resolve addresses and
    // de-duplicate by the resolved address; this test pins that expectation.
    const mixed = bodyOf({
      recipients: [
        { kind: 'user', name: '张三' },
        { kind: 'user', name: '张三', userId: '260111' },
        { kind: 'user', name: '张三' },
      ],
      files: ['report.md'],
    })
    const result = parseDeliveryManifest(fenced(mixed), LIMITS)
    expect(result.error).toBeUndefined()
    expect(result.manifest?.recipients).toEqual([
      { kind: 'user', name: '张三' },
      { kind: 'user', name: '张三', userId: '260111' },
    ])
  })

  it('keeps a report body that follows the manifest verbatim', () => {
    const source = [
      '已完成三点纪要。',
      fenced(bodyOf({ recipients: [{ kind: 'user', userId: '260111' }], files: ['report.md'] })),
      '补充：原始录音仍在工作区。',
    ].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.error).toBeUndefined()
    expect(result.manifest?.files).toEqual(['report.md'])
    // Only the block is removed; the lines around it keep their exact text.
    expect(result.text).toBe('已完成三点纪要。\n补充：原始录音仍在工作区。')
  })

  it('keeps group entries with different identifiers separate too', () => {
    const mixed = bodyOf({
      recipients: [
        { kind: 'group', name: '项目群' },
        { kind: 'group', name: '项目群', conversationId: 'cid1' },
      ],
      files: ['report.md'],
    })
    const result = parseDeliveryManifest(fenced(mixed), LIMITS)
    expect(result.error).toBeUndefined()
    // Same contract as a user entry: the parser cannot resolve a group name and
    // a conversation id to the same conversation, so the send path must.
    expect(result.manifest?.recipients).toEqual([
      { kind: 'group', name: '项目群' },
      { kind: 'group', name: '项目群', conversationId: 'cid1' },
    ])
  })

  it('leaves no trace of the JSON in the summary', () => {
    const result = parseDeliveryManifest(report, LIMITS)
    expect(result.text).not.toContain('whale-delivery')
    expect(result.text).not.toContain('recipients')
    expect(result.text).not.toContain('```')
  })

  it('accepts a case-insensitive info string and longer fences', () => {
    const source = ['完成。', '', fenced(bodyOf(manifest), '````WHALE-DELIVERY')].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.error).toBeUndefined()
    expect(result.text).toBe('完成。')
    expect(result.manifest?.files).toEqual(['report.md', 'out/纪要.md'])
  })

  it('reads the manifest out of a Windows-newline report and keeps CRLF elsewhere', () => {
    const source = ['第一行。', '第二行。', '', fenced(bodyOf(manifest)), ''].join('\r\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.error).toBeUndefined()
    // Kept lines keep the terminators the worker wrote; only the block is gone.
    expect(result.text).toBe('第一行。\r\n第二行。')
  })

  it('accepts a manifest that is the whole report', () => {
    const result = parseDeliveryManifest(fenced(bodyOf(manifest)), LIMITS)
    expect(result.error).toBeUndefined()
    expect(result.text).toBe('')
    expect(result.manifest?.files).toHaveLength(2)
  })
})

describe('a malformed manifest', () => {
  it('reports invalid JSON and still strips the block', () => {
    const result = parseDeliveryManifest(['完成了。', '', fenced('not-json')].join('\n'), LIMITS)
    expect(result.text).toBe('完成了。')
    expect(result.error).toBe('delivery_invalid_json')
    expect(result.manifest).toBeUndefined()
  })

  it('treats an empty or whitespace-only block as invalid JSON', () => {
    for (const body of ['', '   ']) {
      const result = parseDeliveryManifest(['完成了。', fenced(body)].join('\n'), LIMITS)
      expect(result.text, body).toBe('完成了。')
      expect(result.error, body).toBe('delivery_invalid_json')
    }
  })

  it('rejects every shape that is not a usable manifest', () => {
    const bodies = [
      '[]',
      '[1,2]',
      '"text"',
      '42',
      'null',
      '{"recipients":"张三","files":["a"]}',
      '{"recipients":[],"files":["a"]}',
      '{"recipients":[{"kind":"user","name":"张三"}],"files":[]}',
      '{"recipients":[{"kind":"user","name":"张三"}]}',
      '{"recipients":[{"kind":"bot","name":"张三"}],"files":["a"]}',
      '{"recipients":[{"kind":"user"}],"files":["a"]}',
      '{"recipients":[{"kind":"group","conversationId":"   "}],"files":["a"]}',
      '{"recipients":["张三"],"files":["a"]}',
      '{"recipients":[{"kind":"user","name":123}],"files":["a"]}',
      '{"recipients":[{"kind":"user","name":"张三","userId":123}],"files":["a"]}',
      '{"recipients":[{"kind":"user","name":"张三"}],"files":[42]}',
      '{"recipients":[{"kind":"user","name":"张三"}],"files":[""]}',
    ]
    for (const body of bodies) {
      const result = parseDeliveryManifest(['完成了。', '', fenced(body)].join('\n'), LIMITS)
      expect(result.text, body).toBe('完成了。')
      expect(result.error, body).toBe('delivery_invalid_shape')
    }
  })

  it('refuses an over-long name or id instead of truncating it', () => {
    const longName = bodyOf({ recipients: [{ kind: 'user', name: '张'.repeat(81) }], files: ['a'] })
    expect(parseDeliveryManifest(fenced(longName), LIMITS).error).toBe('delivery_invalid_shape')
    const longId = bodyOf({ recipients: [{ kind: 'user', userId: 'u'.repeat(257) }], files: ['a'] })
    expect(parseDeliveryManifest(fenced(longId), LIMITS).error).toBe('delivery_invalid_shape')
  })

  it('caps recipients and files at the configured limits', () => {
    const recipients = [0, 1, 2].map((index) => ({ kind: 'user', userId: `u-${index}` }))
    const tooManyRecipients = bodyOf({ recipients, files: ['a.md'] })
    expect(parseDeliveryManifest(fenced(tooManyRecipients), { maxRecipients: 2, maxFiles: 5 }).error).toBe(
      'delivery_too_many_recipients',
    )

    const tooManyFiles = bodyOf({ recipients: [recipients[0]], files: ['a.md', 'b.md', 'c.md'] })
    expect(parseDeliveryManifest(fenced(tooManyFiles), { maxRecipients: 5, maxFiles: 2 }).error).toBe(
      'delivery_too_many_files',
    )
  })

  it('counts recipients after de-duplication', () => {
    const recipients = [0, 1].map(() => ({ kind: 'user', userId: 'u-1' }))
    const duplicate = bodyOf({ recipients, files: ['a.md'] })
    const result = parseDeliveryManifest(fenced(duplicate), { maxRecipients: 1, maxFiles: 1 })
    expect(result.error).toBeUndefined()
    expect(result.manifest?.recipients).toHaveLength(1)
  })

  it('refuses paths that could leave the workspace', () => {
    const paths = [
      '../x',
      '..\\x',
      'out/../../x',
      '/etc/x',
      '\\server\\share\\x',
      'C:\\x',
      'c:/x',
      'a\u0000b',
      'x'.repeat(261),
    ]
    for (const path of paths) {
      const body = bodyOf({ recipients: [{ kind: 'user', userId: 'u-1' }], files: [path] })
      const result = parseDeliveryManifest(['完成了。', '', fenced(body)].join('\n'), LIMITS)
      expect(result.text, path).toBe('完成了。')
      expect(result.error, path).toBe('delivery_unsafe_path')
    }
  })

  it('refuses a second block and strips every one of them', () => {
    const source = [
      '完成了。',
      '',
      fenced(bodyOf({ recipients: [{ kind: 'user', userId: 'u-1' }], files: ['a.md'] })),
      '',
      fenced(bodyOf({ recipients: [{ kind: 'user', userId: 'u-2' }], files: ['b.md'] })),
    ].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.text).toBe('完成了。')
    expect(result.error).toBe('delivery_multiple')
    expect(result.manifest).toBeUndefined()
  })

  it('reports multiple when a truncated manifest is followed by a complete one', () => {
    const source = [
      '完成了。',
      '',
      '```whale-delivery',
      '{"recipients":[{"kind":"user","userId":"u1"}],"files":["a.md"]',
      '```whale-delivery',
      '{"recipients":[{"kind":"user","userId":"u2"}],"files":["b.md"]}',
      '```',
    ].join('\n')
    // The first block never closes its fence; the second opens a sibling. Both
    // are stripped, and the refusal is `multiple`, not the first block's JSON.
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.text).toBe('完成了。')
    expect(result.error).toBe('delivery_multiple')
    expect(result.manifest).toBeUndefined()
  })

  it('treats a second, unterminated block as multiple blocks as well', () => {
    const source = [
      '完成了。',
      fenced(bodyOf({ recipients: [{ kind: 'user', userId: 'u-1' }], files: ['a.md'] })),
      '```whale-delivery',
      '{"recipients":[]}',
    ].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.text).toBe('完成了。')
    expect(result.error).toBe('delivery_multiple')
  })

  it('reports unterminated when a 4-backtick manifest is followed by a 3-backtick sibling', () => {
    // The shorter fence cannot close (or split) the longer block, so the whole
    // rest of the report is its body. Pinned so a later "helpful" change to the
    // sibling comparison has to face this contract.
    const source = [
      '完成了。',
      '````whale-delivery',
      '{"recipients":[{"kind":"user","userId":"u1"}],"files":["a.md"]}',
      '```whale-delivery',
      '{"recipients":[{"kind":"user","userId":"u2"}],"files":["b.md"]}',
      '```',
    ].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.text).toBe('完成了。')
    expect(result.error).toBe('delivery_unterminated')
    expect(result.manifest).toBeUndefined()
  })

  it('rejects control characters and option-like identifiers', () => {
    const bodies = [
      bodyOf({ recipients: [{ kind: 'user', userId: 'u\u0000' }], files: ['a.md'] }),
      bodyOf({ recipients: [{ kind: 'user', userId: '255\u001f' }], files: ['a.md'] }),
      bodyOf({ recipients: [{ kind: 'user', name: '张\u0007三' }], files: ['a.md'] }),
      // A leading dash could be read as an option by a downstream tool.
      bodyOf({ recipients: [{ kind: 'user', userId: '-rf' }], files: ['a.md'] }),
      bodyOf({ recipients: [{ kind: 'group', conversationId: '--all' }], files: ['a.md'] }),
    ]
    for (const body of bodies) {
      const result = parseDeliveryManifest(fenced(body), LIMITS)
      expect(result.error, body).toBe('delivery_invalid_shape')
    }
    // Only identifiers refuse the dash; a display name may start with one.
    const named = bodyOf({ recipients: [{ kind: 'user', name: '-张三' }], files: ['a.md'] })
    expect(parseDeliveryManifest(fenced(named), LIMITS).error).toBeUndefined()
  })

  it('strips an unterminated block to the end of the report', () => {
    const source = [
      '完成了。',
      '',
      '```whale-delivery',
      bodyOf({ recipients: [{ kind: 'user', userId: 'u-1' }], files: ['a.md'] }),
      '这些行都没有闭合标记。',
    ].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.text).toBe('完成了。')
    expect(result.error).toBe('delivery_unterminated')
    expect(result.manifest).toBeUndefined()
  })
})

describe('fence grammar', () => {
  const valid = bodyOf({ recipients: [{ kind: 'user', userId: 'u1' }], files: ['a.md'] })

  it('ignores a backtick manifest nested inside a tilde block', () => {
    const source = ['示例：', '~~~markdown', '```whale-delivery', valid, '```', '~~~'].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    // A tilde block is closed only by a tilde fence, so the backtick block is
    // an example inside it and nothing is delivered.
    expect(result).toEqual({ text: source })
  })

  it('ignores a 4-space indented manifest', () => {
    const source = ['示例：', '    ```whale-delivery', `    ${valid}`, '    ```'].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    // Four leading spaces make an indented code block, not a fence.
    expect(result).toEqual({ text: source })
  })

  it('does not treat an info string containing a backtick as a fence', () => {
    const source = ['```foo`bar', '这不是围栏。', fenced(valid)].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.error).toBeUndefined()
    expect(result.manifest?.files).toEqual(['a.md'])
    // The malformed fence line is text, so it stays in the report and does not
    // swallow the real manifest behind it.
    expect(result.text).toBe('```foo`bar\n这不是围栏。')
  })

  it('parses and strips a tilde manifest', () => {
    const source = ['完成了。', '~~~whale-delivery', valid, '~~~'].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.error).toBeUndefined()
    expect(result.text).toBe('完成了。')
    expect(result.manifest?.recipients).toEqual([{ kind: 'user', userId: 'u1' }])
  })

  it('accepts a longer closing fence', () => {
    const source = ['完成了。', '```whale-delivery', valid, '````'].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    expect(result.error).toBeUndefined()
    expect(result.text).toBe('完成了。')
    expect(result.manifest?.files).toEqual(['a.md'])
  })

  it('does not close a backtick manifest with a tilde fence', () => {
    const source = ['完成了。', '```whale-delivery', valid, '~~~'].join('\n')
    const result = parseDeliveryManifest(source, LIMITS)
    // The fences are different characters, so the manifest never closes.
    expect(result.text).toBe('完成了。')
    expect(result.error).toBe('delivery_unterminated')
    expect(result.manifest).toBeUndefined()
  })
})

describe('stripDeliveryBlocks', () => {
  it('removes every manifest block and trims the rest', () => {
    const source = [' 完成了。 ', '', fenced(bodyOf({ anything: true })), '', fenced('x')].join('\n')
    expect(stripDeliveryBlocks(source)).toBe('完成了。')
  })

  it('returns plain text trimmed, exactly like the parser', () => {
    expect(stripDeliveryBlocks('  没有清单。 \r\n')).toBe('没有清单。')
  })
})

describe('robustness', () => {
  it('never throws, whatever the report contains', () => {
    const inputs = [
      '',
      '```',
      '```whale-delivery',
      '```whale-delivery\n```',
      '````whale-delivery\n{"recipients":[],"files":[]}\n````',
      '\u0000\u0000',
      '```whale-delivery\n{"recipients":[{"kind":"user","name":"张三"}],"files":["a"]}\n```',
    ]
    for (const input of inputs) {
      expect(() => parseDeliveryManifest(input, LIMITS), input).not.toThrow()
    }
  })
})
