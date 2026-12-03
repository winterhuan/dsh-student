/** Host-owned SQLite records and explicit migration; source materials remain workspace files. */
import { Service } from '@deepseek-ai/cordis';
import { existsSync, realpathSync, mkdirSync, openSync, writeFileSync, fsyncSync, closeSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, relative, isAbsolute } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readWorkspace } from "../files/read.js";
import { readLessonFile } from "../files/lessons.js";
import { hasCourseWorkspace, validateCourseWorkspace } from "../files/course-validation.js";
import { StudentRecordStore, formalRecordPath, recordHash } from "./store.js";
const contains = (root, path) => { const rel = relative(root, path); return rel === '' || !rel.startsWith('..') && !isAbsolute(rel); };
/** One database per canonical workspace; disposal closes every connection. */
export class StudentRecords extends Service {
    stores = new Map();
    migrations = new Map();
    operations = new Map();
    stopping = false;
    lifetime;
    root;
    constructor(ctx, config = {}) {
        super(ctx, 'studentRecords');
        this.lifetime = ctx.fiber;
        const root = config.root ?? join(process.env.DSH_HOME || join(homedir(), '.dsh'), 'student-records');
        mkdirSync(root, { recursive: true, mode: 0o700 });
        this.root = realpathSync(root);
        ctx.effect(() => async () => { this.stopping = true; await Promise.allSettled([...this.operations.values(), ...this.migrations.values()]); for (const store of this.stores.values())
            store.close(); }, 'student: SQLite');
    }
    /** Serialize workspace business operations and finish admitted work before closing SQLite. */
    async run(workspace, operation) {
        if (this.stopping || this.lifetime.uid === null)
            throw new Error('Student is stopping. Continue after the Host restarts.');
        const owner = realpathSync(workspace), previous = this.operations.get(owner);
        const next = (previous ? previous.catch(() => undefined) : Promise.resolve()).then(operation);
        this.operations.set(owner, next);
        try {
            return await next;
        }
        finally {
            if (this.operations.get(owner) === next)
                this.operations.delete(owner);
        }
    }
    /** Existing stores are read without importing or creating business records. */
    current(workspace) {
        const owner = realpathSync(workspace);
        let store = this.stores.get(owner);
        const path = join(this.root, recordHash(owner), 'records.sqlite');
        if (!store && existsSync(path)) {
            store = new StudentRecordStore(path);
            this.stores.set(owner, store);
        }
        return store?.initialized ? store : undefined;
    }
    /** Reject normal learning writes when the database is inside an agent-writable root. */
    assertProtected(exec) {
        if (!exec.agent?.session.header.cwd)
            throw new Error('Open a main Student workspace.');
        const workspace = realpathSync(exec.agent.session.header.cwd);
        const policy = exec.agent.ctx.get('sandboxPolicy')?.resolve({ session: exec.agent.session });
        if (!policy || policy.mode === 'danger-full-access')
            throw new Error('Use workspace-write or read-only mode for protected Student records.');
        for (const root of [workspace, policy.workspaceRoot, ...(policy.additionalWritableRoots ?? []), tmpdir(), ...(existsSync('/tmp') ? ['/tmp'] : [])]) {
            if (contains(realpathSync(root), this.root))
                throw new Error('Student data must be outside all agent-writable directories.');
        }
        return workspace;
    }
    /** Reject legacy application writes during import or after cutover. */
    assertLegacyWrite(workspace) {
        const owner = realpathSync(workspace);
        if (this.migrations.has(owner) || this.current(owner))
            throw new Error('Student records are migrating or already stored in SQLite. Use Host operations.');
    }
    /** Back up and validate a stable legacy snapshot before the atomic SQLite switch. */
    async migrate(exec, source) {
        const workspace = this.assertProtected(exec);
        const current = this.current(workspace);
        if (current)
            return current;
        let pending = this.migrations.get(workspace);
        if (!pending) {
            pending = this.import(workspace, source, exec.signal);
            this.migrations.set(workspace, pending);
        }
        try {
            return await pending;
        }
        finally {
            if (this.migrations.get(workspace) === pending)
                this.migrations.delete(workspace);
        }
    }
    async import(workspace, source, signal) {
        const records = [];
        const directories = [];
        let size = 0;
        const visit = async (path) => {
            const info = await source.stat(path, signal);
            if (!info)
                return;
            if (info.type === 'directory') {
                const entries = await source.list(path, signal);
                directories.push({ path, members: JSON.stringify(entries) });
                for (const entry of entries) {
                    if (!entry.name || entry.name.includes('/') || entry.name === '..' || entry.name === '.')
                        throw new Error('Invalid migration directory entry.');
                    await visit(`${path}/${entry.name}`);
                }
            }
            else if (info.type === 'file') {
                const bytes = await source.read(path, signal, 12_000_000);
                size += bytes.byteLength;
                if (records.length >= 10000 || size > 134_217_728)
                    throw new Error('Migration exceeds 10000 records or 128 MiB. Archive historical terms first.');
                records.push({ path, body: new TextDecoder('utf-8', { fatal: true }).decode(bytes), version: info.version, targetKey: info.targetKey });
            }
            else
                throw new Error('Student records must be regular files or directories.');
        };
        for (const name of ['state.json', 'settings.json', 'collections.json', 'openmaic-lessons.json', 'blocks', 'worksheets', 'plans', 'archives', 'backups', 'cleanup', 'sources', 'requests', 'activity-context'])
            await visit(`.study/${name}`);
        const captured = new Map(records.map(row => [row.path, row]));
        if (!captured.has('.study/settings.json') && captured.has('.study/state.json'))
            throw new Error('Convert the legacy format-1 archive to format 2 before SQLite migration; original data is unchanged.');
        const snapshot = {
            courseRecords: true,
            stat: async (path) => { const row = captured.get(path); return row ? { type: 'file', version: row.version, targetKey: row.targetKey } : undefined; },
            list: async (path) => { const entries = new Map(); for (const row of records)
                if (row.path.startsWith(`${path}/`)) {
                    const tail = row.path.slice(path.length + 1);
                    entries.set(tail.split('/')[0], tail.includes('/') ? 'directory' : 'file');
                } ; return [...entries].map(([name, type]) => ({ name, type })); },
            read: async (path, signal, limit) => { signal.throwIfAborted(); const row = captured.get(path); if (!row || Buffer.byteLength(row.body) > limit)
                throw new Error('Missing or oversized migration record.'); return Buffer.from(row.body); },
        };
        const read = await readWorkspace(snapshot, signal, undefined, [], [], { courseOnly: true });
        const lessons = await readLessonFile(snapshot, signal);
        if (read.status !== 'missing' && !hasCourseWorkspace(read))
            throw new Error('Repair invalid learning records before migration; the original files are unchanged.');
        if (!['missing', 'valid'].includes(lessons.status) || lessons.file && read.workspace && validateCourseWorkspace(lessons.file, read.workspace).length)
            throw new Error('Repair invalid course ownership before migration.');
        for (const record of records) {
            const latest = await source.stat(record.path, signal);
            if (latest?.version !== record.version || latest.targetKey !== record.targetKey)
                throw new Error('Learning records changed during migration. Stop file edits and retry.');
        }
        for (const directory of directories)
            if (JSON.stringify(await source.list(directory.path, signal)) !== directory.members)
                throw new Error('Learning records changed during migration. Stop file edits and retry.');
        signal.throwIfAborted();
        const directory = join(this.root, recordHash(workspace));
        mkdirSync(directory, { recursive: true, mode: 0o700 });
        const backupId = randomUUID();
        const fd = openSync(join(directory, `legacy-${backupId}.json`), 'wx', 0o600);
        try {
            writeFileSync(fd, JSON.stringify({ workspace, records }));
            fsyncSync(fd);
        }
        finally {
            closeSync(fd);
        }
        const store = this.stores.get(workspace) ?? new StudentRecordStore(join(directory, 'records.sqlite'));
        this.stores.set(workspace, store);
        store.initialize(records);
        return store;
    }
    /** Validate related documents against the current snapshots before committing all changes. */
    async commit(store, source, changes, signal) {
        const snapshot = store.rows().map(({ path, revision }) => ({ path, revision }));
        const files = store.files(source);
        const prior = await readWorkspace(files, signal);
        const next = new Map(changes.map(change => [change.path, change.body]));
        const overlay = {
            courseRecords: true,
            stat: async (path, signal) => next.has(path) ? { type: 'file', version: 'candidate', targetKey: `${store.path}:${path}` } : files.stat(path, signal),
            read: async (path, signal, limit) => { const body = next.get(path); if (body === undefined)
                return files.read(path, signal, limit); if (Buffer.byteLength(body) > limit)
                throw new Error('Student record exceeds its read limit.'); return Buffer.from(body); },
            list: async (path, signal) => { const entries = await files.list(path, signal); for (const key of next.keys())
                if (key.startsWith(`${path}/`) && !key.slice(path.length + 1).includes('/') && !entries.some(entry => entry.name === key.slice(path.length + 1)))
                    entries.push({ name: key.slice(path.length + 1), type: 'file' }); return entries; },
        };
        const read = await readWorkspace(overlay, signal, prior.files.flatMap(file => file.file ? [{ path: file.path, file: file.file }] : []));
        const lessons = await readLessonFile(overlay, signal);
        if (!hasCourseWorkspace(read))
            throw new Error(`Invalid Student operation: ${JSON.stringify(read.issues.slice(0, 4))}`);
        const courseIssues = [...lessons.issues, ...(lessons.file ? validateCourseWorkspace(lessons.file, read.workspace) : [])];
        if (!['valid', 'missing'].includes(lessons.status) || courseIssues.length)
            throw new Error(`Invalid course operation: ${JSON.stringify(courseIssues.slice(0, 4))}`);
        signal.throwIfAborted();
        store.commit(changes, snapshot);
    }
    /** Create an online SQLite backup without moving or replacing the current database. */
    async backup(store) {
        const id = randomUUID();
        await store.backup(join(store.path, '..', `backup-${id}.sqlite`));
        return id;
    }
    /** Restore missing rows only; current and post-backup records always win and conflicts are reported. */
    async restore(store, source, id, signal) {
        if (!/^[a-f0-9-]{36}$/u.test(id))
            throw new Error('Use a backup identity returned by this workspace.');
        const path = join(store.path, '..', `backup-${id}.sqlite`);
        if (!existsSync(path))
            throw new Error('Student backup does not exist.');
        const backup = new StudentRecordStore(path);
        try {
            const changes = [], conflicts = [];
            for (const row of backup.rows()) {
                const current = store.read(row.path);
                if (!current && formalRecordPath(row.path))
                    changes.push({ path: row.path, body: row.body, expected: null });
                else if (current?.body !== row.body)
                    conflicts.push(row.path);
            }
            await this.backup(store);
            await this.commit(store, source, changes, signal);
            return { restored: changes.length, conflicts };
        }
        finally {
            backup.close();
        }
    }
}
//# sourceMappingURL=service.js.map