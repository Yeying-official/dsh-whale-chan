/**
 * DSH workspace registry shape adapter.
 *
 * These tests pin the one place that knows both host record shapes: the old
 * `path` field, the DSH 0.4 `defaultEnvironmentId` + `environments.mainDirectory`
 * pair, and the two lookup methods (`findByMainDirectory` vs `resolveByPath`).
 */
import { describe, expect, it } from 'vitest'
import {
  selectWorkspaceRecord,
  workspaceDirectory,
  workspaceRecordsAt,
  type WorkspaceDirectoryRecord,
  type WorkspaceEnvironmentLookup,
} from '../src/executor/workspace-registry.ts'

function lookup(directories: Record<string, string>): WorkspaceEnvironmentLookup {
  return {
    mainDirectory(id: string): string {
      const directory = directories[id]
      if (directory === undefined) throw new Error(`unknown environment ${id}`)
      return directory
    },
  }
}

describe('workspaceDirectory', () => {
  it('uses the record path on DSH 0.2/0.3', () => {
    expect(workspaceDirectory(undefined, { path: '/srv/workspaces/conversation-a' })).toBe(
      '/srv/workspaces/conversation-a',
    )
    expect(workspaceDirectory({ environments: lookup({ 'env-1': '/elsewhere' }) }, { path: '/srv/workspaces/a' })).toBe(
      '/srv/workspaces/a',
    )
  })

  it('resolves the default environment main directory on DSH 0.4', () => {
    const registry = { environments: lookup({ 'env-1': '/srv/workspaces/conversation-a' }) }
    expect(workspaceDirectory(registry, { defaultEnvironmentId: 'env-1' })).toBe('/srv/workspaces/conversation-a')
  })

  it('returns undefined when neither shape names a directory', () => {
    expect(workspaceDirectory(undefined, {})).toBeUndefined()
    expect(workspaceDirectory({ environments: lookup({ 'env-1': '/srv/ws' }) }, {})).toBeUndefined()
    expect(workspaceDirectory(undefined, { defaultEnvironmentId: 'env-1' })).toBeUndefined()
    expect(workspaceDirectory({ environments: lookup({}) }, { defaultEnvironmentId: 'missing' })).toBeUndefined()
  })

  it('falls back to the environment when path is empty or blank', () => {
    const registry = { environments: lookup({ 'env-1': '/srv/ws' }) }
    expect(workspaceDirectory(registry, { path: '', defaultEnvironmentId: 'env-1' })).toBe('/srv/ws')
    expect(workspaceDirectory(registry, { path: '   ', defaultEnvironmentId: 'env-1' })).toBe('/srv/ws')
  })

  it('returns undefined when mainDirectory throws or returns an empty string', () => {
    const throwing: WorkspaceEnvironmentLookup = {
      mainDirectory(): string {
        throw new Error('EnvironmentUnknownError')
      },
    }
    expect(workspaceDirectory({ environments: throwing }, { defaultEnvironmentId: 'env-1' })).toBeUndefined()
    const empty = { environments: lookup({ 'env-1': '' }) }
    expect(workspaceDirectory(empty, { defaultEnvironmentId: 'env-1' })).toBeUndefined()
    const blank = { environments: lookup({ 'env-1': '   ' }) }
    expect(workspaceDirectory(blank, { defaultEnvironmentId: 'env-1' })).toBeUndefined()
  })
})

describe('workspaceRecordsAt', () => {
  const first: WorkspaceDirectoryRecord & { title: string } = { defaultEnvironmentId: 'env-1', title: 'first' }
  const second: WorkspaceDirectoryRecord & { title: string } = { defaultEnvironmentId: 'env-2', title: 'second' }

  it('uses findByMainDirectory on DSH 0.4 and returns every match in order', async () => {
    const calls: string[] = []
    const registry = {
      environments: lookup({ 'env-1': '/srv/ws', 'env-2': '/srv/ws' }),
      async findByMainDirectory(path: string) {
        calls.push(`find:${path}`)
        return [first, second]
      },
      async resolveByPath(path: string) {
        calls.push(`resolve:${path}`)
        return first
      },
    }
    const records = await workspaceRecordsAt(registry, '/srv/ws')
    expect(records).toEqual([first, second])
    expect(calls).toEqual(['find:/srv/ws'])
  })

  it('falls back to resolveByPath on DSH 0.2/0.3', async () => {
    const legacy: WorkspaceDirectoryRecord & { title: string } = { path: '/srv/ws', title: 'legacy' }
    const calls: string[] = []
    const registry = {
      async resolveByPath(path: string) {
        calls.push(path)
        return legacy
      },
    }
    expect(await workspaceRecordsAt(registry, '/srv/ws')).toEqual([legacy])
    expect(calls).toEqual(['/srv/ws'])
  })

  it('does not fall back to resolveByPath when findByMainDirectory returns an empty array', async () => {
    const calls: string[] = []
    const legacy: WorkspaceDirectoryRecord & { title: string } = { path: '/srv/ws', title: 'legacy' }
    const registry = {
      async findByMainDirectory(path: string): Promise<readonly (WorkspaceDirectoryRecord & { title: string })[]> {
        calls.push(`find:${path}`)
        return []
      },
      async resolveByPath(path: string) {
        calls.push(`resolve:${path}`)
        return legacy
      },
    }
    expect(await workspaceRecordsAt(registry, '/srv/ws')).toEqual([])
    expect(calls).toEqual(['find:/srv/ws'])
  })

  it('returns an empty array when resolveByPath finds nothing or the registry has no lookup', async () => {
    expect(
      await workspaceRecordsAt(
        {
          async resolveByPath() {
            return undefined
          },
        },
        '/srv/ws',
      ),
    ).toEqual([])
    expect(await workspaceRecordsAt({}, '/srv/ws')).toEqual([])
  })
})

describe('selectWorkspaceRecord', () => {
  const first = { title: '别的工作区' }
  const second = { title: '钉钉 · 项目群' }

  it('prefers the exact title among several records', () => {
    expect(selectWorkspaceRecord([first, second], '钉钉 · 项目群')).toBe(second)
  })

  it('keeps the first record in registry order when no title matches', () => {
    expect(selectWorkspaceRecord([first, second], '另一个标题')).toBe(first)
    expect(selectWorkspaceRecord([first, second], undefined)).toBe(first)
  })

  it('returns undefined for no records', () => {
    expect(selectWorkspaceRecord([], '钉钉 · 项目群')).toBeUndefined()
  })
})
