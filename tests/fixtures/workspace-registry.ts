/**
 * In-memory DSH workspace registry and session persistence doubles.
 *
 * Both app services (`ConversationSessions`, `SessionArchiveService`) are
 * written against structural ports, so these doubles satisfy the shipped
 * registry's contract without a Cordis context: path-keyed records (DSH
 * 0.2/0.3) or environment-keyed records (DSH 0.4), the registry-global archive
 * set, the archive outcomes (active / unknown / other) and the header listing
 * that finds sessions whose record was removed.
 *
 * The fake is deliberately honest about the two error *names* the services
 * branch on: DSH reports activity and absence as `WorkspaceActiveSessionError`
 * and `WorkspaceUnknownSessionError`, so the doubles keep those names instead
 * of a project-local enum the production code could not observe.
 */
import type { ArchiveWorkspaceRecord, SessionArchiveRegistryPort } from '../../src/app/session-archive.ts'
import type { SessionRecoveryRegistryPort, SessionWorkspaceRecord } from '../../src/app/session-recovery.ts'
import type { WorkspaceEnvironmentLookup } from '../../src/executor/workspace-registry.ts'

/** The error `WorkspaceRegistry.archiveSession` throws for an active session. */
export class FakeActiveSessionError extends Error {
  constructor(
    readonly sessionId: string,
    readonly activity: readonly unknown[],
  ) {
    super(`session ${sessionId} is active`)
    this.name = 'WorkspaceActiveSessionError'
  }
}

/** The error `WorkspaceRegistry.archiveSession` throws for a session it cannot find. */
export class FakeUnknownSessionError extends Error {
  constructor(readonly sessionId: string) {
    super(`session ${sessionId} is unknown`)
    this.name = 'WorkspaceUnknownSessionError'
  }
}

/** One fake registry record. */
export interface FakeWorkspaceRecord extends SessionWorkspaceRecord {
  /** DSH 0.2/0.3 directory; absent on DSH 0.4 records. */
  readonly path?: string
  /** DSH 0.4 environment whose main directory is this workspace's directory. */
  readonly defaultEnvironmentId?: string
  title: string
  /** Replace the title; the preflight must never call this. */
  setTitle(title: string): Promise<void>
  /** Sessions this record accepted through `attachSession`, in call order. */
  readonly attached: string[]
  /** When set, `attachSession` throws it instead of recording. */
  attachError: Error | undefined
  /** How many times `setTitle` was called; a preflight must never call it. */
  setTitleCalls: number
}

function makeRecord(fields: { path?: string; defaultEnvironmentId?: string }, title: string): FakeWorkspaceRecord {
  const record: FakeWorkspaceRecord = {
    ...(fields.path === undefined ? {} : { path: fields.path }),
    ...(fields.defaultEnvironmentId === undefined ? {} : { defaultEnvironmentId: fields.defaultEnvironmentId }),
    title,
    attached: [],
    attachError: undefined,
    setTitleCalls: 0,
    async attachSession(sessionId: string): Promise<void> {
      if (record.attachError !== undefined) throw record.attachError
      record.attached.push(sessionId)
    },
    async setTitle(next: string): Promise<void> {
      record.setTitleCalls += 1
      record.title = next
    },
  }
  return record
}

/** Options of the fake registry. */
export interface FakeWorkspaceRegistryOptions {
  /**
   * Expose the DSH 0.4 `findByMainDirectory` lookup. The default legacy fake
   * exposes only `resolveByPath`, matching the 0.2/0.3 registry shape.
   */
  readonly multiDirectory?: boolean
  /** Expose the DSH 0.4 `resolveBySession` lookup; disable to model a 0.2/0.3 registry. */
  readonly ownerLookup?: boolean
}

/** In-memory `ctx.workspaceRegistry` for the recovery and archive services. */
export class FakeWorkspaceRegistry implements SessionRecoveryRegistryPort, SessionArchiveRegistryPort {
  /** Records by path (old records) or `environment:<id>` (0.4 records). */
  readonly records = new Map<string, FakeWorkspaceRecord>()
  /** Session ids in the registry-global archive set, in archive order. */
  readonly archived = new Set<string>()
  /** Every `archiveSession` call, in order, including calls that threw. */
  readonly archiveCalls: Array<{ sessionId: string; stopActivity: boolean | undefined }> = []
  readonly createCalls: Array<{ path: string; title: string | undefined }> = []
  readonly resolveCalls: string[] = []
  readonly findCalls: string[] = []
  readonly ownerCalls: string[] = []
  /** How many times `list()` was called. */
  listCalls = 0
  /** Sessions the fake treats as existing; only consulted when `strictUnknown` is on. */
  readonly known = new Set<string>()
  /** Active sessions and the activity list the host would report. */
  readonly active = new Map<string, readonly unknown[]>()
  /** Per-session archive failures, thrown as-is. */
  readonly failures = new Map<string, Error>()
  /** When true, archiving an id outside `known` reports `WorkspaceUnknownSessionError`. */
  strictUnknown = false
  /** When set, `list` throws it. */
  listError: Error | undefined
  /** When set, every record created afterwards refuses `attachSession` with it. */
  attachErrorForNew: Error | undefined
  /** Paths whose lookup throws, to exercise a failing registry. */
  readonly resolveErrors = new Map<string, Error>()
  /** When set, `resolveBySession` throws it. */
  ownerQueryError: Error | undefined
  /** Per-session errors `resolveBySession` throws. */
  readonly ownerErrors = new Map<string, Error>()
  /** DSH 0.4 lookup; only defined in multi-directory mode. */
  readonly findByMainDirectory?: (path: string) => Promise<readonly FakeWorkspaceRecord[]>
  /** DSH 0.4 owner lookup; absent when `ownerLookup: false`. */
  readonly resolveBySession?: (sessionId: string) => FakeWorkspaceRecord | undefined
  /** DSH 0.4 environment lookup; old records keep their `path` and never consult it. */
  readonly environments: WorkspaceEnvironmentLookup
  /** Main directories of environments created by `seedEnvironment`. */
  private readonly environmentDirectories = new Map<string, string>()
  /** Session ids each record accounts; keyed by record so two workspaces may share a directory. */
  private readonly sessions = new Map<FakeWorkspaceRecord, Set<string>>()
  /** Owner relations that are visible to `resolveBySession` but not in `list()` sessionIds. */
  private readonly ownerOverrides = new Map<string, FakeWorkspaceRecord>()

  constructor(options: FakeWorkspaceRegistryOptions = {}) {
    this.environments = {
      mainDirectory: (id: string): string => {
        const directory = this.environmentDirectories.get(id)
        if (directory === undefined) throw new Error(`unknown environment ${id}`)
        return directory
      },
    }
    if (options.multiDirectory === true) {
      this.findByMainDirectory = async (path: string): Promise<readonly FakeWorkspaceRecord[]> => {
        this.findCalls.push(path)
        const error = this.resolveErrors.get(path)
        if (error !== undefined) throw error
        return [...this.records.values()].filter((record) => this.directoryOf(record) === path)
      }
    }
    if (options.ownerLookup !== false) {
      this.resolveBySession = (sessionId: string): FakeWorkspaceRecord | undefined => {
        this.ownerCalls.push(sessionId)
        const error = this.ownerQueryError ?? this.ownerErrors.get(sessionId)
        if (error !== undefined) throw error
        const explicit = this.ownerOverrides.get(sessionId)
        if (explicit !== undefined) return explicit
        for (const record of this.records.values()) {
          if ((this.sessions.get(record) ?? new Set<string>()).has(sessionId)) return record
        }
        return undefined
      }
    }
  }

  /** Create one old-shape (DSH 0.2/0.3) record that owns `sessionIds`. */
  seed(path: string, title: string, sessionIds: readonly string[] = []): FakeWorkspaceRecord {
    const record = makeRecord({ path }, title)
    this.records.set(path, record)
    for (const sessionId of sessionIds) this.account(record, sessionId)
    return record
  }

  /**
   * Create one DSH 0.4 record without `path`: its directory comes from the
   * environment lookup. Two environments may share a directory.
   */
  seedEnvironment(
    environmentId: string,
    directory: string,
    title: string,
    sessionIds: readonly string[] = [],
  ): FakeWorkspaceRecord {
    this.environmentDirectories.set(environmentId, directory)
    const record = makeRecord({ defaultEnvironmentId: environmentId }, title)
    this.records.set(`environment:${environmentId}`, record)
    for (const sessionId of sessionIds) this.account(record, sessionId)
    return record
  }

  /** Create a record whose directory cannot be resolved (no path, no environment). */
  seedUnresolved(title: string, sessionIds: readonly string[] = []): FakeWorkspaceRecord {
    const record = makeRecord({}, title)
    this.records.set(`unresolved:${String(this.records.size)}`, record)
    for (const sessionId of sessionIds) this.account(record, sessionId)
    return record
  }

  /** Account one session to an old-shape record path (and treat it as an existing session). */
  own(path: string, sessionId: string): void {
    const record = this.records.get(path)
    if (record === undefined) return
    this.account(record, sessionId)
  }

  /**
   * Make `record` the owner of `sessionId` without listing the session in the
   * record's `sessionIds`. Models a DSH 0.4 session whose owner is known from
   * the persistence ledger while `list()` does not enumerate it.
   */
  ownForOwnerLookup(record: FakeWorkspaceRecord, sessionId: string): void {
    this.known.add(sessionId)
    this.ownerOverrides.set(sessionId, record)
  }

  private account(record: FakeWorkspaceRecord, sessionId: string): void {
    this.known.add(sessionId)
    const current = this.sessions.get(record) ?? new Set<string>()
    current.add(sessionId)
    this.sessions.set(record, current)
  }

  private directoryOf(record: FakeWorkspaceRecord): string | undefined {
    if (record.path !== undefined) return record.path
    const id = record.defaultEnvironmentId
    if (id === undefined) return undefined
    return this.environmentDirectories.get(id)
  }

  get archivedSessionIds(): readonly string[] {
    return [...this.archived]
  }

  list(): readonly ArchiveWorkspaceRecord[] {
    this.listCalls += 1
    if (this.listError !== undefined) throw this.listError
    return [...this.records.values()].map((record) => ({
      ...(record.path === undefined ? {} : { path: record.path }),
      ...(record.defaultEnvironmentId === undefined ? {} : { defaultEnvironmentId: record.defaultEnvironmentId }),
      sessionIds: [...(this.sessions.get(record) ?? [])],
    }))
  }

  async resolveByPath(path: string): Promise<FakeWorkspaceRecord | undefined> {
    this.resolveCalls.push(path)
    const error = this.resolveErrors.get(path)
    if (error !== undefined) throw error
    const direct = this.records.get(path)
    if (direct !== undefined) return direct
    return [...this.records.values()].find((record) => this.directoryOf(record) === path)
  }

  async create(path: string, title?: string): Promise<FakeWorkspaceRecord> {
    this.createCalls.push({ path, title })
    const existing =
      this.records.get(path) ?? [...this.records.values()].find((record) => this.directoryOf(record) === path)
    if (existing !== undefined) return existing
    const record = makeRecord({ path }, title ?? path)
    record.attachError = this.attachErrorForNew
    this.records.set(path, record)
    return record
  }

  async archiveSession(sessionId: string, options?: { readonly stopActivity?: boolean }): Promise<void> {
    this.archiveCalls.push({ sessionId, stopActivity: options?.stopActivity })
    if (this.archived.has(sessionId)) return
    const failure = this.failures.get(sessionId)
    if (failure !== undefined) throw failure
    const activity = this.active.get(sessionId)
    if (activity !== undefined) throw new FakeActiveSessionError(sessionId, activity)
    if (this.strictUnknown && !this.known.has(sessionId)) throw new FakeUnknownSessionError(sessionId)
    this.archived.add(sessionId)
  }
}

/** One stored session header. */
export interface FakeStoredSession {
  readonly header: { readonly id: string; readonly cwd?: string }
}

/** In-memory `ctx.sessionPersistence` listing. */
export class FakeSessionPersistence {
  snapshots: FakeStoredSession[] = []
  listCalls = 0
  error: Error | undefined
  /**
   * Sessions this listing knows are also known to the registry in production.
   * A harness wires it to the fake registry's `known` set so a session found
   * through its stored header can be archived instead of reported unknown.
   */
  known: Set<string> | undefined

  async list(): Promise<readonly FakeStoredSession[]> {
    this.listCalls += 1
    if (this.error !== undefined) throw this.error
    return this.snapshots
  }

  /** Record one stored session header. */
  add(id: string, cwd?: string): void {
    this.snapshots.push({ header: cwd === undefined ? { id } : { id, cwd } })
    this.known?.add(id)
  }
}
