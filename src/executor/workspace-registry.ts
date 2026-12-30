/**
 * DSH workspace registry shape adapter.
 *
 * This is a pure module: it imports neither Node built-ins nor DSH runtime
 * packages, so the executor and the app layer can both share it. The app
 * layer already reuses pure executor helpers such as `executor/workspace.ts`;
 * keeping this adapter under `executor` avoids an executor -> app dependency.
 *
 * The host moved workspace directories between releases:
 *
 * - DSH 0.2/0.3 puts a `path` directly on each workspace record and resolves
 *   records by that path with `resolveByPath`.
 * - DSH 0.4 removes `path` from the Host workspace record: a record names a
 *   `defaultEnvironmentId`, the registry exposes `environments.mainDirectory(id)`
 *   and `findByMainDirectory(path)`, and several workspaces may start in the
 *   same directory.
 *
 * Every app service reads workspace directories through this module so the
 * release shapes stay in one place instead of spreading version checks across
 * the executor, recovery and archive owners. A record with a non-empty `path`
 * keeps the old behavior; otherwise its default environment's main directory
 * is used. A missing environment, a throwing lookup and an empty directory all
 * resolve to `undefined`, which callers treat as "this record has no directory
 * I can compare".
 */

/** The directory-bearing fields of a DSH workspace record across host releases. */
export interface WorkspaceDirectoryRecord {
  /** DSH 0.2/0.3: the workspace directory stored on the record itself. */
  readonly path?: string
  /** DSH 0.4: the environment whose main directory is this workspace's directory. */
  readonly defaultEnvironmentId?: string
}

/** The subset of `ctx.workspaceRegistry.environments` this adapter reads. */
export interface WorkspaceEnvironmentLookup {
  /** Main directory of one environment; DSH throws for an unknown id. */
  mainDirectory(id: string): string
}

/** A registry that may expose the 0.4 environment lookup. */
export interface WorkspaceEnvironmentRegistry {
  readonly environments?: WorkspaceEnvironmentLookup
}

/** A workspace record that also carries a display title. */
export interface WorkspaceTitledRecord extends WorkspaceDirectoryRecord {
  readonly title: string
}

/**
 * The directory-lookup surface of `ctx.workspaceRegistry` this adapter needs.
 *
 * Both lookups are optional so a host of either shape (and a minimal test
 * double) satisfies the port: 0.4 exposes `findByMainDirectory`, 0.2/0.3 expose
 * `resolveByPath`. Method syntax keeps the host's branded arguments bivariant.
 */
export interface WorkspaceRecordsQuery<T extends WorkspaceDirectoryRecord> extends WorkspaceEnvironmentRegistry {
  findByMainDirectory?(path: string): Promise<readonly T[]> | readonly T[]
  resolveByPath?(path: string): Promise<T | undefined>
}

/**
 * The directory one workspace record names, or `undefined` when it cannot be
 * resolved.
 *
 * A non-empty `path` wins (old hosts keep their behavior even if they also
 * expose an environment lookup). Otherwise `defaultEnvironmentId` is resolved
 * through `registry.environments.mainDirectory`; a missing registry, missing
 * environment, thrown lookup or empty string yields `undefined` instead of
 * failing a caller that can skip this record.
 */
export function workspaceDirectory(
  registry: { readonly environments?: WorkspaceEnvironmentLookup } | undefined,
  workspace: WorkspaceDirectoryRecord,
): string | undefined {
  if (typeof workspace.path === 'string' && workspace.path.trim().length > 0) return workspace.path
  const id = workspace.defaultEnvironmentId
  if (typeof id !== 'string' || id.trim().length === 0) return undefined
  try {
    const directory = registry?.environments?.mainDirectory(id)
    return typeof directory === 'string' && directory.trim().length > 0 ? directory : undefined
  } catch {
    return undefined
  }
}

/**
 * Every workspace record that starts in `path`, in registry order.
 *
 * DSH 0.4 exposes `findByMainDirectory` because several workspaces may share
 * one directory; when it exists it is the only correct query. Old hosts fall
 * back to `resolveByPath`, which yields at most one record. A registry with
 * neither lookup matches nothing rather than throwing.
 */
export async function workspaceRecordsAt<T extends WorkspaceDirectoryRecord>(
  registry: WorkspaceRecordsQuery<T>,
  path: string,
): Promise<readonly T[]> {
  if (typeof registry.findByMainDirectory === 'function') {
    const records = await registry.findByMainDirectory(path)
    return Array.isArray(records) ? records : []
  }
  if (typeof registry.resolveByPath === 'function') {
    const record = await registry.resolveByPath(path)
    return record === undefined ? [] : [record]
  }
  return []
}

/**
 * Pick the record to reuse from several workspaces sharing one directory.
 *
 * The record whose title already equals `preferredTitle` wins; otherwise the
 * first record in registry order is kept. The caller never renames the record:
 * this only chooses which existing workspace a conversation joins.
 */
export function selectWorkspaceRecord<T extends WorkspaceTitledRecord>(
  records: readonly T[],
  preferredTitle: string | undefined,
): T | undefined {
  const first = records[0]
  if (first === undefined) return undefined
  if (preferredTitle === undefined) return first
  return records.find((record) => record.title === preferredTitle) ?? first
}
