/**
 * DSH 0.4 LLM type augmentation entry point.
 *
 * DSH 0.4 moved the `MessageSourceMap` merge target to
 * `@deepseek-ai/dsh-llm/types`. This test only compiles if the plugin's
 * augmentation is visible through that entry point: `MessageSource` must accept
 * the plugin's `{ kind: 'dsh-whale-chan' }` member. At runtime it asserts the
 * literal carried by the same type.
 */
import type { MessageSource } from '@deepseek-ai/dsh-llm/types'
import { describe, expect, it } from 'vitest'

const whaleSource: MessageSource = { kind: 'dsh-whale-chan' }

describe('LLM message source augmentation', () => {
  it('accepts the plugin source kind from @deepseek-ai/dsh-llm/types', () => {
    expect(whaleSource.kind).toBe('dsh-whale-chan')
  })
})
