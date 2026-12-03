import { dn as StudyReadCache } from "./read-B_eiJpyI.js";
import { createHash } from "node:crypto";
import { z } from "zod";
import { DatabaseSync, backup } from "node:sqlite";
import { chmodSync, lstatSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Service } from "@deepseek-ai/cordis";
//#region lib/types/records/store.js
/** SQLite owns formal records; workspace files remain source material and legacy backups. */
const rowSchema = z.object({
	path: z.string(),
	body: z.string(),
	revision: z.number()
});
/** Formal documents retain their existing validated schemas inside one transactional store. */
var StudentRecordStore = class {
	path;
	db;
	constructor(path) {
		this.path = path;
		mkdirSync(dirname(path), {
			recursive: true,
			mode: 448
		});
		try {
			if (lstatSync(path).isSymbolicLink()) throw new Error("Student database must not be a symbolic link.");
		} catch (error) {
			if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
		}
		this.db = new DatabaseSync(path);
		chmodSync(path, 384);
		try {
			this.db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
			const version = this.db.prepare("PRAGMA user_version").get()?.user_version;
			if (version !== 0 && version !== 1) throw new Error("This Student database requires a newer plugin.");
			this.db.exec("CREATE TABLE IF NOT EXISTS records(path TEXT PRIMARY KEY, body TEXT NOT NULL, revision INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY, value TEXT NOT NULL); PRAGMA user_version=1;");
		} catch (error) {
			this.db.close();
			throw error;
		}
	}
	/** Close this Host-owned database after its work has stopped. */
	close() {
		this.db.close();
	}
	/** A completed import is the sole switch from workspace records to SQLite. */
	get initialized() {
		return this.db.prepare("SELECT value FROM metadata WHERE key='initialized'").get()?.value === "1";
	}
	/** Read one original document with its compare-and-swap revision. */
	read(path) {
		const row = this.db.prepare("SELECT path, body, revision FROM records WHERE path=?").get(path);
		return row ? rowSchema.parse(row) : void 0;
	}
	/** Read a bounded collection in stable path order. */
	rows(prefix = ".study/") {
		return this.db.prepare("SELECT path, body, revision FROM records WHERE substr(path,1,?)=? ORDER BY path").all(prefix.length, prefix).map((row) => rowSchema.parse(row));
	}
	/** Validate all versions before committing any related record. */
	commit(changes, snapshot) {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			if (snapshot && JSON.stringify(this.rows().map(({ path, revision }) => ({
				path,
				revision
			}))) !== JSON.stringify(snapshot)) throw new Error("Student records changed during validation. Retry the original operation.");
			const paths = /* @__PURE__ */ new Set();
			for (const change of changes) {
				if (!formalRecordPath(change.path) || change.path.split("/").some((part) => part === ".." || part === ".")) throw new Error("Invalid Student record path.");
				if (Buffer.byteLength(change.body) > 8388608) throw new Error("Student record exceeds 8 MiB.");
				if (paths.has(change.path)) throw new Error("A record can change only once per transaction.");
				paths.add(change.path);
				const current = this.read(change.path);
				if ((current ? String(current.revision) : null) !== change.expected) throw new Error("Student records changed. Read the current activity before continuing.");
			}
			const write = this.db.prepare("INSERT INTO records(path,body,revision) VALUES(?,?,1) ON CONFLICT(path) DO UPDATE SET body=excluded.body, revision=records.revision+1");
			for (const change of changes) write.run(change.path, change.body);
			this.db.exec("COMMIT");
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	/** Import once, including original bytes, before any learning writes are admitted. */
	initialize(records) {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			if (!this.initialized) {
				const insert = this.db.prepare("INSERT INTO records(path,body,revision) VALUES(?,?,1)");
				for (const record of records) insert.run(record.path, record.body);
				this.db.prepare("INSERT INTO metadata(key,value) VALUES('initialized','1')").run();
			}
			this.db.exec("COMMIT");
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	/** SQLite's online backup includes a consistent committed snapshot, including WAL writes. */
	async backup(destination) {
		await backup(this.db, destination);
	}
	/** Reuse existing readers while keeping formal documents outside agent-writable paths. */
	files(source) {
		const { cache: _cache, remove: _remove, ...uncached } = source;
		const version = (row) => String(row.revision);
		return {
			...uncached,
			courseRecords: true,
			stat: async (path, signal) => {
				signal.throwIfAborted();
				if (!formalRecordPath(path)) return source.stat(path, signal);
				const row = this.read(path);
				return row ? {
					type: "file",
					size: Buffer.byteLength(row.body),
					targetKey: `${this.path}:${path}`,
					version: version(row)
				} : void 0;
			},
			list: async (path, signal) => {
				signal.throwIfAborted();
				if (!formalRecordPath(`${path}/`)) return source.list(path, signal);
				const entries = /* @__PURE__ */ new Map();
				for (const row of this.rows(`${path}/`)) {
					const tail = row.path.slice(path.length + 1);
					entries.set(tail.split("/")[0], tail.includes("/") ? "directory" : "file");
				}
				return [...entries].map(([name, type]) => ({
					name,
					type
				}));
			},
			read: async (path, signal, limit) => {
				signal.throwIfAborted();
				if (!formalRecordPath(path)) return source.read(path, signal, limit);
				const row = this.read(path);
				if (!row || Buffer.byteLength(row.body) > limit) throw new Error("The Student record is missing or exceeds its read limit.");
				return Buffer.from(row.body);
			},
			write: async (path, body, intent, signal) => {
				signal.throwIfAborted();
				if (!formalRecordPath(path)) {
					if (!source.write) throw new Error("Workspace writes are unavailable.");
					return source.write(path, body, intent, signal);
				}
				const expected = "version" in intent ? String(intent.version) : null;
				this.commit([{
					path,
					body,
					expected
				}]);
				return version(this.read(path));
			}
		};
	}
};
/** Stable source identity for immutable material snapshots. */
function recordHash(body) {
	return createHash("sha256").update(body).digest("hex");
}
/** Documents owned by Student; textbooks and generated media stay in the workspace. */
function formalRecordPath(path) {
	return /^\.study\/(?:state\.json|settings\.json|collections\.json|openmaic-lessons\.json|(?:blocks|worksheets|plans|archives|sources|requests|activity-context|backups|cleanup)\/.*)$/u.test(path);
}
//#endregion
//#region lib/types/files/backup-retention.js
/** Host-lifetime serialization keeps independently observed backup versions within shared bounds. */
/** Serializes retention and waits for all owned operations during Host teardown. */
var StudyBackupRetention = class extends Service {
	tails = /* @__PURE__ */ new Map();
	lifetime = new AbortController();
	/** @param ctx - Host context whose lifetime owns all backup operations. */
	constructor(ctx) {
		super(ctx, "studentBackups");
		ctx.effect(() => async () => {
			this.lifetime.abort();
			await Promise.all(this.tails.values());
		}, "student: backup retention");
	}
	async run(identity, operation, signal) {
		this.lifetime.signal.throwIfAborted();
		const combined = AbortSignal.any([signal, this.lifetime.signal]);
		combined.throwIfAborted();
		const operationResult = (this.tails.get(identity) ?? Promise.resolve()).then(() => {
			combined.throwIfAborted();
			return operation(combined);
		});
		const completed = operationResult.then(() => {}, () => {});
		this.tails.set(identity, completed);
		completed.then(() => {
			if (this.tails.get(identity) === completed) this.tails.delete(identity);
		});
		return new Promise((resolve, reject) => {
			const abort = () => reject(combined.reason);
			combined.addEventListener("abort", abort, { once: true });
			operationResult.then(resolve, reject).finally(() => combined.removeEventListener("abort", abort));
			if (combined.aborted) abort();
		});
	}
};
//#endregion
//#region lib/types/files/cache-owner.js
/** Host lifetime for validated observations; read-only adapters use the independent cache. */
/** Teardown releases source bytes; another Host starts without this Host's validation history. */
var StudyReadCacheOwner = class extends Service {
	cache = new StudyReadCache();
	/** @param ctx - Host context owning the cached observations. */
	constructor(ctx) {
		super(ctx, "studentReadCache");
		ctx.effect(() => () => this.cache.clear(), "student: validated read cache");
	}
};
//#endregion
//#region lib/types/files/application.js
/**
* Bind official-file reads and guarded manual writes to the calling execution world.
* @param exec - current registered agent and cancellation signal.
* @returns filesystem adapter that preserves DSH containment and write policy.
*/
function workspaceStudyFiles(exec) {
	const agent = exec.agent;
	if (!agent?.session.header.cwd) throw new Error("Open a Student workspace before reading its files.");
	const availableFs = agent.ctx.get("fs");
	const policy = agent.ctx.get("sandboxPolicy");
	if (!availableFs || !policy) throw new Error("Student requires the DSH filesystem and sandbox policy services.");
	const fs = availableFs;
	const cwd = agent.session.header.cwd;
	const retention = agent.ctx.root.get("studentBackups") ?? new StudyBackupRetention(agent.ctx.root);
	const cache = agent.ctx.root.get("studentReadCache") ?? new StudyReadCacheOwner(agent.ctx.root);
	async function target(path, signal) {
		const root = await fs.resolve(cwd, { signal });
		const resolved = await fs.resolve(path, {
			cwd,
			signal
		});
		if (!fs.contains(root, resolved)) throw new Error("学习档案必须位于当前工作区内。");
		return resolved;
	}
	return {
		cache: cache.cache,
		backupRetention: retention,
		async stat(path, signal) {
			const resolved = await target(path, signal);
			const info = await fs.stat(resolved, signal);
			return info ? {
				...info,
				targetKey: resolved.targetKey
			} : void 0;
		},
		async list(path, signal) {
			const resolved = await target(path, signal);
			if (!await fs.stat(resolved, signal)) return [];
			return (await fs.listDir(resolved, signal)).map((entry) => ({
				name: entry.name,
				type: entry.type
			}));
		},
		async read(path, signal, limit) {
			return fs.readBytes(await target(path, signal), signal, limit);
		},
		async write(path, content, intent, signal) {
			if (formalRecordPath(path)) agent.ctx.get("studentRecords")?.assertLegacyWrite(cwd);
			return (await fs.writeText(await target(path, signal), content, intent, signal, policy.resolve({ session: agent.session }))).version;
		},
		async remove(path, version, signal) {
			if (formalRecordPath(path)) agent.ctx.get("studentRecords")?.assertLegacyWrite(cwd);
			await fs.deleteFile(await target(path, signal), { version }, signal, policy.resolve({ session: agent.session }));
		}
	};
}
/** Read migrated records through the Host; pre-migration workspaces remain readable.
* @param exec - Calling Agent and cancellation signal.
* @returns Validated Host writes and the active storage reader.
*/
function applicationStudyFiles(exec) {
	const source = workspaceStudyFiles(exec);
	const store = exec.agent?.ctx.get("studentRecords")?.current(exec.agent.session.header.cwd);
	if (!store) return source;
	const records = exec.agent.ctx.get("studentRecords");
	return {
		...store.files(source),
		async write(path, body, intent, signal) {
			if (!formalRecordPath(path)) return source.write(path, body, intent, signal);
			records.assertProtected(exec);
			await records.commit(store, source, [{
				path,
				body,
				expected: "version" in intent ? String(intent.version) : null
			}], signal);
			return String(store.read(path).revision);
		}
	};
}
//#endregion
export { StudentRecordStore as a, StudyBackupRetention as i, workspaceStudyFiles as n, formalRecordPath as o, StudyReadCacheOwner as r, recordHash as s, applicationStudyFiles as t };
