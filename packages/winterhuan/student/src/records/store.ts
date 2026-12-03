/** SQLite owns formal records; workspace files remain source material and legacy backups. */
import { DatabaseSync, backup } from 'node:sqlite'
import { chmodSync, lstatSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { FsVersion, FsTargetKey } from '@deepseek-ai/dsh-fs'
import type { StudyFiles } from '../files/read.ts'

const rowSchema = z.object({ path: z.string(), body: z.string(), revision: z.number() })
type Row = z.infer<typeof rowSchema>
/** Exact expected versions make multi-record updates atomic across Host requests. */
export interface RecordChange { path: string; body: string; expected: string | null }
/** Formal documents retain their existing validated schemas inside one transactional store. */
export class StudentRecordStore {
  private readonly db: DatabaseSync
  constructor(readonly path: string) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    try { if (lstatSync(path).isSymbolicLink()) throw new Error('Student database must not be a symbolic link.') } catch (error) { if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT')) throw error }
    this.db = new DatabaseSync(path)
    chmodSync(path, 0o600)
    try {
      this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;')
      const version = this.db.prepare('PRAGMA user_version').get()?.user_version
      if (version !== 0 && version !== 1) throw new Error('This Student database requires a newer plugin.')
      this.db.exec('CREATE TABLE IF NOT EXISTS records(path TEXT PRIMARY KEY, body TEXT NOT NULL, revision INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL); PRAGMA user_version=1;')
    } catch (error) { this.db.close(); throw error }
  }
  /** Close this Host-owned database after its work has stopped. */
  close(): void { this.db.close() }
  /** A completed import is the sole switch from workspace records to SQLite. */
  get initialized(): boolean { return this.db.prepare("SELECT value FROM metadata WHERE key='initialized'").get()?.value === '1' }
  /** Read one original document with its compare-and-swap revision. */
  read(path: string): Row | undefined {
    const row = this.db.prepare('SELECT path, body, revision FROM records WHERE path=?').get(path)
    return row ? rowSchema.parse(row) : undefined
  }
  /** Read a bounded collection in stable path order. */
  rows(prefix = '.study/'): Row[] {
    return this.db.prepare('SELECT path, body, revision FROM records WHERE substr(path,1,?)=? ORDER BY path').all(prefix.length, prefix).map(row => rowSchema.parse(row))
  }
  /** Validate all versions before committing any related record. */
  commit(changes: readonly RecordChange[], snapshot?: readonly { path: string; revision: number }[]): void {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      if (snapshot && JSON.stringify(this.rows().map(({ path, revision }) => ({ path, revision }))) !== JSON.stringify(snapshot)) throw new Error('Student records changed during validation. Retry the original operation.')
      const paths = new Set<string>()
      for (const change of changes) {
        if (!formalRecordPath(change.path) || change.path.split('/').some(part => part === '..' || part === '.')) throw new Error('Invalid Student record path.')
        if (Buffer.byteLength(change.body) > 8_388_608) throw new Error('Student record exceeds 8 MiB.')
        if (paths.has(change.path)) throw new Error('A record can change only once per transaction.')
        paths.add(change.path)
        const current = this.read(change.path)
        if ((current ? String(current.revision) : null) !== change.expected) throw new Error('Student records changed. Read the current activity before continuing.')
      }
      const write = this.db.prepare('INSERT INTO records(path,body,revision) VALUES(?,?,1) ON CONFLICT(path) DO UPDATE SET body=excluded.body, revision=records.revision+1')
      for (const change of changes) write.run(change.path, change.body)
      this.db.exec('COMMIT')
    } catch (error) { this.db.exec('ROLLBACK'); throw error }
  }
  /** Import once, including original bytes, before any learning writes are admitted. */
  initialize(records: readonly { path: string; body: string }[]): void {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      if (!this.initialized) {
        const insert = this.db.prepare('INSERT INTO records(path,body,revision) VALUES(?,?,1)')
        for (const record of records) insert.run(record.path, record.body)
        this.db.prepare("INSERT INTO metadata(key,value) VALUES('initialized','1')").run()
      }
      this.db.exec('COMMIT')
    } catch (error) { this.db.exec('ROLLBACK'); throw error }
  }
  /** SQLite's online backup includes a consistent committed snapshot, including WAL writes. */
  async backup(destination: string): Promise<void> { await backup(this.db, destination) }
  /** Reuse existing readers while keeping formal documents outside agent-writable paths. */
  files(source: StudyFiles): StudyFiles {
    const { cache: _cache, remove: _remove, ...uncached } = source
    const version = (row: Row) => String(row.revision) as FsVersion
    return {
      ...uncached,
      courseRecords: true,
      stat: async (path, signal) => {
        signal.throwIfAborted()
        if (!formalRecordPath(path)) return source.stat(path, signal)
        const row = this.read(path)
        return row ? { type: 'file', size: Buffer.byteLength(row.body), targetKey: `${this.path}:${path}` as FsTargetKey, version: version(row) } : undefined
      },
      list: async (path, signal) => {
        signal.throwIfAborted()
        if (!formalRecordPath(`${path}/`)) return source.list(path, signal)
        const entries = new Map<string, 'file' | 'directory'>()
        for (const row of this.rows(`${path}/`)) { const tail = row.path.slice(path.length + 1); entries.set(tail.split('/')[0]!, tail.includes('/') ? 'directory' : 'file') }
        return [...entries].map(([name, type]) => ({ name, type }))
      },
      read: async (path, signal, limit) => {
        signal.throwIfAborted()
        if (!formalRecordPath(path)) return source.read(path, signal, limit)
        const row = this.read(path)
        if (!row || Buffer.byteLength(row.body) > limit) throw new Error('The Student record is missing or exceeds its read limit.')
        return Buffer.from(row.body)
      },
      write: async (path, body, intent, signal) => {
        signal.throwIfAborted()
        if (!formalRecordPath(path)) { if (!source.write) throw new Error('Workspace writes are unavailable.'); return source.write(path, body, intent, signal) }
        const expected = 'version' in intent ? String(intent.version) : null
        this.commit([{ path, body, expected }])
        return version(this.read(path)!)
      },
    }
  }
}

/** Stable source identity for immutable material snapshots. */
export function recordHash(body: string): string { return createHash('sha256').update(body).digest('hex') }

/** Documents owned by Student; textbooks and generated media stay in the workspace. */
export function formalRecordPath(path: string): boolean {
  return /^\.study\/(?:state\.json|settings\.json|collections\.json|openmaic-lessons\.json|(?:blocks|worksheets|plans|archives|sources|requests|activity-context|backups|cleanup)\/.*)$/u.test(path)
}
