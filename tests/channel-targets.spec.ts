import { describe, expect, it } from 'vitest'
import { SettingsSchema, type Settings } from '../src/shared/settings.ts'
import { ALL_TARGET_ID } from '../src/shared/limits.ts'
import { ChannelError } from '../src/channel/errors.ts'
import {
  ALL_EVENT_KEYS,
  consumeSpec,
  dedupeTargets,
  EVENT_KEYS,
  parsePeerAddress,
  resolveOwnerUserId,
  streamTag,
  subscriptionSpecs,
  targetKey,
  targetsFromSettings,
} from '../src/channel/targets.ts'
import { validateTarget } from '../src/channel/validate.ts'
import type { CommandResult, CommandRunner, DwsTarget } from '../src/channel/types.ts'

function settings(overrides: Record<string, unknown> = {}): Settings {
  return SettingsSchema.parse(overrides)
}

const atMe: DwsTarget = { kind: 'at-me', id: 'at-me', mentionOnly: true, enabled: true }
const group: DwsTarget = { kind: 'group', id: 'cid-1', label: '测试群', mentionOnly: true, enabled: true }
const dm: DwsTarget = { kind: 'dm', id: 'u-peer', mentionOnly: true, enabled: true }

/** Parse a peer id and return the typed refusal it must raise. */
function peerRefusal(id: string): ChannelError {
  try {
    parsePeerAddress(id)
  } catch (error) {
    if (error instanceof ChannelError) return error
    throw error
  }
  throw new Error(`expected ${id} to be refused`)
}

describe('event keys', () => {
  it('freezes exactly the three observed keys', () => {
    expect(EVENT_KEYS).toEqual({
      'at-me': 'user_im_message_receive_at',
      group: 'user_im_message_receive_group',
      dm: 'user_im_message_receive_o2o',
    })
  })
})

describe('consumeSpec', () => {
  it('builds the global at-me subscription with flatten, ndjson and ttl', () => {
    const spec = consumeSpec(atMe, settings({ dws: { eventTtlHours: 6 } }))
    expect(spec.eventKey).toBe('user_im_message_receive_at')
    expect(spec.args).toEqual([
      'event',
      'consume',
      'user_im_message_receive_at',
      '--flatten',
      '-f',
      'ndjson',
      '--ttl',
      '6h',
    ])
  })

  it('adds the explicit group id and the profile', () => {
    const spec = consumeSpec(group, settings({ dws: { profile: 'work' } }))
    expect(spec.args).toContain('--group')
    expect(spec.args[spec.args.indexOf('--group') + 1]).toBe('cid-1')
    expect(spec.args.slice(-2)).toEqual(['--profile', 'work'])
  })

  it('subscribes a one-to-one peer by user id', () => {
    const spec = consumeSpec(dm, settings())
    expect(spec.args).toContain('--user')
    expect(spec.args[spec.args.indexOf('--user') + 1]).toBe('u-peer')
  })

  it('uses the open id flag when the target id carries the open: prefix', () => {
    const spec = consumeSpec({ ...dm, id: 'open:od-1' }, settings())
    expect(spec.args).toContain('--open-dingtalk-id')
    expect(spec.args).not.toContain('--user')
    expect(spec.args[spec.args.indexOf('--open-dingtalk-id') + 1]).toBe('od-1')
  })

  it('refuses a one-to-one spec addressed by a conversation id', () => {
    expect(() => consumeSpec({ ...dm, id: 'cid-abc=' }, settings())).toThrow(/conversation id/)
  })

  it('refuses an empty target id with a typed error', () => {
    expect(() => consumeSpec({ ...group, id: '   ' }, settings())).toThrow(ChannelError)
    try {
      consumeSpec({ ...dm, id: 'open:' }, settings())
    } catch (error) {
      expect(error).toMatchObject({ code: 'invalid-target' })
    }
  })
})

describe('peer addressing', () => {
  it('treats a bare id as a userId and the prefix as an open id', () => {
    expect(parsePeerAddress('u-1')).toEqual({ flag: '--user', value: 'u-1' })
    expect(parsePeerAddress('260111')).toEqual({ flag: '--user', value: '260111' })
    expect(parsePeerAddress('open:od-1')).toEqual({ flag: '--open-dingtalk-id', value: 'od-1' })
    expect(parsePeerAddress('open:DO2-abc')).toEqual({ flag: '--open-dingtalk-id', value: 'DO2-abc' })
    expect(() => parsePeerAddress('')).toThrow(ChannelError)
  })

  it('refuses an empty open id', () => {
    const error = peerRefusal('open:')
    expect(error.code).toBe('invalid-target')
    expect(error.message).toBe('open target id is empty')
  })

  it('refuses a conversation id in bare and open form', () => {
    const conversationId = 'cidwEVizQpAJURqrHpIantBeLUDlQcm5OxAtCpKuKi6Qc='
    for (const id of [conversationId, `open:${conversationId}`]) {
      const error = peerRefusal(id)
      expect(error.code).toBe('invalid-target')
      expect(error.message).toContain('conversation id')
      expect(error.message).toContain('userId')
      expect(error.message).toContain('open:<openDingtalkId>')
    }
  })
})

describe('target selection', () => {
  it('keeps only the first global at-me subscription', () => {
    const targets = dedupeTargets([
      atMe,
      { ...atMe, id: 'at-me-again' },
      group,
      { ...group },
      { ...dm, enabled: false },
    ])
    expect(targets.map((target) => target.id)).toEqual(['at-me', 'cid-1'])
  })

  it('targetKey is kind plus trimmed id', () => {
    expect(targetKey({ ...group, id: ' cid-1 ' })).toBe('group:cid-1')
  })

  it('maps persisted rows onto channel targets', () => {
    const parsed = targetsFromSettings(
      settings({
        targets: {
          rows: [
            { kind: 'at-me', id: 'at-me', label: '', mentionOnly: true, enabled: true },
            { kind: 'group', id: 'cid-9', label: '孵化中心', mentionOnly: false, enabled: true },
            { kind: 'dm', id: 'open:od-9', label: '张三', mentionOnly: true, enabled: false },
          ],
        },
      }),
    )
    expect(parsed).toHaveLength(2)
    expect(parsed[1]).toEqual({
      kind: 'group',
      id: 'cid-9',
      label: '孵化中心',
      mentionOnly: false,
      enabled: true,
    })
  })

  it('uses only the supplied owner id and never falls back to a target row', () => {
    expect(resolveOwnerUserId(' u-supplied ')).toBe('u-supplied')
    // There is no settings/row fallback: an empty value stays empty, so the
    // facade and the supervisor can fail closed instead of guessing.
    expect(resolveOwnerUserId()).toBe('')
    expect(resolveOwnerUserId('   ')).toBe('')
  })
})

const allTarget: DwsTarget = { kind: 'all', id: ALL_TARGET_ID, mentionOnly: true, enabled: true }

/** A scripted one-shot runner that records every argv it is handed. */
function scriptedRunner(answer: (args: readonly string[]) => Partial<CommandResult> | Error): {
  runner: CommandRunner
  calls: string[][]
} {
  const calls: string[][] = []
  const runner: CommandRunner = {
    async run(args) {
      calls.push([...args])
      const outcome = answer(args)
      if (outcome instanceof Error) throw outcome
      return { code: 0, signal: null, stdout: '', stderr: '', timedOut: false, ...outcome }
    },
  }
  return { runner, calls }
}

describe('WS22 subscription specs', () => {
  it('freezes the two all-stream event keys separately from the ordinary three', () => {
    expect(ALL_EVENT_KEYS).toEqual({
      group: 'user_im_message_receive_group_all',
      dm: 'user_im_message_receive_o2o_all',
    })
    expect(Object.isFrozen(ALL_EVENT_KEYS)).toBe(true)
    expect(Object.keys(EVENT_KEYS)).toEqual(['at-me', 'group', 'dm'])
  })

  it('returns the single historical spec for every plain target', () => {
    const custom = settings({ dws: { eventTtlHours: 12, profile: 'work' } })
    for (const target of [atMe, group, dm, { ...dm, id: 'open:od-1' }] as const) {
      const specs = subscriptionSpecs(target, custom)
      expect(specs).toHaveLength(1)
      const [spec] = specs
      expect(spec?.key).toBe(targetKey(target))
      expect(spec?.stream).toBe(target.kind)
      expect(spec?.messageKind).toBe(target.kind)
      expect(spec?.target).toBe(target)
      expect({ eventKey: spec?.eventKey, args: spec?.args }).toEqual(consumeSpec(target, custom))
    }
  })

  it('expands an all target into two single-key group and dm subscriptions with no target flags', () => {
    const specs = subscriptionSpecs(allTarget, settings())
    expect(specs).toHaveLength(2)
    const [groupSpec, dmSpec] = specs
    expect(groupSpec).toMatchObject({
      key: 'all:@all#group',
      stream: 'all-group',
      messageKind: 'group',
      eventKey: 'user_im_message_receive_group_all',
      target: allTarget,
      args: ['event', 'consume', 'user_im_message_receive_group_all', '--flatten', '-f', 'ndjson', '--ttl', '24h'],
    })
    expect(dmSpec).toMatchObject({
      key: 'all:@all#dm',
      stream: 'all-dm',
      messageKind: 'dm',
      eventKey: 'user_im_message_receive_o2o_all',
      target: allTarget,
      args: ['event', 'consume', 'user_im_message_receive_o2o_all', '--flatten', '-f', 'ndjson', '--ttl', '24h'],
    })
    for (const spec of specs) {
      for (const flag of ['--group', '--user', '--open-dingtalk-id']) expect(spec.args, flag).not.toContain(flag)
      // The reserved @all marker is a source id, never an argv value.
      expect(spec.args).not.toContain('@all')
    }
  })

  it('carries the shared ttl and trailing profile on both all specs', () => {
    const specs = subscriptionSpecs(allTarget, settings({ dws: { eventTtlHours: 6, profile: 'work' } }))
    expect(specs.map((spec) => spec.args)).toEqual([
      [
        'event',
        'consume',
        'user_im_message_receive_group_all',
        '--flatten',
        '-f',
        'ndjson',
        '--ttl',
        '6h',
        '--profile',
        'work',
      ],
      [
        'event',
        'consume',
        'user_im_message_receive_o2o_all',
        '--flatten',
        '-f',
        'ndjson',
        '--ttl',
        '6h',
        '--profile',
        'work',
      ],
    ])
  })

  it('refuses consumeSpec for all so no caller silently consumes one stream', () => {
    let caught: unknown
    try {
      consumeSpec(allTarget, settings())
    } catch (error) {
      caught = error
    }
    expect(caught).toBeInstanceOf(ChannelError)
    expect(caught).toMatchObject({ code: 'invalid-target' })
    expect(String((caught as Error).message)).toContain('subscriptionSpecs')
  })

  it('refuses an all target whose id is not the reserved marker', () => {
    for (const id of ['group-1', '', 'open:abc']) {
      expect(() => subscriptionSpecs({ ...allTarget, id }, settings())).toThrow(ChannelError)
    }
  })

  it('names the all stream tags stably for health and validation errors', () => {
    expect(streamTag('all-group')).toBe('group_all')
    expect(streamTag('all-dm')).toBe('o2o_all')
    expect(streamTag('at-me')).toBe('at-me')
    expect(streamTag('group')).toBe('group')
    expect(streamTag('dm')).toBe('dm')
  })
})

describe('WS22 target selection for all', () => {
  it('keeps only the first enabled all row', () => {
    const targets = dedupeTargets([{ ...allTarget, enabled: false }, allTarget, { ...allTarget }, group])
    expect(targets.map((target) => target.kind)).toEqual(['all', 'group'])
    expect(
      dedupeTargets([
        { ...allTarget, enabled: false },
        { ...allTarget, enabled: false },
      ]),
    ).toEqual([])
    // All rows share one fixed id, so a single key covers the singleton.
    expect(dedupeTargets([group, allTarget, atMe, { ...allTarget }]).map(targetKey)).toEqual([
      'group:cid-1',
      'all:@all',
      'at-me:at-me',
    ])
  })

  it('maps an enabled persisted all row to one logical channel target with the fixed id', () => {
    const parsed = targetsFromSettings(
      settings({
        targets: { rows: [{ kind: 'all', id: ALL_TARGET_ID, label: '全部会话', mentionOnly: true, enabled: true }] },
      }),
    )
    expect(parsed).toEqual([{ kind: 'all', id: '@all', label: '全部会话', mentionOnly: true, enabled: true }])
    const disabled = targetsFromSettings(
      settings({ targets: { rows: [{ kind: 'all', id: ALL_TARGET_ID, enabled: false }] } }),
    )
    expect(disabled).toEqual([])
  })
})

describe('WS22 validateTarget', () => {
  it('keeps one dry-run and the exact unprefixed error text for a plain target', async () => {
    const failing = scriptedRunner(() => ({ code: 2, stderr: 'boom' }))
    const result = await validateTarget(group, settings(), { runner: failing.runner })
    expect(failing.calls).toHaveLength(1)
    expect(failing.calls[0]).toEqual([
      'event',
      'consume',
      'user_im_message_receive_group',
      '--flatten',
      '-f',
      'ndjson',
      '--ttl',
      '24h',
      '--group',
      'cid-1',
      '--dry-run',
    ])
    expect(result.valid).toBe(false)
    expect(result.error).toMatch(/^dws --dry-run exited 2: /)
    expect(result.error).not.toContain('group_all')
  })

  it('dry-runs both all specs and is valid only when both exit cleanly', async () => {
    const ok = scriptedRunner(() => ({}))
    await expect(
      validateTarget(allTarget, settings({ dws: { profile: 'work' } }), { runner: ok.runner }),
    ).resolves.toEqual({
      valid: true,
    })
    expect(ok.calls).toEqual([
      [
        'event',
        'consume',
        'user_im_message_receive_group_all',
        '--flatten',
        '-f',
        'ndjson',
        '--ttl',
        '24h',
        '--profile',
        'work',
        '--dry-run',
      ],
      [
        'event',
        'consume',
        'user_im_message_receive_o2o_all',
        '--flatten',
        '-f',
        'ndjson',
        '--ttl',
        '24h',
        '--profile',
        'work',
        '--dry-run',
      ],
    ])
  })

  it('runs both dry-runs even when the first fails and names the failing stream', async () => {
    const firstFails = scriptedRunner((args) =>
      args.includes('user_im_message_receive_group_all') ? { code: 2, stderr: 'group refused' } : {},
    )
    const first = await validateTarget(allTarget, settings(), { runner: firstFails.runner })
    expect(firstFails.calls).toHaveLength(2)
    expect(first.valid).toBe(false)
    expect(first.error).toMatch(/^group_all: dws --dry-run exited 2: /)
    expect(first.error).toContain('group refused')

    const secondFails = scriptedRunner((args) =>
      args.includes('user_im_message_receive_o2o_all') ? { code: 5, stderr: 'dm refused' } : {},
    )
    const second = await validateTarget(allTarget, settings(), { runner: secondFails.runner })
    expect(secondFails.calls).toHaveLength(2)
    expect(second.valid).toBe(false)
    expect(second.error).toMatch(/^o2o_all: dws --dry-run exited 5: /)
    expect(second.error).toContain('dm refused')
  })

  it('tags spawn errors, timeouts and auth failures with the all stream', async () => {
    const spawnError = scriptedRunner(() => new Error('spawn exploded'))
    const failed = await validateTarget(allTarget, settings(), { runner: spawnError.runner })
    expect(failed.valid).toBe(false)
    expect(failed.error).toMatch(/^group_all: /)
    expect(spawnError.calls).toHaveLength(2)

    const timedOut = scriptedRunner(() => ({ timedOut: true }))
    const timeout = await validateTarget(allTarget, settings(), { runner: timedOut.runner })
    expect(timeout.valid).toBe(false)
    expect(timeout.error).toMatch(/^group_all: .*timed out/)

    const unauthenticated = scriptedRunner(() => ({ code: 0, stderr: 'not logged in' }))
    const auth = await validateTarget(allTarget, settings(), { runner: unauthenticated.runner })
    expect(auth.valid).toBe(false)
    expect(auth.error).toMatch(/^group_all: dws is not authorized/)
  })

  it('turns an invalid all target id into valid:false without running any dry-run', async () => {
    const spy = scriptedRunner(() => ({}))
    const result = await validateTarget({ ...allTarget, id: 'group-1' }, settings(), { runner: spy.runner })
    expect(result.valid).toBe(false)
    expect(result.error).toContain('invalid-target')
    expect(spy.calls).toEqual([])
  })
})
