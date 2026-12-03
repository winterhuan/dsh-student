/** Host-owned relational records; source materials remain workspace files. */
import { Service, type Context } from '@deepseek-ai/cordis'
import { existsSync, realpathSync, mkdirSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, relative, isAbsolute, dirname } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { z } from 'zod'
import { materialBytes } from './textbooks.ts'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'
import type { StudyFiles } from '../files/read.ts'
import { readWorkspace } from '../files/read.ts'
import { readLessonFile } from '../files/lessons.ts'
import { hasCourseWorkspace, validateCourseWorkspace } from '../files/course-validation.ts'
import { StudentRecordStore, recordHash, type RecordChange } from './store.ts'

type Execution = Pick<ToolExecution, 'agent' | 'signal'>
declare module '@deepseek-ai/cordis' { interface Context { /** Protected transactional learning records. */ studentRecords: StudentRecords } }
const contains = (root: string, path: string) => { const rel = relative(root, path); return rel === '' || !rel.startsWith('..') && !isAbsolute(rel) }
/** One database per canonical workspace; disposal closes every connection. */
export class StudentRecords extends Service {
  private readonly stores = new Map<string, StudentRecordStore>()
  private readonly operations = new Map<string, Promise<unknown>>()
  private stopping = false
  private readonly lifetime: Context['fiber']
  readonly root: string
  constructor(ctx: Context, config: { root?: string } = {}) {
    super(ctx, 'studentRecords')
    this.lifetime = ctx.fiber
    const root = config.root ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'student-records')
    mkdirSync(root, { recursive: true, mode: 0o700 })
    this.root = realpathSync(root)
    ctx.effect(() => async () => { this.stopping = true; await Promise.allSettled([...this.operations.values()]); for (const store of this.stores.values()) store.close() }, 'student: SQLite')
  }
  /** Serialize workspace business operations and finish admitted work before closing SQLite. */
  async run<T>(workspace: string, operation: () => Promise<T>): Promise<T> {
    if (this.stopping || this.lifetime.uid === null) throw new Error('Student is stopping. Continue after the Host restarts.')
    const owner = realpathSync(workspace), previous = this.operations.get(owner)
    const next = (previous ? previous.catch(() => undefined) : Promise.resolve()).then(operation)
    this.operations.set(owner, next)
    try { return await next } finally { if (this.operations.get(owner) === next) this.operations.delete(owner) }
  }
  /** Existing stores are read without importing or creating business records. */
  current(workspace: string): StudentRecordStore {
    const owner = realpathSync(workspace)
    let store = this.stores.get(owner)
    const path = join(this.root, recordHash(owner), 'records.sqlite')
    if (!store) { store = new StudentRecordStore(path, owner); this.stores.set(owner, store) }
    return store
  }
  /** Reject normal learning writes when the database is inside an agent-writable root. */
  assertProtected(exec: Execution): string {
    if (!exec.agent?.session.header.cwd) throw new Error('Open a main Student workspace.')
    const workspace = realpathSync(exec.agent.session.header.cwd)
    const policy = exec.agent.ctx.get('sandboxPolicy')?.resolve({ session: exec.agent.session })
    if (!policy || policy.mode === 'danger-full-access') throw new Error('Use workspace-write or read-only mode for protected Student records.')
    for (const root of [workspace, policy.workspaceRoot, ...(policy.additionalWritableRoots ?? []), tmpdir(), ...(existsSync('/tmp') ? ['/tmp'] : [])]) {
      if (contains(realpathSync(root), this.root)) throw new Error('Student data must be outside all agent-writable directories.')
    }
    return workspace
  }
  /** Application records are written only through the protected Host. */
  assertLegacyWrite(_workspace: string): never { throw new Error('Use Student Host operations to save records.') }
  /** Create a fresh schema without importing workspace JSON or prior databases. */
  ensure(exec: Execution): StudentRecordStore { return this.current(this.assertProtected(exec)) }
  /** Validate related documents against the current snapshots before committing all changes. */
  async commit(store: StudentRecordStore, source: StudyFiles, changes: readonly RecordChange[], signal: AbortSignal): Promise<void> {
    if (changes.every(change => change.path.startsWith('.study/textbooks/'))) { signal.throwIfAborted(); store.commit(changes); return }
    if (changes.length === 1 && changes[0]!.path === '.study/settings.json') { signal.throwIfAborted(); store.commit(changes); return }
    const snapshot = store.rows().map(({ path, revision }) => ({ path, revision }))
    const files = store.files(source)
    const prior = await readWorkspace(files, signal)
    const next = new Map(changes.map(change => [change.path, change.body]))
    const overlay: StudyFiles = {
      courseRecords: true,
      stat: async (path, signal) => next.has(path) ? { type: 'file', version: 'candidate' as import('@deepseek-ai/dsh-fs').FsVersion, targetKey: `${store.path}:${path}` as import('@deepseek-ai/dsh-fs').FsTargetKey } : files.stat(path, signal),
      read: async (path, signal, limit) => { const body = next.get(path); if (body === undefined) return files.read(path, signal, limit); if (Buffer.byteLength(body) > limit) throw new Error('Student record exceeds its read limit.'); return Buffer.from(body) },
      list: async (path, signal) => { const entries = await files.list(path, signal); for (const key of next.keys()) if (key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes('/') && !entries.some(entry => entry.name === key.slice(path.length + 1))) entries.push({ name: key.slice(path.length + 1), type: 'file' }); return entries },
    }
    const read = await readWorkspace(overlay, signal, prior.files.flatMap(file => file.file ? [{ path: file.path, file: file.file }] : []))
    const lessons = await readLessonFile(overlay, signal)
    if (!hasCourseWorkspace(read)) throw new Error(`Invalid Student operation: ${JSON.stringify(read.issues.slice(0, 4))}`)
    const courseIssues = [...lessons.issues, ...(lessons.file ? validateCourseWorkspace(lessons.file, read.workspace) : [])]
    if (!['valid', 'missing'].includes(lessons.status) || courseIssues.length) throw new Error(`Invalid course operation: ${JSON.stringify(courseIssues.slice(0, 4))}`)
    signal.throwIfAborted()
    store.commit(changes, snapshot)
  }
  /** Back up the database and every registered material; publish the manifest last. */
  async backup(store: StudentRecordStore): Promise<string> {
    const id = randomUUID(), directory = join(store.path, '..', 'backups', id)
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    const before = JSON.stringify(store.rows())
    await store.backup(join(directory, 'records.sqlite'))
    const snapshot = new StudentRecordStore(join(directory, 'records.sqlite'), store.workspace)
    try {
      const files = snapshot.materialFiles()
      for (const file of files) {
        const bytes = materialBytes(store.workspace, file.path)
        if (bytes.length !== file.size || createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw new Error('Material changed during backup; retry.')
        const destination = join(directory, 'workspace', file.path)
        mkdirSync(dirname(destination), { recursive: true, mode: 0o700 })
        writeFileSync(destination, bytes, { flag: 'wx', mode: 0o600 })
      }
      if (JSON.stringify(store.rows()) !== before) throw new Error('Student records changed during backup; retry.')
      writeFileSync(join(directory, 'manifest.json'), JSON.stringify({ format: 2, files }), { flag: 'wx', mode: 0o600 })
      return id
    } finally { snapshot.close() }
  }
  /** Restore into a separate workspace so an older backup cannot replace newer answers. */
  async restore(store: StudentRecordStore, _source: StudyFiles, id: string, signal: AbortSignal): Promise<{ restored: number; workspace: string }> {
    if (!/^[a-f0-9-]{36}$/u.test(id)) throw new Error('Use a backup identity returned by this workspace.')
    const directory = join(store.path, '..', 'backups', id)
    const manifest = z.object({ format: z.literal(2), files: z.array(z.object({ path: z.string(), sha256: z.string(), size: z.number() })) }).parse(JSON.parse(readFileSync(join(directory, 'manifest.json'), 'utf8')))
    const workspace = join(dirname(store.workspace), 'student-restored-' + randomUUID())
    mkdirSync(workspace, { mode: 0o700 })
    for (const file of manifest.files) {
      signal.throwIfAborted()
      const bytes = materialBytes(join(directory, 'workspace'), file.path)
      if (bytes.length !== file.size || createHash('sha256').update(bytes).digest('hex') !== file.sha256) throw new Error('Backup material failed integrity verification.')
      const target = join(workspace, file.path)
      mkdirSync(dirname(target), { recursive: true, mode: 0o700 })
      writeFileSync(target, bytes, { flag: 'wx', mode: 0o600 })
    }
    const database = join(this.root, recordHash(realpathSync(workspace)), 'records.sqlite')
    mkdirSync(dirname(database), { recursive: true, mode: 0o700 })
    copyFileSync(join(directory, 'records.sqlite'), database)
    const restored = this.current(workspace)
    restored.verifyIntegrity()
    return { restored: restored.rows().length, workspace }
  }
}
