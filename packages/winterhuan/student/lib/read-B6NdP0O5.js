import { S as processingSchema, b as bookSchema, v as knowledgeIndexSchema, w as textbookId, x as pageSchema, y as TextbookError } from "./generation-CTOTI3f6.js";
import { link, lstat, mkdir, open, realpath, unlink } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { constants as constants$1 } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import sharp from "sharp";
import { fromMarkdown } from "mdast-util-from-markdown";
//#region lib/types/textbooks/store.js
/** Durable Markdown revisions, original photos and compare-and-swap page records. */
const root = ".study/textbooks";
const maxPhotoBytes = 20971520;
const signal = () => new AbortController().signal;
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const bookPath = (id) => `${root}/${textbookId.parse(id)}`;
const pagePath = (bookId, pageId) => `${bookPath(bookId)}/pages/${textbookId.parse(pageId)}`;
/** A workspace-bound store. Metadata writes use the existing DSH filesystem CAS. */
var TextbookStore = class {
	workspace;
	files;
	constructor(workspace, files) {
		this.workspace = workspace;
		this.files = files;
	}
	/** Read contained processing metadata together with its CAS observation. */
	async record(path, parse) {
		if (!/^\.study\/textbooks\/[a-zA-Z0-9_./-]+$/u.test(path) || path.split("/").includes("..")) throw new TextbookError("invalid", "非法课本记录路径");
		const observed = await this.files.stat(path, signal());
		return {
			observed,
			value: observed ? parse(JSON.parse(Buffer.from(await this.files.read(path, signal(), 2097152)).toString("utf8"))) : void 0
		};
	}
	/** Publish processing metadata against the exact observed file; stale writers must reread. */
	async saveRecord(path, value, observed) {
		if (!/^\.study\/textbooks\/[a-zA-Z0-9_./-]+$/u.test(path) || path.split("/").includes("..")) throw new TextbookError("invalid", "非法课本记录路径");
		if (!this.files.write) throw new TextbookError("unavailable", "课本工作区不可写");
		const text = JSON.stringify(value, null, 2) + "\n";
		if (Buffer.byteLength(text) > 2097152) throw new TextbookError("invalid", "课本记录超过 2 MB");
		await this.files.write(path, text, observed ? {
			kind: "replaceIfVersion",
			version: observed.version
		} : { kind: "createIfAbsent" }, signal());
	}
	/** Current processing task, including failures retained across restarts. */
	async processing(bookId) {
		return (await this.record(`${bookPath(bookId)}/processing.json`, processingSchema.parse)).value;
	}
	/** A replaced task cannot publish progress or overwrite its successor. */
	async saveProcessing(job) {
		const path = `${bookPath(job.bookId)}/processing.json`;
		const prior = await this.record(path, processingSchema.parse);
		if (prior.value?.id !== job.id) throw new TextbookError("conflict", "课本处理任务已改变");
		await this.saveRecord(path, processingSchema.parse({
			...job,
			updatedAt: Date.now()
		}), prior.observed);
	}
	async load(path, parse) {
		const observed = await this.files.stat(path, signal());
		if (!observed) return void 0;
		const bytes = await this.files.read(path, signal(), 2097152);
		return {
			value: parse(JSON.parse(Buffer.from(bytes).toString("utf8"))),
			version: observed.version
		};
	}
	async write(path, value, version) {
		if (!this.files.write) throw new TextbookError("unavailable", "课本工作区不可写。");
		try {
			await this.files.write(path, JSON.stringify(value, null, 2) + "\n", version ? {
				kind: "replaceIfVersion",
				version: version.version
			} : { kind: "createIfAbsent" }, signal());
		} catch (error) {
			if (error instanceof Error && "code" in error && ["FS_STALE_VERSION", "FS_NOT_OBSERVED"].includes(String(error.code))) throw new TextbookError("conflict", "内容已更新，请刷新后重试。");
			throw error;
		}
	}
	async updateBook(book, expected) {
		const path = `${bookPath(book.id)}/book.json`;
		const observed = await this.files.stat(path, signal());
		const current = await this.book(book.id);
		if (!observed || current.revision !== expected) throw new TextbookError("conflict", "课本信息已更新，请刷新。");
		await this.write(path, {
			...book,
			revision: expected + 1
		}, observed);
		return this.book(book.id);
	}
	/** Read a book without modifying its metadata. */
	async book(id) {
		const record = await this.load(`${bookPath(id)}/book.json`, bookSchema.parse);
		if (!record || record.value.id !== id) throw new TextbookError("missing", "课本不存在。");
		return record.value;
	}
	/** Read a page, verifying its stored ownership matches the requested path. */
	async page(bookId, pageId) {
		const record = await this.load(`${pagePath(bookId, pageId)}/page.json`, pageSchema.parse);
		if (!record || record.value.id !== pageId || record.value.bookId !== bookId) throw new TextbookError("missing", "课本页面不存在。");
		const owned = `${pagePath(bookId, pageId)}/`;
		for (const path of [record.value.original, ...[record.value.content, record.value.candidate].flatMap((content) => content ? [content.path, ...content.assets.map((asset) => asset.path)] : [])]) if (!path.startsWith(owned) || path.split("/").includes("..")) throw new TextbookError("invalid", "页面引用了不属于它的文件。");
		return record.value;
	}
	/** List committed books; temporary/orphaned files are not records. */
	async books() {
		const entries = await this.files.list(root, signal());
		const books = [];
		for (const entry of entries) if (entry.type === "directory" && textbookId.safeParse(entry.name).success) {
			if (await this.load(`${bookPath(entry.name)}/book.json`, bookSchema.parse)) books.push(await this.book(entry.name));
		}
		return books.sort((a, b) => a.title.localeCompare(b.title));
	}
	/** List committed pages in capture order; unnumbered pages have their own positions. */
	async pages(bookId) {
		await this.book(bookId);
		const entries = await this.files.list(`${bookPath(bookId)}/pages`, signal());
		const pages = [];
		for (const entry of entries) if (entry.type === "directory" && textbookId.safeParse(entry.name).success) {
			if (await this.load(`${pagePath(bookId, entry.name)}/page.json`, pageSchema.parse)) pages.push(await this.page(bookId, entry.name));
		}
		return pages.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
	}
	/** Resolve only generated textbook paths; reject symlinks before opening binary files. */
	async binaryPath(path, create) {
		if (!path.startsWith(`${root}/`) || path.split("/").some((part) => !/^[a-zA-Z0-9_.-]+$/u.test(part) || part === ".." || part === ".")) throw new TextbookError("invalid", "非法课本文件路径。");
		const cwd = await realpath(this.workspace);
		const parts = path.split("/");
		let parent = cwd;
		for (const part of parts.slice(0, -1)) {
			parent = join(parent, part);
			if (create) try {
				await mkdir(parent);
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
			}
			const info = await lstat(parent);
			if (!info.isDirectory() || info.isSymbolicLink()) throw new TextbookError("invalid", "课本目录不能是符号链接。");
		}
		const local = relative(cwd, await realpath(parent));
		if (local === ".." || local.startsWith(`..${sep}`)) throw new TextbookError("invalid", "文件超出学习工作区。");
		return join(parent, parts.at(-1));
	}
	/** Publish immutable bytes before updating the metadata pointer; failed writes leave no accepted page. */
	async put(path, bytes) {
		if (bytes.byteLength > maxPhotoBytes) throw new TextbookError("invalid", "课本文件不能超过 20 MB，请缩小插图区域后重试。");
		const target = await this.binaryPath(path, true);
		const temp = join(dirname(target), `pending-${randomUUID()}`);
		const file = await open(temp, constants$1.O_WRONLY | constants$1.O_CREAT | constants$1.O_EXCL | constants$1.O_NOFOLLOW, 384);
		try {
			await file.writeFile(bytes);
			await file.sync();
		} finally {
			await file.close();
		}
		try {
			try {
				await link(temp, target);
			} catch (error) {
				if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
				if (hash(await this.bytes(path)) !== hash(bytes)) throw new TextbookError("conflict", "文件标识已被不同内容使用。");
			}
		} finally {
			await unlink(temp);
		}
	}
	/** Read a bounded original/asset/revision selected from a validated page record. */
	async bytes(path) {
		const file = await open(await this.binaryPath(path, false), constants$1.O_RDONLY | constants$1.O_NOFOLLOW);
		try {
			const stat = await file.stat();
			if (!stat.isFile() || stat.size > maxPhotoBytes) throw new TextbookError("invalid", "课本文件类型或大小不合法。");
			return await file.readFile();
		} finally {
			await file.close();
		}
	}
	/** Update one record with a caller-observed revision and filesystem version. */
	async savePage(page, expected) {
		const path = `${pagePath(page.bookId, page.id)}/page.json`;
		const observed = await this.files.stat(path, signal());
		const current = await this.page(page.bookId, page.id);
		if (!observed || current.revision !== expected) throw new TextbookError("conflict", "页面已有新修订，手机上的修改已保留，请核对后再保存。");
		const next = pageSchema.parse({
			...page,
			revision: expected + 1,
			updatedAt: Date.now()
		});
		await this.write(path, next, observed);
		return next;
	}
	/** Receive original bytes idempotently; decoding precedes durable acceptance. */
	async upload(request, bytes) {
		const book = await this.book(request.bookId);
		if (!bytes.length || bytes.length > maxPhotoBytes) throw new TextbookError("invalid", "照片须为 1 字节至 20 MB。");
		const path = pagePath(request.bookId, request.pageId);
		const existing = await this.load(`${path}/page.json`, pageSchema.parse);
		if (existing) {
			if (existing.value.sha256 !== hash(bytes)) throw new TextbookError("conflict", "页面 ID 已用于其他照片。");
			return existing.value;
		}
		const meta = await sharp(bytes, {
			limitInputPixels: 6e7,
			failOn: "error"
		}).metadata();
		if (!meta.width || !meta.height || ![
			"jpeg",
			"png",
			"webp"
		].includes(meta.format ?? "") || (meta.pages ?? 1) !== 1) throw new TextbookError("invalid", "只接受单张 JPEG、PNG 或 WebP 照片。");
		const normalized = await sharp(bytes, { limitInputPixels: 6e7 }).rotate().png().toBuffer({ resolveWithObject: true });
		const original = `${path}/original.${meta.format === "jpeg" ? "jpg" : meta.format}`;
		await this.put(original, bytes);
		const page = {
			format: 1,
			id: request.pageId,
			bookId: request.bookId,
			position: request.position,
			printedPage: request.printedPage,
			sha256: hash(bytes),
			original,
			mediaType: `image/${meta.format}`,
			width: normalized.info.width,
			height: normalized.info.height,
			revision: 1,
			status: "received",
			updatedAt: Date.now()
		};
		if (book.confirmedAt !== void 0) await this.updateBook({
			...book,
			confirmedAt: void 0
		}, book.revision);
		await this.write(`${path}/page.json`, page);
		return page;
	}
	/** Save cropped illustrations and a Markdown revision without replacing an existing human edit. */
	async parsed(page, markdown, issues, crops) {
		const current = await this.page(page.bookId, page.id);
		if (current.job?.id !== page.job?.id || current.status !== "parsing" || current.excluded) throw new TextbookError("conflict", "解析任务已被替换。");
		const base = pagePath(page.bookId, page.id);
		const id = randomUUID();
		const normalized = await sharp(await this.bytes(page.original), { limitInputPixels: 6e7 }).rotate().png().toBuffer();
		const assets = [];
		for (const [i, crop] of crops.entries()) {
			if (crop.left + crop.width > page.width || crop.top + crop.height > page.height) throw new TextbookError("invalid", "插图区域超出页面。");
			const path = `${base}/assets/${id}-${i + 1}.png`;
			await this.put(path, await sharp(normalized).extract(crop).png().toBuffer());
			assets.push({
				path,
				...crop
			});
		}
		markdown = markdown.replace(/asset:(\d+)\b/gu, (reference, number) => assets[Number(number) - 1] ? `../assets/${id}-${number}.png` : reference);
		this.validateMarkdown(markdown, assets);
		const content = {
			path: `${base}/revisions/${id}.md`,
			assets,
			issues,
			source: "agent"
		};
		await this.put(content.path, Buffer.from(markdown));
		return this.savePage({
			...current,
			status: "review",
			error: void 0,
			...current.content ? { candidate: content } : { content }
		}, current.revision);
	}
	validateMarkdown(markdown, assets) {
		if (!markdown.trim() || Buffer.byteLength(markdown) > 262144) throw new TextbookError("invalid", "正文不能为空或超过 256 KB。");
		const allowed = new Set(assets.map((asset) => `../assets/${asset.path.split("/").at(-1)}`));
		function validate(node) {
			if (node.type === "html" || node.type === "imageReference" || node.type === "image" && !allowed.has(node.url)) throw new TextbookError("invalid", "请使用本页已保存的配图，正文不接受 HTML 或外部图片。");
			if ((node.type === "link" || node.type === "definition") && !/^https?:\/\//u.test(node.url) && !allowed.has(node.url)) throw new TextbookError("invalid", "链接只能使用 http(s) 地址或本页配图。");
			if ("children" in node) for (const child of node.children) validate(child);
		}
		for (const node of fromMarkdown(markdown).children) validate(node);
	}
	/** Apply a bounded user command; provider failures do not block photo admission. */
	async command(command, model) {
		if (command.action === "list") return { books: await this.books() };
		if (command.action === "create") {
			const path = `${bookPath(command.id)}/book.json`;
			const existing = await this.load(path, bookSchema.parse);
			if (existing) {
				if (existing.value.title !== command.title || existing.value.subject !== command.subject || existing.value.expectedPages !== command.expectedPages) throw new TextbookError("conflict", "课本 ID 已存在。");
				return { book: existing.value };
			}
			const book = {
				format: 1,
				id: command.id,
				title: command.title,
				subject: command.subject,
				expectedPages: command.expectedPages,
				revision: 1
			};
			await this.write(path, book);
			return { book };
		}
		const book = await this.book(command.bookId);
		if (command.action === "book") {
			const processing = await this.processing(book.id);
			return {
				book,
				pages: await this.pages(book.id),
				...processing ? { processing } : {}
			};
		}
		if (command.action === "process") {
			const path = `${bookPath(book.id)}/processing.json`;
			const prior = await this.record(path, processingSchema.parse);
			if (prior.value?.id === command.requestId) return {
				book,
				processing: prior.value
			};
			const processing = {
				format: 1,
				id: command.requestId,
				bookId: book.id,
				model,
				state: "queued",
				updatedAt: Date.now(),
				completedPages: 0,
				totalPages: 0,
				retryUncertain: command.retryUncertain
			};
			await this.saveRecord(path, processing, prior.observed);
			return {
				book,
				processing
			};
		}
		if (command.action === "configure") return { book: await this.updateBook({
			...book,
			title: command.title,
			expectedPages: command.expectedPages,
			confirmedAt: void 0
		}, command.revision) };
		if (command.action === "complete") {
			const pages = (await this.pages(book.id)).filter((page) => !page.excluded);
			const originals = pages.filter((page) => !page.duplicateOf);
			const duplicatesValid = new Set(originals.map((page) => page.sha256)).size === originals.length && pages.every((page) => !page.duplicateOf || originals.some((original) => original.id === page.duplicateOf && original.sha256 === page.sha256));
			if (!book.expectedPages || pages.length !== book.expectedPages || pages.some((page, index) => page.position !== index + 1 || page.status !== "confirmed" || page.candidate) || !duplicatesValid) throw new TextbookError("invalid", "请先确认总页数、补齐缺页、处理重复照片并逐页校对。");
			return { book: await this.updateBook({
				...book,
				confirmedAt: Date.now()
			}, command.revision) };
		}
		const page = await this.page(book.id, command.pageId);
		if (command.action === "page") return {
			page,
			...page.content ? { markdown: (await this.bytes(page.content.path)).toString("utf8") } : {},
			...page.candidate ? { candidateMarkdown: (await this.bytes(page.candidate.path)).toString("utf8") } : {}
		};
		if (command.action === "queue" && command.requestId && page.job?.id === command.requestId) return { page };
		if (command.revision !== page.revision) throw new TextbookError("conflict", "页面已更新，请先同步并核对修订。");
		if (book.confirmedAt !== void 0) await this.updateBook({
			...book,
			confirmedAt: void 0
		}, book.revision);
		if (command.action === "exclude") return { page: await this.savePage({
			...page,
			excluded: command.excluded,
			status: page.status === "parsing" || page.status === "queued" ? "received" : page.status
		}, page.revision) };
		if (command.action === "duplicate") {
			if (command.duplicateOf) {
				const original = await this.page(book.id, command.duplicateOf);
				if (original.id === page.id || original.excluded || original.duplicateOf || original.sha256 !== page.sha256) throw new TextbookError("invalid", "请选择同一本书中未排除的相同原图页面");
			}
			return { page: await this.savePage({
				...page,
				duplicateOf: command.duplicateOf ?? void 0
			}, page.revision) };
		}
		if (command.action === "queue") {
			if (page.excluded) throw new TextbookError("invalid", "请先恢复此页面，再重新解析。");
			if (page.status === "queued" || page.status === "parsing") return { page };
			return { page: await this.savePage({
				...page,
				status: "queued",
				job: {
					id: command.requestId ?? randomUUID(),
					model
				},
				error: void 0
			}, page.revision) };
		}
		const previous = command.useCandidate ? page.candidate : page.content;
		if (!previous) throw new TextbookError("invalid", "页面尚无可校对的解析结果。");
		this.validateMarkdown(command.markdown, previous.assets);
		const content = {
			...previous,
			path: `${pagePath(book.id, page.id)}/revisions/${randomUUID()}.md`,
			source: "manual",
			issues: command.confirm ? [] : previous.issues
		};
		await this.put(content.path, Buffer.from(command.markdown));
		return {
			page: await this.savePage({
				...page,
				content,
				candidate: void 0,
				position: command.position,
				printedPage: command.printedPage,
				status: command.confirm ? "confirmed" : "review",
				error: void 0
			}, page.revision),
			markdown: command.markdown
		};
	}
};
//#endregion
//#region lib/types/knowledge/read.js
/** Resolve an explicit lesson against a current reviewed index and confirmed pages.
* @param books - Independently read catalog.
* @param selection - Observed book, lesson and index fingerprint.
* @returns Exact lesson sources; throws when the selection needs refreshing or proofreading.
*/
function selectedKnowledgeLesson(books, selection) {
	const { book, lessons } = selectedGenerationScope(books, {
		...selection,
		target: { lessonId: selection.lessonId }
	});
	const lesson = lessons[0];
	if (lesson.pageIds.some((id) => !book.pages.some((page) => page.id === id && page.status === "confirmed" && page.hasContent))) throw new TextbookError("conflict", "本课还有待校对页面，请先核对原页");
	return {
		book: book.book,
		lesson,
		indexSha256: selection.indexSha256,
		pages: lesson.pageIds.map((id) => book.index.pages.find((page) => page.id === id)),
		concepts: book.index.concepts.filter((concept) => concept.sources.some((source) => source.lessonId === lesson.id))
	};
}
/** Resolve the selected chapter or unit against the exact directory shown by the library. */
function selectedGenerationScope(books, selection) {
	const book = books.find((item) => item.book.id === selection.bookId);
	const { target } = selection;
	const lessons = book?.index?.lessons.filter((item) => !item.supplemental && ("unit" in target ? item.unit === target.unit : item.id === target.lessonId));
	if (!book || book.indexState !== "current" || book.index?.review.candidateSha256 !== selection.indexSha256 || !lessons?.length) throw new TextbookError("conflict", "课文目录已改变或尚未审核，请刷新后重新选择");
	return {
		book,
		lessons
	};
}
/** Read navigation or one exact page revision without activating a tutor or changing records. */
async function readKnowledge(workspace, files, request, signal) {
	const store = new TextbookStore(workspace, files);
	signal.throwIfAborted();
	if (request.kind === "catalog") {
		const books = [];
		for (const book of await store.books()) {
			signal.throwIfAborted();
			const pages = (await store.pages(book.id)).filter((page) => !page.excluded);
			const entry = {
				book,
				pages: pages.map((page) => ({
					id: page.id,
					position: page.position,
					printedPage: page.printedPage,
					revision: page.revision,
					status: page.status,
					hasContent: !!page.content
				})),
				index: null,
				indexState: "missing"
			};
			const path = `.study/textbooks/${book.id}/knowledge.json`;
			if (await files.stat(path, signal)) try {
				const index = knowledgeIndexSchema.parse(JSON.parse(Buffer.from(await files.read(path, signal, 2097152)).toString("utf8")));
				if (index.bookId !== book.id) throw new TextbookError("invalid", "知识目录不属于当前课本");
				const hash = (text) => createHash("sha256").update(text).digest("hex");
				if (index.review.candidateSha256 !== hash(JSON.stringify({
					bookId: index.bookId,
					pages: index.pages,
					lessons: index.lessons,
					concepts: index.concepts
				}))) throw new TextbookError("invalid", "知识目录与审核记录不一致，请重新审核");
				let current = index.pages.length === pages.length;
				for (const source of index.pages) {
					const page = pages.find((page) => page.id === source.id);
					if (!page || page.sha256 !== source.sha256 || (page.content?.path ?? "") !== source.contentPath || page.position !== source.position) {
						current = false;
						break;
					}
					if (hash(page.content ? (await store.bytes(page.content.path)).toString("utf8") : "") !== source.contentSha256) {
						current = false;
						break;
					}
				}
				entry.index = index;
				entry.indexState = current ? index.review.minimumScore >= index.review.threshold ? "current" : "unreviewed" : "stale";
			} catch (error) {
				signal.throwIfAborted();
				entry.indexState = "invalid";
				entry.error = error instanceof TextbookError ? error.message : "知识目录无法读取，请重新生成目录";
			}
			books.push(entry);
		}
		return {
			kind: "catalog",
			books
		};
	}
	const page = await store.page(textbookId.parse(request.bookId), textbookId.parse(request.pageId));
	if (page.excluded || page.revision !== request.revision) throw new TextbookError("conflict", "课页已更新，请刷新知识库");
	if (request.kind === "page") return {
		kind: "page",
		page,
		markdown: page.content ? (await store.bytes(page.content.path)).toString("utf8") : ""
	};
	const path = request.image === "original" ? page.original : page.content?.assets[request.index]?.path;
	if (!path || !Number.isSafeInteger(request.index) || request.index < 0) throw new TextbookError("missing", "课页图片不存在");
	const bytes = await store.bytes(path);
	if (request.image === "original" && createHash("sha256").update(bytes).digest("hex") !== page.sha256) throw new TextbookError("conflict", "原页图片与课本记录不一致，请重新导入并审核");
	return {
		kind: "image",
		data: bytes.toString("base64"),
		mediaType: request.image === "original" ? page.mediaType : "image/png"
	};
}
//#endregion
export { TextbookStore as i, selectedGenerationScope as n, selectedKnowledgeLesson as r, readKnowledge as t };
