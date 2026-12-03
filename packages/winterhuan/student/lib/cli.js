#!/usr/bin/env node
import { Ht as figureSchema, Nt as officialFileSchemas, Rt as termSettingsSchema, Ut as stateSchema, ct as lessonFileSchema, dn as questionFamilySchema, ft as readLessonFile, jt as dailyTaskSchema, l as readBackups, ln as knowledgeExtensionSchema, r as backupVersions, sn as capabilityGoalSchema, t as readWorkspace, vt as validateCourseWorkspace } from "./read-DLlsrgAj.js";
import { i as materialBytes, l as bookSchema, o as knowledgeIndexSchema, p as textbookId, r as recordHash, t as StudentRecordStore, u as pageSchema } from "./store-BXLOPQxd.js";
import { t as nodeStudyFiles } from "./node-sZCrHR59.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { parseArgs } from "node:util";
//#region lib/types/records/cli.js
/** Authenticated CLI transport to the same session-authorized Host operations as the Client. */
/** Call the configured Host using an operator-provided session cookie; never open SQLite directly. */
async function callCourseHost(url, sessionId, cookie, command, signal, request = fetch) {
	const base = new URL(url);
	if (base.username || base.password || base.search || base.hash || base.pathname !== "/" || base.protocol !== "https:" && !(base.protocol === "http:" && [
		"127.0.0.1",
		"[::1]",
		"localhost"
	].includes(base.hostname))) throw new Error("Use an HTTPS Host origin, or HTTP on loopback.");
	if (!sessionId || !cookie || /[\r\n]/u.test(cookie)) throw new Error("Set --session (or DSH_SESSION_ID) and STUDENT_HOST_COOKIE for the authorized Host.");
	const method = "student/course";
	const response = await request(new URL(`/api/${method}`, base), {
		method: "POST",
		headers: {
			cookie,
			"content-type": "application/json"
		},
		body: JSON.stringify({
			type: "client-request",
			rpcId: randomUUID(),
			method,
			payload: { args: {
				sessionId,
				command
			} }
		}),
		redirect: "error",
		signal
	});
	if (!response.ok) throw new Error(`Student Host returned HTTP ${response.status}.`);
	const result = z.object({ result: z.discriminatedUnion("ok", [z.object({
		ok: z.literal(true),
		value: z.json()
	}), z.object({
		ok: z.literal(false),
		error: z.object({ message: z.string() })
	})]) }).parse(await response.json()).result;
	if (!result.ok) throw new Error(result.error.message);
	return result.value;
}
//#endregion
//#region lib/types/files/resources.js
/** Authoring resources derive structural constraints from the shared input schemas. */
const schemas = {
	...officialFileSchemas,
	"capability-goal": capabilityGoalSchema,
	"question-family": questionFamilySchema,
	"knowledge-extension": knowledgeExtensionSchema,
	"openmaic-lessons": lessonFileSchema,
	figure: figureSchema
};
/**
* Generate the structural JSON schema without losing branded identifier input constraints.
* @param kind - official file kind or the shared figure union.
* @returns strict input JSON schema; relational rules require the read-only CLI.
*/
function authoringSchema(kind) {
	return {
		...z.toJSONSchema(schemas[kind], { io: "input" }),
		$comment: "Validate cross-file identities, scope, frozen content and source facts with the packaged Student CLI. JSON Schema covers structural input constraints."
	};
}
function sample(schema) {
	if (typeof schema === "boolean") throw new Error("Authoring resources require explicit schemas.");
	if (schema.default !== void 0) return schema.default;
	if (schema.const !== void 0) return schema.const;
	if (schema.enum) return schema.enum[0];
	const variant = schema.oneOf?.[0] ?? schema.anyOf?.[0];
	if (variant) return sample(variant);
	if (schema.type === "object") return Object.fromEntries((schema.required ?? []).map((name) => [name, sample(schema.properties?.[name] ?? true)]));
	if (schema.type === "array") {
		if (!schema.items || Array.isArray(schema.items)) throw new Error("Authoring arrays require one item schema.");
		const items = schema.items;
		return Array.from({ length: schema.minItems ?? 0 }, () => sample(items));
	}
	if (schema.type === "integer" || schema.type === "number") return Math.max(schema.minimum ?? 0, 0);
	if (schema.type === "boolean") return false;
	if (schema.type === "string") return "example".padEnd(schema.minLength ?? 0, "x");
	throw new Error(`Unsupported authoring example type: ${String(schema.type)}`);
}
/**
* Generate schema-checked starting examples; these are examples, never learner evidence.
* @param kind - resource to instantiate; figure returns every supported variant.
* @returns examples checked by the same source definitions as official file readers.
*/
function authoringExample(kind) {
	if (kind === "figure") return figureSchema.options.map((option) => {
		const value = z.record(z.string(), z.unknown()).parse(sample(z.toJSONSchema(option, { io: "input" })));
		if (value.kind === "number-line") Object.assign(value, {
			from: 0,
			to: 10,
			step: 1
		});
		if (value.kind === "wall") value.rows = [[""], ["", ""]];
		return figureSchema.parse(value);
	});
	const value = z.record(z.string(), z.unknown()).parse(sample(authoringSchema(kind)));
	const profile = stateSchema.shape.profile.parse(sample(z.toJSONSchema(stateSchema.shape.profile, { io: "input" })));
	if (kind in officialFileSchemas) value.learnerId = "example";
	if (kind === "daily-plan") {
		const at = Date.parse("2026-11-25T00:00:00+08:00");
		value.tasks = [sample(z.toJSONSchema(dailyTaskSchema, { io: "input" }))];
		Object.assign(value, {
			day: "2026-11-25",
			id: "day-2026-11-25",
			createdAt: at,
			updatedAt: at,
			choices: [{
				id: "example",
				at,
				revision: 0,
				action: "start",
				reason: "Explicit example choice",
				taskIds: ["example"],
				replacedTaskIds: []
			}]
		});
	}
	if (kind === "block" || kind === "worksheet") {
		value.subject = "math";
		value.context = { profile };
		if (kind === "worksheet") {
			value.context = {
				profile,
				scope: {
					grade: 2,
					term: "first",
					objectiveIds: ["m2a-o-sub"]
				}
			};
			const items = z.array(z.record(z.string(), z.unknown())).parse(value.items);
			for (const item of items) item.objectiveId = "m2a-o-sub";
			value.items = items;
		}
	}
	return schemas[kind].parse(value);
}
/**
* Check a command resource selector against the installed schema catalog.
* @param name - native shell command argument.
* @returns the known selector or an actionable error.
*/
function authoringKind(name) {
	if (name === void 0 || !Object.hasOwn(schemas, name)) throw new Error(`Choose ${Object.keys(schemas).join(", ")}.`);
	return name;
}
//#endregion
//#region lib/types/records/import-library.js
/** Offline import of trusted profile and textbook documents into an empty v2 workspace. */
/** Preserve reviewed source paths and commit the profile and library together.
* @param store - Empty database for a workspace whose previous Student files the operator trusts.
* @returns Counts of imported textbooks, pages and chapters.
*/
function importLibrary(store) {
	if (store.rows().length) throw new Error("Library import requires an empty Student database.");
	const { workspace } = store;
	const read = (path) => {
		try {
			return JSON.parse(materialBytes(workspace, path).toString("utf8"));
		} catch (error) {
			if (error instanceof Error && "code" in error && error.code === "ENOENT") return void 0;
			throw new Error(`Cannot read ${path}.`, { cause: error });
		}
	};
	const directories = (path) => {
		try {
			return readdirSync(join(workspace, path), { withFileTypes: true }).filter((entry) => entry.isDirectory() && textbookId.safeParse(entry.name).success).map((entry) => entry.name);
		} catch (error) {
			if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
			throw error;
		}
	};
	const settingsPath = ".study/settings.json";
	const settings = termSettingsSchema.parse(read(settingsPath));
	if (!settings.learnerId || settings.archivedAt !== void 0) throw new Error("Import requires an active, confirmed learner profile.");
	const { format, termId, learnerId, kind, revision, updatedAt, profile, materials } = settings;
	const changes = [];
	const add = (path, value) => changes.push({
		path,
		body: JSON.stringify(value),
		expected: null
	});
	add(settingsPath, {
		format,
		termId,
		learnerId,
		kind,
		revision,
		updatedAt,
		profile,
		materials,
		courses: []
	});
	const counts = {
		books: 0,
		pages: 0,
		chapters: 0
	};
	const textbooks = ".study/textbooks";
	for (const bookId of directories(textbooks)) {
		const bookPath = `${textbooks}/${bookId}`;
		const rawBook = read(`${bookPath}/book.json`);
		if (rawBook === void 0) continue;
		add(`${bookPath}/book.json`, bookSchema.parse(rawBook));
		counts.books++;
		const pages = directories(`${bookPath}/pages`).flatMap((pageId) => {
			const path = `${bookPath}/pages/${pageId}/page.json`;
			const rawPage = read(path);
			if (rawPage === void 0) return [];
			const { job: _job, status, ...page } = pageSchema.parse(rawPage);
			for (const file of page.candidate ? [page.candidate.path, ...page.candidate.assets.map((asset) => asset.path)] : []) materialBytes(workspace, file);
			return [{
				path,
				page: {
					...page,
					status: status === "queued" || status === "parsing" ? page.content ? "review" : "received" : status
				}
			}];
		});
		for (const { path, page } of [...pages.filter(({ page }) => !page.duplicateOf), ...pages.filter(({ page }) => page.duplicateOf)]) add(path, page);
		counts.pages += pages.length;
		const indexPath = `${bookPath}/knowledge.json`;
		const rawIndex = read(indexPath);
		if (rawIndex === void 0) continue;
		const index = knowledgeIndexSchema.parse(rawIndex);
		const { pages: sources, lessons, concepts, review } = index;
		const selected = new Map(pages.filter(({ page }) => !page.excluded).map(({ page }) => [page.id, page]));
		if (review.candidateSha256 !== recordHash(JSON.stringify({
			bookId,
			pages: sources,
			lessons,
			concepts
		})) || selected.size !== sources.length || sources.some((source) => {
			const page = selected.get(source.id);
			return !page || page.position !== source.position || page.sha256 !== source.sha256 || page.content?.path !== source.contentPath;
		})) throw new Error(`Textbook directory differs from its recorded sources: ${bookId}.`);
		add(indexPath, index);
		counts.chapters += lessons.length;
	}
	store.commit(changes, []);
	store.verifyIntegrity();
	return counts;
}
//#endregion
//#region lib/types/cli.js
/** Local Student maintenance and authenticated Host course operations. */
try {
	const { values, positionals } = parseArgs({
		allowPositionals: true,
		options: {
			workspace: { type: "string" },
			help: { type: "boolean" },
			url: { type: "string" },
			session: { type: "string" },
			id: { type: "string" },
			draft: { type: "string" }
		}
	});
	if (values.help) console.log("node <installed-package>/lib/cli.js validate [--workspace <root>]\nnode <installed-package>/lib/cli.js schema|example <term-settings|block|worksheet|collections|daily-plan|openmaic-lessons|capability-goal|question-family|knowledge-extension|figure>\nWithout --url, validate checks legacy workspace JSON only; use --url to validate active SQLite records.\nLocal import: import-library --workspace <root>. Stop the Student Host and use only trusted profile and textbook files. The destination v2 database must be empty.\nHost operations: list|read|validate|schema|profile|prepare|continue|sync|finish|results|backup|restore --url <origin> --session <id> [--id <record>] [--draft <path>]. Set STUDENT_HOST_COOKIE; native agents use study_course instead of reading management credentials.");
	else if (values.url) {
		const action = positionals[0];
		if (positionals.length !== 1 || ![
			"list",
			"read",
			"validate",
			"schema",
			"profile",
			"prepare",
			"continue",
			"sync",
			"finish",
			"results",
			"backup",
			"restore"
		].includes(action ?? "")) throw new Error("Choose a course operation; see --help.");
		console.log(JSON.stringify(await callCourseHost(values.url, values.session ?? process.env.DSH_SESSION_ID ?? "", process.env.STUDENT_HOST_COOKIE ?? "", {
			action,
			...values.id ? { id: values.id } : {},
			...values.draft ? { draftPath: values.draft } : {}
		}, AbortSignal.timeout(3e5))));
	} else if (positionals.length === 1 && positionals[0] === "import-library") {
		if (!values.workspace) throw new Error("Use import-library --workspace <root>.");
		const workspace = realpathSync(values.workspace);
		const path = join(process.env.DSH_HOME || join(homedir(), ".dsh"), "student-records", recordHash(workspace), "records.sqlite");
		const store = new StudentRecordStore(path, workspace);
		try {
			console.log(JSON.stringify({
				ok: true,
				...importLibrary(store)
			}));
		} finally {
			store.close();
		}
	} else if (positionals.length === 2 && (positionals[0] === "schema" || positionals[0] === "example")) {
		const kind = authoringKind(positionals[1]);
		console.log(JSON.stringify(positionals[0] === "schema" ? authoringSchema(kind) : authoringExample(kind), null, 2));
	} else {
		if (positionals.length !== 1 || positionals[0] !== "validate") throw new Error("Use validate [--workspace <root>], or --help.");
		const signal = new AbortController().signal;
		const fs = nodeStudyFiles(values.workspace ?? process.cwd());
		const backups = await readBackups(fs, signal);
		const read = await readWorkspace(fs, signal, backupVersions(backups.backups));
		const lessons = await readLessonFile(fs, signal);
		const courseIssues = lessons.file && read.workspace ? validateCourseWorkspace(lessons.file, read.workspace) : [];
		const ok = courseIssues.length === 0 && ["valid", "archived"].includes(read.status) && ["valid", "missing"].includes(lessons.status);
		const issues = [
			...read.issues,
			...lessons.issues,
			...courseIssues
		];
		if (!ok && issues.length === 0) issues.push({
			path: ".study/settings.json",
			field: "",
			rule: read.status,
			correction: read.status === "legacy" ? "Preserve the legacy source and explicitly migrate it before publishing format 2 files." : "Create valid term settings, then validate the complete operation."
		});
		const files = read.files.map((file) => ({
			path: file.path,
			version: file.version,
			...file.file ? {
				kind: file.file.kind,
				termId: file.file.termId,
				..."id" in file.file ? { id: file.file.id } : {}
			} : {}
		}));
		if (lessons.observation) files.push({
			path: ".study/openmaic-lessons.json",
			version: lessons.observation.version,
			kind: "openmaic-lessons"
		});
		const output = {
			storage: "legacy-files",
			ok,
			status: read.status,
			lessons: lessons.status,
			fileCount: files.length,
			files: files.slice(0, 100),
			omittedFiles: Math.max(0, files.length - 100),
			issues: issues.slice(0, 20).map((issue) => ({
				path: issue.path.slice(0, 240),
				field: issue.field.slice(0, 240),
				rule: issue.rule.slice(0, 80),
				correction: issue.correction.slice(0, 500)
			})),
			omittedIssues: Math.max(0, issues.length - 20),
			backupIssues: backups.issues.slice(0, 20).map((issue) => ({
				path: issue.path.slice(0, 240),
				field: issue.field.slice(0, 240),
				rule: issue.rule.slice(0, 80),
				correction: issue.correction.slice(0, 500)
			})),
			omittedBackupIssues: Math.max(0, backups.issues.length - 20),
			nativeDates: "Native declarations require independent Host matching; this CLI supplies no consumed-input observations."
		};
		while (Buffer.byteLength(JSON.stringify(output)) > 32767) if (output.files.length > 0) {
			output.files.pop();
			output.omittedFiles += 1;
		} else if (output.issues.length > 0) {
			output.issues.pop();
			output.omittedIssues += 1;
		} else {
			output.backupIssues.pop();
			output.omittedBackupIssues += 1;
		}
		console.log(JSON.stringify(output));
		process.exitCode = ok ? 0 : 1;
	}
} catch (error) {
	console.log(JSON.stringify({
		ok: false,
		issues: [{
			path: ".study",
			field: "",
			rule: "cli",
			correction: (error instanceof Error ? error.message : "Inspect the workspace and invoke the CLI again.").slice(0, 500)
		}]
	}));
	process.exitCode = 1;
}
//#endregion
export {};
