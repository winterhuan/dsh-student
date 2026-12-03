import { Ot as blockSchema, Rt as termSettingsSchema, Zt as officialQuestionSchema, ct as lessonFileSchema, lt as lessonSchema, pt as courseQuestionPlanSchema, rt as StudyReadCache } from "./read-DLlsrgAj.js";
import { fileURLToPath } from "node:url";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { DatabaseSync, backup } from "node:sqlite";
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";
import { Service } from "@deepseek-ai/cordis";
//#region lib/types/textbooks/schema.js
/** Validated textbook files and commands shared by the desktop and phone. */
const textbookId = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u);
const revision = z.number().int().min(0);
const label = z.string().trim().min(1).max(200);
const modelSchema = z.object({
	provider: label,
	model: label
}).strict();
const assetSchema = z.object({
	path: z.string().max(300),
	left: z.number().int().min(0),
	top: z.number().int().min(0),
	width: z.number().int().positive(),
	height: z.number().int().positive()
}).strict();
const contentSchema = z.object({
	path: z.string().max(300),
	assets: z.array(assetSchema).max(40),
	issues: z.array(z.string().max(1e3)).max(100),
	source: z.enum(["agent", "manual"])
}).strict();
const bookSchema = z.object({
	format: z.literal(1),
	id: textbookId,
	title: label,
	subject: z.enum([
		"chinese",
		"math",
		"english",
		"other"
	]),
	expectedPages: z.number().int().min(1).max(2e3).nullable(),
	revision,
	confirmedAt: z.number().optional()
}).strict();
const pageSchema = z.object({
	format: z.literal(1),
	id: textbookId,
	bookId: textbookId,
	position: z.number().int().min(1).max(2e3),
	printedPage: z.string().max(40),
	sha256: z.string().regex(/^[a-f0-9]{64}$/u),
	mediaType: z.enum([
		"image/jpeg",
		"image/png",
		"image/webp"
	]),
	width: z.number().int().positive(),
	height: z.number().int().positive(),
	original: z.string().max(300),
	revision,
	status: z.enum([
		"received",
		"queued",
		"parsing",
		"review",
		"confirmed",
		"failed"
	]),
	updatedAt: z.number(),
	excluded: z.boolean().optional(),
	duplicateOf: textbookId.optional(),
	content: contentSchema.optional(),
	candidate: contentSchema.optional(),
	job: z.object({
		id: textbookId,
		model: modelSchema
	}).strict().optional(),
	error: z.string().max(1e3).optional()
}).strict();
const processingSchema = z.object({
	format: z.literal(1),
	id: textbookId,
	bookId: textbookId,
	model: modelSchema,
	state: z.enum([
		"queued",
		"reviewing",
		"generating",
		"checking",
		"ready",
		"needs-correction",
		"budget",
		"uncertain",
		"failed",
		"stale"
	]),
	updatedAt: z.number(),
	completedPages: z.number().int().min(0),
	totalPages: z.number().int().min(0),
	sourceKey: z.string().optional(),
	message: z.string().max(1e3).optional(),
	retryUncertain: z.boolean()
}).strict();
const textbookCommand = z.discriminatedUnion("action", [
	z.object({ action: z.literal("list") }).strict(),
	z.object({
		action: z.literal("create"),
		id: textbookId,
		title: label,
		subject: bookSchema.shape.subject,
		expectedPages: bookSchema.shape.expectedPages
	}).strict(),
	z.object({
		action: z.literal("book"),
		bookId: textbookId
	}).strict(),
	z.object({
		action: z.literal("configure"),
		bookId: textbookId,
		revision,
		title: label,
		expectedPages: bookSchema.shape.expectedPages
	}).strict(),
	z.object({
		action: z.literal("page"),
		bookId: textbookId,
		pageId: textbookId
	}).strict(),
	z.object({
		action: z.literal("queue"),
		bookId: textbookId,
		pageId: textbookId,
		revision,
		requestId: textbookId.optional()
	}).strict(),
	z.object({
		action: z.literal("exclude"),
		bookId: textbookId,
		pageId: textbookId,
		revision,
		excluded: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("duplicate"),
		bookId: textbookId,
		pageId: textbookId,
		revision,
		duplicateOf: textbookId.nullable()
	}).strict(),
	z.object({
		action: z.literal("process"),
		bookId: textbookId,
		requestId: textbookId,
		retryUncertain: z.boolean().default(false)
	}).strict(),
	z.object({
		action: z.literal("edit"),
		bookId: textbookId,
		pageId: textbookId,
		revision,
		markdown: z.string().min(1).max(262144),
		printedPage: z.string().max(40),
		position: z.number().int().min(1).max(2e3),
		confirm: z.boolean(),
		useCandidate: z.boolean()
	}).strict(),
	z.object({
		action: z.literal("complete"),
		bookId: textbookId,
		revision
	}).strict()
]);
const uploadSchema = z.object({
	bookId: textbookId,
	pageId: textbookId,
	position: z.coerce.number().int().min(1).max(2e3),
	printedPage: z.string().max(40)
}).strict();
/** Expected failures safe to show without leaking filesystem or provider credentials. */
var TextbookError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.code = code;
	}
};
//#endregion
//#region lib/types/knowledge/schema.js
/** Source-bound navigation metadata; it never grants learner mastery. */
const text = z.string().trim().min(1).max(2e3);
const digest = z.string().regex(/^[a-f0-9]{64}$/u);
/** Explicit lesson choice; the Host checks this index revision before admitting teaching. */
const knowledgeLessonSelectionSchema = z.object({
	bookId: textbookId,
	lessonId: textbookId,
	indexSha256: digest
}).strict();
/** A directory lookup is pinned to the reviewed revision the learner saw. */
const knowledgeGenerationSchema = knowledgeLessonSelectionSchema.omit({ lessonId: true }).extend({
	target: z.union([z.object({ unit: text }).strict(), z.object({ lessonId: textbookId }).strict()]),
	mode: z.enum(["course", "widget"])
}).strict();
const fingerprint = z.object({
	id: textbookId,
	sha256: digest,
	contentSha256: digest,
	contentPath: z.string().max(300),
	position: z.number().int().positive()
}).strict();
const lesson = z.object({
	id: textbookId,
	unit: text,
	title: text,
	pageIds: z.array(textbookId).min(1).max(2e3),
	supplemental: z.boolean()
}).strict();
const source = z.object({
	lessonId: textbookId,
	pageId: textbookId
}).strict();
const concept = z.object({
	id: textbookId,
	name: text,
	definition: text,
	example: text,
	foundation: text,
	sources: z.array(source).min(1).max(100),
	related: z.array(textbookId).max(100)
}).strict();
const knowledgeIndexSchema = z.object({
	format: z.literal(1),
	bookId: textbookId,
	pages: z.array(fingerprint).min(1).max(2e3),
	lessons: z.array(lesson).min(1).max(1e3),
	concepts: z.array(concept).max(1e3),
	review: z.object({
		model: z.string().regex(/^jev-/u),
		candidateSha256: digest,
		at: z.string().datetime(),
		requests: z.array(digest).min(1).max(5e3),
		minimumScore: z.number().min(0).max(1),
		threshold: z.number().min(.7).max(1)
	}).strict()
}).strict().superRefine((index, ctx) => {
	const fail = (message) => ctx.addIssue({
		code: "custom",
		message
	});
	for (const items of [
		index.pages,
		index.lessons,
		index.concepts
	]) if (new Set(items.map((item) => item.id)).size !== items.length) fail("Duplicate knowledge identity");
	const pages = new Set(index.pages.map((page) => page.id)), assigned = /* @__PURE__ */ new Set();
	if (index.pages.some((page, i) => i > 0 && page.position <= index.pages[i - 1].position)) fail("Source positions must be unique and increasing");
	for (const item of index.lessons) for (const page of item.pageIds) {
		if (!pages.has(page) || assigned.has(page)) fail("Each source page must belong to exactly one lesson");
		assigned.add(page);
	}
	if (assigned.size !== pages.size) fail("The lesson directory must cover every source page");
	if (index.lessons.flatMap((lesson) => lesson.pageIds).some((id, i) => id !== index.pages[i]?.id)) fail("Lessons must retain the source reading order");
	const concepts = new Set(index.concepts.map((item) => item.id));
	for (const item of index.concepts) {
		if (new Set(item.related).size !== item.related.length) fail("Duplicate concept relation");
		for (const id of item.related) if (id === item.id || !concepts.has(id)) fail("Unresolved concept relation");
		for (const ref of item.sources) if (!index.lessons.find((lesson) => lesson.id === ref.lessonId)?.pageIds.includes(ref.pageId)) fail("Concept evidence must belong to its source lesson");
	}
});
//#endregion
//#region lib/types/records/textbooks.js
const json$2 = JSON.stringify;
const hash$1 = (value) => createHash("sha256").update(value).digest("hex");
const object$1 = (value) => z.record(z.string(), z.json()).parse(JSON.parse(String(value ?? "{}")));
/** Read a registered file without following symlinks outside the owning workspace. */
function materialBytes(workspace, path) {
	if (isAbsolute(path) || path.split("/").some((part) => !part || part === ".." || part === ".") || path.includes("\\")) throw new Error("Invalid material path.");
	const root = realpathSync(workspace);
	let target = root;
	for (const part of path.split("/")) {
		target = join(target, part);
		if (lstatSync(target).isSymbolicLink()) throw new Error("Material paths cannot contain symbolic links.");
	}
	const local = relative(root, realpathSync(target));
	if (local.startsWith("..") || isAbsolute(local)) throw new Error("Material is outside the workspace.");
	const stat = lstatSync(target);
	if (!stat.isFile() || stat.size > 20971520) throw new Error("Invalid or oversized material file.");
	return readFileSync(target);
}
/** Project existing textbook transport shapes from their entity tables. */
var TextbookRecords = class {
	db;
	workspace;
	constructor(db, workspace) {
		this.db = db;
		this.workspace = workspace;
	}
	read(path) {
		const artifact = /^\.study\/textbooks\/([^/]+)\/(?:processing|reviews)\/.+\.json$/u.exec(path);
		if (artifact) {
			const row = this.db.prepare("SELECT json_extract(artifacts_json,?) AS value FROM textbook_jobs WHERE book_id=? AND json_type(artifacts_json,?) IS NOT NULL ORDER BY created_at DESC LIMIT 1").get(`$."${path}"`, artifact[1], `$."${path}"`);
			return row?.value ? JSON.parse(String(row.value)) : void 0;
		}
		const match = /^\.study\/textbooks\/([^/]+)\/(book|knowledge|processing)\.json$/u.exec(path);
		if (match) {
			const book = this.db.prepare("SELECT * FROM books WHERE book_id=?").get(match[1]);
			if (!book) return void 0;
			if (match[2] === "book") return bookSchema.parse({
				...object$1(book.metadata_json),
				format: 1,
				id: book.book_id,
				title: book.title,
				subject: book.subject,
				expectedPages: book.expected_pages,
				revision: book.row_revision
			});
			if (match[2] === "knowledge") return book.index_json ? knowledgeIndexSchema.parse(JSON.parse(String(book.index_json))) : void 0;
			const job = this.db.prepare("SELECT checkpoint_json FROM textbook_jobs WHERE book_id=? AND kind='index' ORDER BY created_at DESC, rowid DESC LIMIT 1").get(match[1]);
			return job ? processingSchema.parse(JSON.parse(String(job.checkpoint_json))) : void 0;
		}
		const page = /^\.study\/textbooks\/([^/]+)\/pages\/([^/]+)\/page\.json$/u.exec(path);
		if (!page) return void 0;
		const row = this.db.prepare("SELECT * FROM pages WHERE book_id=? AND page_id=?").get(page[1], page[2]);
		if (!row) return void 0;
		const original = this.db.prepare("SELECT * FROM files WHERE file_id=?").get(row.original_file_id);
		return pageSchema.parse({
			...object$1(row.metadata_json),
			format: 1,
			id: row.page_id,
			bookId: row.book_id,
			position: row.position,
			printedPage: row.printed_page,
			original: original.relative_path,
			sha256: original.sha256,
			mediaType: original.media_type,
			revision: row.row_revision,
			excluded: !!row.excluded,
			...row.duplicate_of ? { duplicateOf: row.duplicate_of } : {}
		});
	}
	register(path, mediaType) {
		const bytes = materialBytes(this.workspace, path), digest = hash$1(bytes), id = hash$1(path);
		const prior = this.db.prepare("SELECT * FROM files WHERE file_id=?").get(id);
		if (!prior) this.db.prepare("INSERT INTO files VALUES(?,?,?,?,?,?)").run(id, path, digest, bytes.length, mediaType, Date.now());
		else if (prior.sha256 !== digest || prior.byte_length !== bytes.length) this.db.prepare("UPDATE files SET sha256=?,byte_length=? WHERE file_id=?").run(digest, bytes.length, id);
		return id;
	}
	write(path, raw) {
		const artifact = /^\.study\/textbooks\/([^/]+)\/(processing\/([^/]+)|reviews)\/[a-zA-Z0-9_.-]+\.json$/u.exec(path);
		if (artifact) {
			const job = artifact[3] ? `${artifact[1]}:${artifact[3]}` : this.db.prepare("SELECT job_id FROM textbook_jobs WHERE book_id=? AND kind='index' ORDER BY created_at DESC,rowid DESC LIMIT 1").get(artifact[1])?.job_id;
			if (!job || !this.db.prepare("UPDATE textbook_jobs SET artifacts_json=json_set(artifacts_json,?,json(?)) WHERE job_id=? AND book_id=?").run(`$."${path}"`, json$2(raw), job, artifact[1]).changes) throw new Error("Unknown textbook processing task.");
			return;
		}
		if (path.endsWith("/book.json")) {
			const book = bookSchema.parse(raw);
			if (path !== `.study/textbooks/${book.id}/book.json`) throw new Error("Textbook path and identity differ.");
			const { id, title, subject, expectedPages, revision, format: _format, ...metadata } = book;
			this.db.prepare("INSERT INTO books(book_id,title,subject,expected_pages,row_revision,created_at,metadata_json) VALUES(?,?,?,?,?,?,?) ON CONFLICT(book_id) DO UPDATE SET title=excluded.title,subject=excluded.subject,expected_pages=excluded.expected_pages,row_revision=excluded.row_revision,metadata_json=excluded.metadata_json").run(id, title, subject, expectedPages, revision, Date.now(), json$2(metadata));
			return;
		}
		if (path.endsWith("/page.json")) {
			const page = pageSchema.parse(raw);
			if (path !== `.study/textbooks/${page.bookId}/pages/${page.id}/page.json`) throw new Error("Page path and identity differ.");
			const original = this.register(page.original, page.mediaType);
			if (this.db.prepare("SELECT sha256 FROM files WHERE file_id=?").get(original)?.sha256 !== page.sha256) throw new Error("Original photo hash differs.");
			const current = page.content?.path.endsWith("/content/current.md") ? this.register(page.content.path, "text/markdown") : null;
			const confirmed = page.status === "confirmed" ? page.updatedAt : null;
			const { id, bookId, position, printedPage, original: _original, sha256: _sha, mediaType: _media, revision, excluded, duplicateOf, format: _format, ...metadata } = page;
			this.db.prepare("INSERT INTO pages(page_id,book_id,position,printed_page,original_file_id,excluded,duplicate_of,markdown_file_id,confirmed_at,row_revision,created_at,metadata_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(page_id) DO UPDATE SET position=excluded.position,printed_page=excluded.printed_page,excluded=excluded.excluded,duplicate_of=excluded.duplicate_of,markdown_file_id=excluded.markdown_file_id,confirmed_at=excluded.confirmed_at,row_revision=excluded.row_revision,metadata_json=excluded.metadata_json").run(id, bookId, position, printedPage, original, excluded ? 1 : 0, duplicateOf ?? null, current, confirmed, revision, page.updatedAt, json$2(metadata));
			this.db.prepare("DELETE FROM page_assets WHERE page_id=?").run(id);
			for (const [index, asset] of (page.content?.assets ?? []).entries()) this.db.prepare("INSERT INTO page_assets VALUES(?,?,?,?)").run(id, index + 1, this.register(asset.path, "image/png"), json$2(asset));
			if (page.job) {
				const state = page.excluded || page.status === "received" ? "cancelled" : page.status === "queued" ? "queued" : page.status === "parsing" ? "running" : page.status === "failed" ? "failed" : "succeeded";
				this.db.prepare("INSERT INTO textbook_jobs(job_id,book_id,page_id,kind,request_key,input_hash,base_revision,model_json,state,created_at,updated_at) VALUES(?,?,?,'parse',?,?,?,?,?,?,?) ON CONFLICT(job_id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at").run(`${bookId}:${page.job.id}`, bookId, id, page.job.id, page.sha256, revision, json$2(page.job.model), state, page.updatedAt, page.updatedAt);
			}
			return;
		}
		if (path.endsWith("/processing.json")) {
			const job = processingSchema.parse(raw), book = this.db.prepare("SELECT row_revision FROM books WHERE book_id=?").get(job.bookId);
			if (!book || path !== `.study/textbooks/${job.bookId}/processing.json`) throw new Error("Unknown processing book.");
			const state = job.state === "queued" ? "queued" : [
				"reviewing",
				"generating",
				"checking"
			].includes(job.state) ? "running" : job.state === "ready" ? "succeeded" : job.state === "uncertain" ? "uncertain" : "failed";
			this.db.prepare("UPDATE textbook_jobs SET state='failed' WHERE book_id=? AND kind='index' AND job_id<>? AND state IN ('queued','running')").run(job.bookId, `${job.bookId}:${job.id}`);
			this.db.prepare("INSERT INTO textbook_jobs(job_id,book_id,kind,request_key,input_hash,base_revision,model_json,state,checkpoint_json,created_at,updated_at) VALUES(?,?,'index',?,?,?,?,?,?,?,?) ON CONFLICT(job_id) DO UPDATE SET state=excluded.state,checkpoint_json=excluded.checkpoint_json,updated_at=excluded.updated_at").run(`${job.bookId}:${job.id}`, job.bookId, job.id, hash$1(job.sourceKey ?? job.id), book.row_revision, json$2(job.model), state, json$2(job), job.updatedAt, job.updatedAt);
			return;
		}
		const index = knowledgeIndexSchema.parse(raw);
		if (path !== `.study/textbooks/${index.bookId}/knowledge.json`) throw new Error("Unknown directory book.");
		for (const page of index.pages) if (this.db.prepare("SELECT files.sha256 FROM pages JOIN files ON files.file_id=pages.markdown_file_id WHERE book_id=? AND page_id=? AND excluded=0").get(index.bookId, page.id)?.sha256 !== page.contentSha256 || hash$1(materialBytes(this.workspace, page.contentPath)) !== page.contentSha256) throw new Error("Directory requires current confirmed Markdown.");
		this.db.prepare("DELETE FROM chapter_pages WHERE book_id=?").run(index.bookId);
		this.db.prepare("UPDATE chapters SET retired_at=? WHERE book_id=?").run(Date.now(), index.bookId);
		for (const [position, chapter] of index.lessons.entries()) {
			const id = `${index.bookId}:${chapter.id}`;
			this.db.prepare("INSERT INTO chapters VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(chapter_id) DO UPDATE SET title=excluded.title,unit_title=excluded.unit_title,position=excluded.position,supplemental=excluded.supplemental,retired_at=NULL").run(id, index.bookId, chapter.title, chapter.unit, position + 1, chapter.supplemental ? 1 : 0);
			for (const [pagePosition, page] of chapter.pageIds.entries()) this.db.prepare("INSERT INTO chapter_pages VALUES(?,?,?,?)").run(index.bookId, id, page, pagePosition + 1);
		}
		this.db.prepare("UPDATE books SET directory_revision=directory_revision+1,directory_hash=?,index_json=? WHERE book_id=?").run(index.review.candidateSha256, json$2(index), index.bookId);
	}
};
//#endregion
//#region lib/types/records/documents.js
const json$1 = JSON.stringify;
const hash = (value) => createHash("sha256").update(value).digest("hex");
const object = (value) => z.record(z.string(), z.json()).parse(JSON.parse(String(value ?? "{}")));
const requestSchema = z.object({
	id: z.string(),
	requestId: z.string(),
	hash: z.string(),
	sessionId: z.string(),
	learnerId: z.string(),
	termId: z.string(),
	selection: knowledgeGenerationSchema,
	title: z.string(),
	subject: z.enum([
		"math",
		"chinese",
		"english"
	]),
	sourcePath: z.string(),
	sourceHash: z.string(),
	lessonId: z.string().optional(),
	createdAt: z.number()
}).strict();
/** Maps the bounded course API to normalized records without a JSON-document table. */
var StudentDocuments = class {
	db;
	workspace;
	textbooks;
	constructor(db, workspace) {
		this.db = db;
		this.workspace = workspace;
		this.textbooks = new TextbookRecords(db, workspace);
	}
	read(path) {
		if (path.startsWith(".study/textbooks/")) return this.textbooks.read(path);
		if (path === ".study/settings.json") {
			const row = this.db.prepare("SELECT settings_json FROM workspace_settings JOIN terms ON active_term_id=term_id WHERE singleton=1").get();
			return row ? termSettingsSchema.parse(JSON.parse(String(row.settings_json))) : void 0;
		}
		if (path === ".study/openmaic-lessons.json") {
			const lessons = this.db.prepare("SELECT course_id FROM courses WHERE lesson_json IS NOT NULL AND requested_term_id=(SELECT active_term_id FROM workspace_settings) ORDER BY created_at,course_id").all().map((row) => this.lesson(String(row.course_id)));
			return lessons.length || this.db.prepare("SELECT 1 FROM courses WHERE lesson_json IS NOT NULL LIMIT 1").get() ? {
				format: 2,
				lessons
			} : void 0;
		}
		if (path.startsWith(".study/requests/")) {
			const row = this.db.prepare("SELECT request_json FROM courses WHERE json_extract(request_json,'$.id')=?").get(path.slice(16, -5));
			return row ? requestSchema.parse(JSON.parse(String(row.request_json))) : void 0;
		}
		if (path.startsWith(".study/blocks/")) {
			const id = path.slice(14, -5);
			return this.db.prepare("SELECT 1 FROM courses WHERE course_id=? AND requested_term_id=(SELECT active_term_id FROM workspace_settings)").get(id) ? this.block(id) : void 0;
		}
		if (path.startsWith(".study/activity-context/")) {
			const row = this.db.prepare("SELECT value FROM storage_metadata WHERE key=?").get(path);
			return row ? object(row.value) : void 0;
		}
	}
	source(courseId) {
		const course = this.db.prepare("SELECT selection_json FROM courses WHERE course_id=?").get(courseId);
		if (!course) throw new Error("Course does not exist.");
		const selection = knowledgeGenerationSchema.parse(JSON.parse(String(course.selection_json)));
		const book = this.db.prepare("SELECT title FROM books WHERE book_id=?").get(selection.bookId);
		const parts = [`# ${String(book.title)}`];
		const chapters = this.db.prepare("SELECT * FROM course_chapters WHERE course_id=? ORDER BY position").all(courseId);
		for (const chapter of chapters) {
			parts.push(`## ${String(chapter.title)}`);
			for (const page of this.db.prepare("SELECT files.relative_path,files.sha256 FROM chapter_pages JOIN pages USING(book_id,page_id) JOIN files ON files.file_id=pages.markdown_file_id WHERE chapter_id=? ORDER BY chapter_pages.position").all(chapter.chapter_id)) {
				const bytes = materialBytes(this.workspace, String(page.relative_path));
				if (hash(bytes.toString("utf8")) !== page.sha256) throw new Error("Textbook Markdown differs from its registered content.");
				parts.push(bytes.toString("utf8"));
			}
		}
		return parts.join("\n\n");
	}
	lesson(id) {
		const row = this.db.prepare("SELECT lesson_json FROM courses WHERE course_id=?").get(id);
		if (!row?.lesson_json) return void 0;
		const lesson = object(row.lesson_json);
		if (lesson.questionPlan && typeof lesson.questionPlan === "object" && !Array.isArray(lesson.questionPlan)) lesson.questionPlan.questions = this.db.prepare("SELECT criterion_json FROM course_questions WHERE course_id=? ORDER BY position").all(id).map((row) => object(row.criterion_json).planned);
		return lessonSchema.parse(lesson);
	}
	block(id, history = false) {
		const course = this.db.prepare("SELECT block_json FROM courses WHERE course_id=?").get(id);
		if (!course?.block_json) return void 0;
		const block = object(course.block_json);
		block.questions = this.db.prepare("SELECT capability_json FROM course_questions WHERE course_id=? ORDER BY position").all(id).flatMap((row) => {
			const value = object(row.capability_json).academic;
			return value ? [value] : [];
		});
		const attempt = this.db.prepare("SELECT attempt_id FROM study_attempts WHERE course_id=? AND started_at IS NOT NULL AND state<>'cancelled' ORDER BY created_at DESC,rowid DESC LIMIT 1").get(id);
		const selected = history ? "course_id" : "attempt_id", value = history ? id : attempt?.attempt_id ?? "";
		block.responses = this.db.prepare(`SELECT response_json FROM responses WHERE ${selected}=? ORDER BY received_at,response_id`).all(value).map((row) => object(row.response_json));
		block.assessments = this.db.prepare(`SELECT assessment_json FROM assessments JOIN responses USING(response_id) WHERE ${selected}=? AND revision=(SELECT max(revision) FROM assessments AS latest WHERE latest.response_id=assessments.response_id)`).all(value).map((row) => object(row.assessment_json));
		return blockSchema.parse(block);
	}
	write(path, raw) {
		if (path.startsWith(".study/textbooks/")) return this.textbooks.write(path, raw);
		if (path === ".study/settings.json") {
			const settings = termSettingsSchema.parse(raw);
			if (!settings.learnerId) throw new Error("A Student profile requires a learner ID.");
			this.db.prepare("INSERT INTO learners VALUES(?,?,?) ON CONFLICT(learner_id) DO UPDATE SET display_name=excluded.display_name").run(settings.learnerId, settings.profile.nickname ?? null, settings.updatedAt);
			this.db.prepare("INSERT INTO terms(term_id,learner_id,label,grade,settings_json,row_revision) VALUES(?,?,?,?,?,?) ON CONFLICT(term_id) DO UPDATE SET label=excluded.label,grade=excluded.grade,settings_json=excluded.settings_json,row_revision=excluded.row_revision").run(settings.termId, settings.learnerId, `${settings.profile.schoolYear} ${settings.profile.term}`, settings.profile.grade, json$1(settings), settings.revision);
			this.db.prepare("INSERT INTO workspace_settings VALUES(1,?,?,?,1) ON CONFLICT(singleton) DO UPDATE SET learner_id=excluded.learner_id,active_term_id=excluded.active_term_id,row_revision=workspace_settings.row_revision+1").run(hash(this.workspace), settings.learnerId, settings.termId);
			return;
		}
		if (path.startsWith(".study/requests/")) {
			const request = requestSchema.parse(raw), id = `course-${request.id}`;
			if (this.db.prepare("SELECT request_json FROM courses WHERE course_id=?").get(id)) {
				this.db.prepare("UPDATE courses SET request_json=? WHERE course_id=?").run(json$1(request), id);
				return;
			}
			const book = this.db.prepare("SELECT * FROM books WHERE book_id=?").get(request.selection.bookId);
			if (!book?.index_json || book.directory_hash !== request.selection.indexSha256) throw new Error("Refresh the reviewed chapter directory.");
			const selected = knowledgeIndexSchema.parse(JSON.parse(String(book.index_json))).lessons.filter((chapter) => "unit" in request.selection.target ? chapter.unit === request.selection.target.unit : chapter.id === request.selection.target.lessonId);
			if (!selected.length) throw new Error("Select at least one chapter.");
			this.db.prepare("INSERT INTO courses(course_id,request_key,request_hash,requested_term_id,conversation_id,title,subject,selection_json,state,server_url,created_at,request_json) VALUES(?,?,?,?,?,?,?,?,'admitted','',?,?)").run(id, hash(json$1([request.sessionId, request.requestId])), request.hash, request.termId, request.sessionId, request.title, request.subject, json$1(request.selection), request.createdAt, json$1(request));
			for (const [position, chapter] of selected.entries()) this.db.prepare("INSERT INTO course_chapters VALUES(?,?,?,?,?,?,?)").run(id, `${request.selection.bookId}:${chapter.id}`, request.selection.bookId, book.directory_revision, chapter.title, chapter.unit, position + 1);
			return;
		}
		if (path === ".study/openmaic-lessons.json") {
			for (const lesson of lessonFileSchema.parse(raw).lessons) {
				const prior = this.db.prepare("SELECT * FROM courses WHERE course_id=?").get(lesson.id);
				if (!prior) throw new Error("Admit a course before preparing it.");
				const stored = {
					...lesson,
					...lesson.questionPlan ? { questionPlan: {
						...lesson.questionPlan,
						questions: void 0
					} } : {}
				};
				if (!prior.sealed_at && lesson.questionPlan) {
					this.db.prepare("DELETE FROM question_sources WHERE course_id=?").run(lesson.id);
					this.db.prepare("DELETE FROM course_questions WHERE course_id=?").run(lesson.id);
					for (const [position, question] of lesson.questionPlan.questions.entries()) {
						this.db.prepare("INSERT INTO course_questions(course_id,question_id,position,type,prompt,options_json,answer_json,explanation,criterion_json,capability_json,max_points) VALUES(?,?,?,?,?,?,?,?,?,?,1)").run(lesson.id, question.id, position + 1, question.type, question.question, json$1(question.options), json$1(question.answer), question.analysis, json$1({ planned: question }), json$1({ target: lesson.questionPlan.target }));
						let found = false;
						for (const page of this.db.prepare("SELECT pages.page_id,files.* FROM course_chapters JOIN chapter_pages USING(chapter_id,book_id) JOIN pages USING(page_id,book_id) JOIN files ON files.file_id=pages.markdown_file_id WHERE course_id=?").all(lesson.id)) {
							const bytes = materialBytes(this.workspace, String(page.relative_path)), offset = bytes.indexOf(Buffer.from(question.sourceQuote));
							if (offset < 0) continue;
							this.db.prepare("INSERT INTO question_sources VALUES(?,?,?,?,?,?,?)").run(lesson.id, question.id, page.page_id, offset, offset + Buffer.byteLength(question.sourceQuote), page.sha256, bytes.length);
							found = true;
						}
						if (!found) throw new Error("A question must quote its selected textbook pages.");
					}
				} else if (lesson.questionPlan && json$1(lesson.questionPlan.questions) !== json$1(this.lesson(lesson.id)?.questionPlan?.questions)) throw new Error("The submitted question plan is frozen.");
				const state = prior.published_at ? "published" : lesson.status === "generating" ? "generating" : lesson.status === "ready" ? "review" : lesson.status === "failed" ? "failed" : "draft";
				this.db.prepare("UPDATE courses SET lesson_json=?,title=?,server_url=?,external_learner_key=?,external_job_id=?,classroom_id=?,state=?,error=?,row_revision=row_revision+1 WHERE course_id=?").run(json$1(stored), lesson.title, lesson.base, lesson.learnerKey ?? prior.external_learner_key ?? null, lesson.jobId ?? null, lesson.classroomId ?? null, state, lesson.error ?? null, lesson.id);
			}
			return;
		}
		if (path.startsWith(".study/blocks/")) {
			const block = blockSchema.parse(raw);
			if (!this.db.prepare("SELECT * FROM courses WHERE course_id=?").get(block.id)) throw new Error("A course block requires an admitted course.");
			const { questions, responses, assessments, ...metadata } = block;
			for (const question of questions) {
				if (!question.openmaic?.snapshot) throw new Error("A course question requires its original classroom snapshot.");
				const snapshot = officialQuestionSchema.parse(question.openmaic.snapshot);
				const row = this.db.prepare("SELECT question_id,capability_json FROM course_questions WHERE course_id=? AND prompt=? AND type=?").all(block.id, snapshot.question, snapshot.type).find((row) => {
					const plan = courseQuestionPlanSchema.shape.questions.element.parse(object(this.db.prepare("SELECT criterion_json FROM course_questions WHERE course_id=? AND question_id=?").get(block.id, row.question_id).criterion_json).planned);
					return json$1(plan.answer) === json$1(snapshot.answer) && json$1(plan.options) === json$1(snapshot.options ?? []) && plan.analysis === (snapshot.analysis ?? "");
				});
				if (!row) throw new Error("Generated classroom changed a planned question.");
				const current = object(row.capability_json);
				if (json$1(current.academic) !== json$1(question)) this.db.prepare("UPDATE course_questions SET capability_json=?,scene_id=?,external_question_id=?,external_snapshot_json=? WHERE course_id=? AND question_id=?").run(json$1({
					...current,
					academic: question
				}), question.openmaic.sceneId, question.openmaic.questionId, json$1(question.openmaic), block.id, row.question_id);
			}
			this.db.prepare("UPDATE courses SET block_json=? WHERE course_id=?").run(json$1(metadata), block.id);
			for (const response of responses) this.saveResponse(block.id, response);
			for (const assessment of assessments) this.saveAssessment(assessment);
			return;
		}
		if (path.startsWith(".study/activity-context/")) {
			this.db.prepare("INSERT INTO storage_metadata VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(path, json$1(raw));
			return;
		}
		throw new Error("This path is not a Student entity.");
	}
	saveResponse(courseId, response) {
		const saved = this.db.prepare("SELECT response_json FROM responses WHERE response_id=?").get(response.id);
		if (saved) {
			if (String(saved.response_json) !== json$1(response)) throw new Error("Original answer cannot change.");
			return;
		}
		if (response.source?.kind !== "openmaic") throw new Error("Course answers require an original classroom submission.");
		const source = response.source;
		const sessionId = hash(json$1([courseId, source.attemptId]));
		const event = this.db.prepare("SELECT attempt_id FROM source_records WHERE session_id=? AND record_id=?").get(sessionId, source.submission.id);
		if (!event?.attempt_id) throw new Error("The original submission has no verified study context.");
		const question = this.db.prepare("SELECT question_id FROM course_questions WHERE course_id=? AND scene_id=? AND external_question_id=?").get(courseId, source.sceneId, source.questionId);
		if (!question) throw new Error("Unknown course question.");
		const count = this.db.prepare("SELECT count(*) AS count FROM responses WHERE attempt_id=? AND question_id=?").get(event.attempt_id, question.question_id);
		this.db.prepare("INSERT INTO responses(response_id,attempt_id,course_id,question_id,submission_no,source_session_id,source_record_id,raw_answer_json,assistance,answer_date_json,received_at,response_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(response.id, event.attempt_id, courseId, question.question_id, Number(count.count) + 1, sessionId, source.submission.id, json$1(source.submittedAnswer), response.assistance, json$1(response.answerDate), Date.now(), json$1(response));
	}
	saveAssessment(assessment) {
		const previous = this.db.prepare("SELECT * FROM assessments WHERE response_id=? ORDER BY revision DESC LIMIT 1").get(assessment.responseId);
		if (previous?.assessment_json === json$1(assessment)) return;
		const response = this.db.prepare("SELECT * FROM responses WHERE response_id=?").get(assessment.responseId);
		if (!response) throw new Error("Save the original answer before its assessment.");
		const receipt = assessment.contentReviewId ? this.db.prepare("SELECT * FROM review_receipts WHERE receipt_id=?").get(assessment.contentReviewId) : void 0;
		const accepted = receipt?.status === "passed" && assessment.result !== "unassessed";
		const maximum = Number(this.db.prepare("SELECT max_points FROM course_questions WHERE course_id=? AND question_id=?").get(response.course_id, response.question_id).max_points);
		const revision = Number(previous?.revision ?? 0) + 1;
		this.db.prepare("INSERT INTO assessments(response_id,revision,request_key,source_session_id,official_record_id,input_hash,result,earned_points,state,feedback,receipt_id,created_at,assessment_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(assessment.responseId, revision, hash(json$1([revision, assessment])), response.source_session_id, assessment.official?.recordId ?? null, receipt?.input_hash ?? hash(json$1(assessment)), assessment.result, accepted ? assessment.result === "correct" ? maximum : assessment.result === "partial" ? assessment.official?.result?.earned ?? 0 : 0 : null, accepted ? "accepted" : "pending", assessment.feedback, receipt?.receipt_id ?? null, Date.now(), json$1(assessment));
	}
};
//#endregion
//#region lib/types/records/store.js
/** Protected entity storage with document projections for the existing Student client. */
const json = JSON.stringify;
/** Fresh v2 database; prior versions are rejected without changing their records. */
var StudentRecordStore = class {
	path;
	workspace;
	db;
	documents;
	constructor(path, workspace = dirname(path)) {
		this.path = path;
		this.workspace = workspace;
		mkdirSync(dirname(path), {
			recursive: true,
			mode: 448
		});
		if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw new Error("Student database must not be a symbolic link.");
		this.db = new DatabaseSync(path);
		chmodSync(path, 384);
		try {
			const version = this.db.prepare("PRAGMA user_version").get()?.user_version;
			if (version !== 0 && version !== 2) throw new Error("Student requires a fresh v2 database. The existing database is unchanged; use a new workspace.");
			if (version === 0) {
				const source = fileURLToPath(new URL("./schema.sql", import.meta.url)), bundled = fileURLToPath(new URL("../schema.sql", import.meta.url));
				this.db.exec(readFileSync(existsSync(source) ? source : bundled, "utf8"));
			}
			this.db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
		} catch (error) {
			this.db.close();
			throw error;
		}
		this.documents = new StudentDocuments(this.db, workspace);
	}
	close() {
		this.db.close();
	}
	verifyIntegrity() {
		if (this.db.prepare("PRAGMA integrity_check").get()?.integrity_check !== "ok" || this.db.prepare("PRAGMA foreign_key_check").all().length) throw new Error("Student database integrity check failed.");
	}
	get initialized() {
		return true;
	}
	/** Reuse the learner's existing school term when returning to it. */
	term(learnerId, schoolYear, term) {
		const row = this.db.prepare("SELECT term_id FROM terms WHERE learner_id=? AND json_extract(settings_json,'$.profile.schoolYear')=? AND json_extract(settings_json,'$.profile.term')=?").get(learnerId, schoolYear, term);
		return row ? String(row.term_id) : void 0;
	}
	/** Read original submissions across every study for synchronization. */
	courseHistory(id) {
		return this.documents.block(id, true);
	}
	/** Recover a validated review without depending on account credentials. */
	review(id) {
		const row = this.db.prepare("SELECT verdict_json FROM review_receipts WHERE receipt_id=?").get(id);
		return row ? JSON.parse(String(row.verdict_json)) : void 0;
	}
	/** Read or save bounded provider job metadata for the admitted course. */
	job(id, payload) {
		if (payload !== void 0 && !this.db.prepare("UPDATE courses SET job_json=? WHERE course_id=?").run(json(payload), id).changes) throw new Error("Unknown course generation job.");
		const row = this.db.prepare("SELECT job_json FROM courses WHERE course_id=?").get(id);
		return row?.job_json ? JSON.parse(String(row.job_json)) : void 0;
	}
	/** Claim the original question capture once for its course. */
	questionCapture(key, payload) {
		if (payload !== void 0) {
			const owner = z.object({ binding: z.object({ blockId: z.string() }) }).parse(payload);
			if (!this.db.prepare("UPDATE courses SET capture_key=?,capture_json=COALESCE(capture_json,?) WHERE course_id=? AND (capture_key IS NULL OR capture_key=?)").run(key, json(payload), owner.binding.blockId, key).changes) throw new Error("Unknown or conflicting classroom capture.");
		}
		const row = this.db.prepare("SELECT capture_json FROM courses WHERE capture_key=?").get(key);
		return row?.capture_json ? JSON.parse(String(row.capture_json)) : void 0;
	}
	read(path) {
		const source = /^\.study\/course-sources\/(.+)\.md$/u.exec(path);
		if (source) return {
			path,
			body: this.documents.source(source[1]),
			revision: 1
		};
		const value = this.documents.read(path);
		if (value === void 0) return void 0;
		return {
			path,
			body: json(value),
			revision: Number(this.db.prepare("SELECT revision FROM record_revisions WHERE path=?").get(path)?.revision ?? 1)
		};
	}
	rows(prefix = ".study/") {
		return this.db.prepare("SELECT path FROM record_revisions WHERE substr(path,1,?)=? ORDER BY path").all(prefix.length, prefix).flatMap((row) => {
			const value = this.read(String(row.path));
			return value ? [value] : [];
		});
	}
	transaction(operation) {
		this.db.exec("BEGIN IMMEDIATE");
		try {
			const result = operation();
			this.db.exec("COMMIT");
			return result;
		} catch (error) {
			this.db.exec("ROLLBACK");
			throw error;
		}
	}
	commit(changes, snapshot) {
		this.transaction(() => {
			if (snapshot && json(this.rows().map(({ path, revision }) => ({
				path,
				revision
			}))) !== json(snapshot)) throw new Error("Student records changed during validation. Retry the original operation.");
			const paths = /* @__PURE__ */ new Set();
			for (const change of changes) {
				if (!formalRecordPath(change.path) || change.path.split("/").some((part) => part === ".." || part === ".")) throw new Error("Invalid Student record path.");
				if (Buffer.byteLength(change.body) > 8388608 || paths.has(change.path)) throw new Error("Duplicate or oversized Student record.");
				paths.add(change.path);
				const current = this.db.prepare("SELECT revision FROM record_revisions WHERE path=?").get(change.path);
				if ((current ? String(current.revision) : null) !== change.expected) throw new Error("Student records changed. Read the current entity before continuing.");
			}
			for (const change of changes) {
				this.documents.write(change.path, JSON.parse(change.body));
				this.db.prepare("INSERT INTO record_revisions VALUES(?,1) ON CONFLICT(path) DO UPDATE SET revision=revision+1").run(change.path);
			}
		});
	}
	/** Persist a Host-produced review receipt. */
	receipt(kind, review) {
		this.db.prepare("INSERT INTO review_receipts VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(receipt_id) DO NOTHING").run(review.reviewId, kind, review.inputHash, review.policy, review.model, review.status, json(review), review.checkedAt);
	}
	/** Seal the reviewed plan before submitting the external generation request. */
	seal(id, input, review, learnerKey) {
		this.transaction(() => {
			this.receipt("plan", review);
			const { source: _source, ...metadata } = input;
			this.db.prepare("UPDATE courses SET generation_input_json=?,plan_input_hash=?,plan_receipt_id=?,external_learner_key=?,sealed_at=?,state='submitting' WHERE course_id=? AND sealed_at IS NULL").run(json(metadata), review.inputHash, review.reviewId, learnerKey, Date.now(), id);
		});
	}
	/** Publish the exact reviewed classroom after binding its original questions. */
	publish(id, input, review) {
		this.transaction(() => {
			this.receipt("course", review);
			if (review.status === "passed") this.db.prepare("UPDATE courses SET course_input_hash=?,course_receipt_id=?,classroom_snapshot_json=?,published_at=?,state='published' WHERE course_id=? AND published_at IS NULL").run(review.inputHash, review.reviewId, json(input.content), Date.now(), id);
			else this.db.prepare("UPDATE courses SET state='rejected' WHERE course_id=? AND published_at IS NULL").run(id);
		});
	}
	published(id) {
		const row = this.db.prepare("SELECT classroom_snapshot_json FROM courses WHERE course_id=? AND state='published'").get(id);
		return row ? z.object({ contentHash: z.string() }).parse(JSON.parse(String(row.classroom_snapshot_json))) : void 0;
	}
	/** Continue a local study or explicitly create a retake with the same external identity. */
	start(id, repeat, heads) {
		return this.transaction(() => {
			const current = this.db.prepare("SELECT attempt_id,state FROM study_attempts WHERE course_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1").get(id);
			if (current && (current.state === "starting" || !repeat && ["active", "paused"].includes(String(current.state)))) return String(current.attempt_id);
			if (current?.state === "active") this.db.prepare("UPDATE study_attempts SET state='paused' WHERE attempt_id=?").run(current.attempt_id);
			const course = this.db.prepare("SELECT requested_term_id,learner_id FROM courses JOIN terms ON term_id=requested_term_id WHERE course_id=?").get(id);
			if (!course) throw new Error("Unknown course.");
			const attempt = randomUUID();
			this.db.prepare("INSERT INTO study_attempts(attempt_id,learner_id,term_id,course_id,launch_key,state,progress_json,created_at) VALUES(?,?,?,?,?,'starting',?,?)").run(attempt, course.learner_id, course.requested_term_id, id, randomUUID(), json({ heads }), Date.now());
			return attempt;
		});
	}
	opened(attemptId) {
		this.db.prepare("UPDATE study_attempts SET state='active',started_at=COALESCE(started_at,created_at) WHERE attempt_id=? AND state IN ('starting','active','paused')").run(attemptId);
	}
	finish(attemptId) {
		this.db.prepare("UPDATE study_attempts SET state='completed',completed_at=? WHERE attempt_id=? AND started_at IS NOT NULL AND state<>'completed'").run(Date.now(), attemptId);
	}
	/** Save original events before deriving responses, retaining their initial study association. */
	capture(id, read) {
		this.transaction(() => {
			const owner = this.db.prepare("SELECT learner_id,external_learner_key FROM courses JOIN terms ON term_id=requested_term_id WHERE course_id=?").get(id);
			if (!owner?.external_learner_key) throw new Error("Course provider identity is unresolved.");
			const attempts = this.db.prepare("SELECT * FROM study_attempts WHERE course_id=? AND started_at IS NOT NULL ORDER BY created_at DESC,rowid DESC").all(id);
			for (const session of read.sessions ?? []) {
				const sessionId = recordHash(json([id, session.id]));
				this.db.prepare("INSERT INTO source_sessions(session_id,course_id,learner_id,external_learner_key,external_session_id,kind) VALUES(?,?,?,?,?,'quizAttempt') ON CONFLICT(session_id) DO NOTHING").run(sessionId, id, owner.learner_id, owner.external_learner_key, session.id);
				for (const record of session.records) {
					const prior = this.db.prepare("SELECT payload_hash FROM source_records WHERE session_id=? AND record_id=?").get(sessionId, record.id), digest = recordHash(json(record));
					if (prior) {
						if (prior.payload_hash !== digest) throw new Error("An original classroom event changed.");
						continue;
					}
					const attempt = attempts.find((attempt) => {
						const progress = z.object({ heads: z.object({ attempts: z.array(z.object({
							attemptId: z.string(),
							seq: z.number()
						})) }) }).parse(JSON.parse(String(attempt.progress_json)));
						return record.seq > (progress.heads.attempts.find((head) => head.attemptId === session.id)?.seq ?? -1);
					});
					this.db.prepare("INSERT INTO source_records VALUES(?,?,?,?,?,?,?,?,?,?)").run(sessionId, record.id, record.seq, record.payload.phase, record.sceneId ?? null, json(record), digest, record.createdAt, Date.now(), attempt?.attempt_id ?? null);
				}
				this.db.prepare("UPDATE source_sessions SET captured_through=? WHERE session_id=?").run(session.records.at(-1)?.seq ?? -1, sessionId);
			}
		});
	}
	results(courseId) {
		return this.db.prepare("SELECT study_attempts.*,study_results.* FROM study_attempts LEFT JOIN study_results USING(attempt_id) WHERE (? IS NULL OR study_attempts.course_id=?) ORDER BY study_attempts.created_at DESC,study_attempts.rowid DESC").all(courseId ?? null, courseId ?? null).map((row) => z.object({
			attempt_id: z.string(),
			course_id: z.string(),
			state: z.string(),
			started_at: z.number().nullable(),
			correct_count: z.number().nullable(),
			question_count: z.number().nullable(),
			pending_count: z.number().nullable(),
			submission_count: z.number().nullable(),
			earned_points: z.number().nullable(),
			max_points: z.number().nullable()
		}).parse(row));
	}
	/** Read an attempt's answer and grading history, including pending revisions. */
	result(attemptId) {
		const attempt = this.results().find((row) => row.attempt_id === attemptId);
		if (!attempt) return void 0;
		return {
			attempt,
			answers: this.db.prepare("SELECT response_id,prompt,raw_answer_json FROM responses JOIN course_questions USING(course_id,question_id) WHERE attempt_id=? ORDER BY course_questions.position,submission_no").all(attemptId).map((row) => ({
				responseId: String(row.response_id),
				question: String(row.prompt),
				rawAnswer: z.union([z.string(), z.array(z.string())]).parse(JSON.parse(String(row.raw_answer_json))),
				assessments: this.db.prepare("SELECT revision,result,state,feedback FROM assessments WHERE response_id=? ORDER BY revision").all(row.response_id).map((value) => z.object({
					revision: z.number(),
					result: z.string(),
					state: z.string(),
					feedback: z.string()
				}).parse(value))
			}))
		};
	}
	chapterCourses(bookId) {
		return this.db.prepare("SELECT course_id AS id,substr(chapter_id,?) AS chapterId,courses.title,state FROM course_chapters JOIN courses USING(course_id) WHERE book_id=? ORDER BY courses.created_at DESC").all(bookId.length + 2, bookId).map((row) => z.object({
			id: z.string(),
			chapterId: z.string(),
			title: z.string(),
			state: z.string()
		}).parse(row));
	}
	studiedSubmission(courseId, sessionId, recordId) {
		return !!this.db.prepare("SELECT 1 FROM source_records WHERE session_id=? AND record_id=? AND attempt_id IS NOT NULL").get(recordHash(json([courseId, sessionId])), recordId);
	}
	async backup(destination) {
		await backup(this.db, destination);
	}
	materialFiles() {
		const files = this.db.prepare("SELECT relative_path AS path,sha256,byte_length AS size FROM files").all().map((row) => z.object({
			path: z.string(),
			sha256: z.string(),
			size: z.number()
		}).parse(row));
		for (const row of this.rows(".study/textbooks/")) {
			if (!row.path.endsWith("/page.json")) continue;
			const page = z.object({ candidate: z.object({
				path: z.string(),
				assets: z.array(z.object({ path: z.string() }))
			}).optional() }).parse(JSON.parse(row.body));
			for (const path of page.candidate ? [page.candidate.path, ...page.candidate.assets.map((asset) => asset.path)] : []) {
				if (files.some((file) => file.path === path)) continue;
				const bytes = materialBytes(this.workspace, path);
				files.push({
					path,
					sha256: createHash("sha256").update(bytes).digest("hex"),
					size: bytes.length
				});
			}
		}
		return files;
	}
	files(source) {
		const { cache: _cache, remove: _remove, ...uncached } = source;
		return {
			...uncached,
			courseRecords: true,
			stat: async (path, signal) => {
				signal.throwIfAborted();
				if (!formalRecordPath(path) && !path.startsWith(".study/course-sources/")) return source.stat(path, signal);
				const row = this.read(path);
				return row ? {
					type: "file",
					size: Buffer.byteLength(row.body),
					targetKey: `${this.path}:${path}`,
					version: String(row.revision)
				} : void 0;
			},
			list: async (path, signal) => {
				signal.throwIfAborted();
				const entries = /* @__PURE__ */ new Map();
				if (!formalRecordPath(`${path}/`)) for (const entry of await source.list(path, signal)) entries.set(entry.name, entry.type === "directory" ? "directory" : "file");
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
				if (!formalRecordPath(path) && !path.startsWith(".study/course-sources/")) return source.read(path, signal, limit);
				const row = this.read(path);
				if (!row || Buffer.byteLength(row.body) > limit) throw new Error("Missing or oversized Student record.");
				return Buffer.from(row.body);
			},
			write: async (path, body, intent, signal) => {
				signal.throwIfAborted();
				if (!formalRecordPath(path)) {
					if (!source.write) throw new Error("Workspace writes are unavailable.");
					return source.write(path, body, intent, signal);
				}
				this.commit([{
					path,
					body,
					expected: "version" in intent ? String(intent.version) : null
				}]);
				return String(this.read(path).revision);
			}
		};
	}
};
/** Content fingerprints and stable workspace keys share SHA-256. */
function recordHash(body) {
	return createHash("sha256").update(body).digest("hex");
}
/** Only entity metadata enters SQLite; textbook bytes remain workspace files. */
function formalRecordPath(path) {
	return /^\.study\/(?:settings\.json|openmaic-lessons\.json|(?:blocks|requests|activity-context)\/.*|textbooks\/[^/]+\/(?:(?:book|knowledge|processing)\.json|pages\/[^/]+\/page\.json|(?:processing|reviews)\/[a-zA-Z0-9_./-]+\.json))$/u.test(path);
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
export { uploadSchema as _, StudentRecordStore as a, knowledgeGenerationSchema as c, TextbookError as d, bookSchema as f, textbookId as g, textbookCommand as h, StudyBackupRetention as i, knowledgeIndexSchema as l, processingSchema as m, workspaceStudyFiles as n, recordHash as o, pageSchema as p, StudyReadCacheOwner as r, materialBytes as s, applicationStudyFiles as t, knowledgeLessonSelectionSchema as u };
