import { a as localReviewInput, c as selectedGenerationScope, i as LocalContentReviewer, l as selectedKnowledgeLesson, n as courseOperation, o as agent_exports, s as readKnowledge, u as TextbookStore } from "./courses-W22vAv7k.js";
import { j as canonical, t as readWorkspace } from "./read-DLlsrgAj.js";
import { t as applicationStudyFiles } from "./application-Cd1Tlpjw.js";
import { f as readStudentWorkspace, g as nativeMessageHash, i as courseReviewModel } from "./generation-CpMDRPf9.js";
import { a as queryWorkspace } from "./queries-CAQxcT5q.js";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BUNDLED_SKILL_RANK } from "@deepseek-ai/dsh-skill";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { z } from "zod";
import { Service } from "@deepseek-ai/cordis";
import { appendPluginRecord } from "@deepseek-ai/dsh-session";
import { credentialKey } from "@deepseek-ai/dsh-credentials";
//#region lib/types/skill-provider.js
/** Provide the study Skill, teaching references and default textbook pages from the installed package. */
function createStudySkillProvider() {
	const root = fileURLToPath(new URL("../knowledge/skills/study/", import.meta.url));
	const path = `${root}SKILL.md`;
	const read = async () => {
		const source = await readFile(path, "utf8");
		const match = /^---\r?\n[\s\S]*?^description: (.+)\r?\n[\s\S]*?^---\r?\n([\s\S]*)$/mu.exec(source);
		if (!match?.[1] || !match[2]) throw new Error("study SKILL.md requires description frontmatter and a body.");
		return {
			description: match[1],
			content: match[2]
		};
	};
	const identity = {
		name: "study",
		provider: "student",
		source: "bundled",
		invocation: {
			modelInvocable: true,
			userInvocable: true
		},
		resourceBase: {
			kind: "directory",
			path: root
		},
		path
	};
	return {
		name: "student",
		async list() {
			return [{
				...identity,
				description: (await read()).description,
				rank: BUNDLED_SKILL_RANK,
				locator: pathToFileURL(path)
			}];
		},
		async get(candidate) {
			if (candidate.name !== identity.name || candidate.provider !== identity.provider || candidate.path !== path) return void 0;
			return {
				...identity,
				...await read()
			};
		}
	};
}
//#endregion
//#region lib/types/records/tool.js
/** Register course authoring and recovery without exposing SQL or formal file mutation. */
function registerCourseTool(ctx) {
	ctx.effect(() => ctx.tools.register(defineTool({
		name: "study_course",
		description: "Manage saved interactive courses through the Host. list/read find requests and retained source; schema gives draft formats; profile/prepare accept a draft file; continue generates or reviews the same course; sync saves original answers before reviewing grades. backup/restore manage the SQLite database; restore preserves newer records. Never edit formal learning files.",
		parameters: {
			action: {
				type: "string",
				required: true,
				enum: [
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
				],
				description: "Explicit business operation. results lists separate study attempts and scores; reads never start models."
			},
			id: {
				type: "string",
				description: "Saved request or lesson identity; backup identity for restore; course (default) or profile for schema."
			},
			draftPath: {
				type: "string",
				description: "Workspace-relative JSON draft for profile or prepare; obtain schema first."
			}
		},
		output: {
			schema: { type: "json" },
			render: (_args, value) => [{
				type: "text",
				text: JSON.stringify(value)
			}]
		},
		isConcurrencySafe: () => false,
		execute: (args, exec) => courseOperation(exec, args)
	})), "student: course operations");
}
//#endregion
//#region lib/types/tools.js
function boundedRead(result, paths) {
	const versions = result.versions.filter((file) => paths.includes(file.path));
	return {
		...result,
		versions: versions.slice(0, 20),
		omittedVersions: result.versions.length - Math.min(versions.length, 20),
		issues: result.issues?.slice(0, 20).map((issue) => ({
			path: issue.path.slice(0, 240),
			field: issue.field.slice(0, 240),
			rule: issue.rule.slice(0, 80),
			correction: issue.correction.slice(0, 500)
		})),
		omittedIssues: Math.max(0, (result.issues?.length ?? 0) - 20)
	};
}
/** Register the bounded read-only Student lookup in DSH's native tool runtime. */
function registerStudyTools(context) {
	context.tools.register(defineTool({
		name: "study_status",
		description: "Read Student learning history, sources and capability references. Interactive courses use study_course for saved requests and all formal writes; daily-plan is retained for historical inspection.",
		parameters: {
			kind: {
				type: "string",
				enum: [
					"status",
					"daily-plan",
					"capability-progress",
					"capabilities",
					"families",
					"knowledge-sources",
					"legacy-references",
					"learning-context",
					"files",
					"settings",
					"summary",
					"materials",
					"mistakes",
					"due",
					"pending",
					"attempts",
					"sessions",
					"progress",
					"concepts",
					"objectives",
					"relations",
					"worksheets",
					"paper-results",
					"curriculum",
					"weak",
					"elements",
					"exercises",
					"diagnose",
					"review-sheet"
				],
				description: "daily-plan returns the deterministic preview, saved arrangement, legal continuation and actual summary; capability-progress returns the shared capability/range evidence projection. status (default) returns validated status and learning context; capabilities and families page source-backed goals and canonical mothers (optional subject/id); knowledge-sources returns official curriculum sources and coverage limits; legacy-references pages pending old-ID routes and never grants mastery; learning-context returns current block/question, saved responses, pending assessment, selected scope, target facts/method and at most three seeds; files pages official file identities and paths; settings returns term setup; materials pages registered sources and lists available knowledge maps and default textbook indexes for the current profile; summary returns seven Shanghai calendar days; collections page 20 records with offset. curriculum needs subject (grade and term browse another map); elements needs subject and returns question-writing elements, exercises and the hint ladder; exercises pages shipped and workspace exercises (optional subject, unit or id/objectiveId); diagnose returns check-in plans (grade, term or unit narrow the scope); review-sheet needs subject; weak lists weak points."
			},
			offset: {
				type: "integer",
				description: "Zero-based collection offset; defaults to 0."
			},
			id: {
				type: "string",
				description: "Optional exact record ID (or objectiveId for kind=exercises) for materials, mistakes, attempts, sessions, concepts, objectives, exercises or worksheets."
			},
			lessonId: {
				type: "string",
				description: "With kind=materials and id=imported book ID, return one reviewed lesson and its exact source paths. Reuse the reading selection from the latest panel intent."
			},
			subject: {
				type: "string",
				enum: [
					"chinese",
					"math",
					"english"
				],
				description: "Optional subject filter for subject-owned records; required for kind=curriculum and kind=elements."
			},
			unit: {
				type: "string",
				description: "Optional map unit filter for kind=elements and kind=exercises; for kind=diagnose with grade/term, narrow the cross-grade plan to one unit."
			},
			grade: {
				type: "integer",
				description: "Optional grade (1 or 2) to browse another map (kind=curriculum) or build a cross-grade check-in plan (kind=diagnose); defaults to the learner profile."
			},
			term: {
				type: "string",
				enum: ["first", "second"],
				description: "Optional term for kind=curriculum and kind=diagnose; defaults to the learner profile."
			}
		},
		output: {
			schema: { type: "json" },
			render: (_args, value) => [{
				type: "text",
				text: JSON.stringify(value)
			}]
		},
		isConcurrencySafe: () => true,
		async execute(args, exec) {
			const offset = args.offset ?? 0;
			if (offset < 0) throw new Error("offset 不能为负数。");
			const { read, native: source, backupIssues } = await readStudentWorkspace(exec, void 0, void 0, args.kind === "daily-plan" && args.id && /^\d{4}-\d{2}-\d{2}$/u.test(args.id) ? args.id : void 0);
			const now = Date.now();
			const active = read.workspace?.blocks.find((block) => !block.courseSessionId && block.endedAt === void 0);
			const paths = [
				".study/settings.json",
				...read.files.filter((file) => file.file?.kind === "daily-plan").map((file) => file.path),
				...active ? [`.study/blocks/${active.id}.json`] : [],
				...read.files.filter((file) => file.file && "id" in file.file && file.file.id === args.id).map((file) => file.path)
			];
			const result = boundedRead(queryWorkspace(read, {
				...args,
				kind: args.kind ?? "status",
				offset
			}, now), paths);
			if (args.kind === "materials") {
				const store = new TextbookStore(exec.agent.session.header.cwd, applicationStudyFiles(exec));
				const books = (await store.books()).filter((book) => (!args.subject || book.subject === args.subject || book.subject === "other") && (!args.id || book.id === args.id));
				const book = args.id && books[0];
				const pages = book ? (await store.pages(book.id)).filter((page) => !page.excluded) : void 0;
				result.data = {
					...result.data ? z.record(z.string(), z.unknown()).parse(result.data) : {},
					importedTextbooks: {
						total: pages?.length ?? books.length,
						items: pages ? pages.slice(offset, offset + 20).map((page) => ({
							id: page.id,
							position: page.position,
							printedPage: page.printedPage,
							status: page.status,
							original: page.original,
							markdown: page.content?.path,
							hasCandidate: !!page.candidate
						})) : books.slice(offset, offset + 20).map((book) => ({
							...book,
							path: `.study/textbooks/${book.id}/book.json`
						})),
						nextOffset: offset + 20 < (pages?.length ?? books.length) ? offset + 20 : null,
						guide: "Use materials with id=book ID to list page Markdown paths. Read confirmed pages before tutoring. review/failed content is unverified. Importing a book does not confirm school edition, curriculum alignment or learner mastery."
					}
				};
				const generation = source.inputs.at(-1)?.intention?.generation;
				const selectedGeneration = generation?.bookId === args.id ? generation : void 0;
				if (args.lessonId || selectedGeneration) {
					if (!args.id) throw new Error("Use the imported book id with lessonId.");
					const catalog = await readKnowledge(exec.agent.session.header.cwd, applicationStudyFiles(exec), { kind: "catalog" }, exec.signal);
					const book = catalog.kind === "catalog" ? catalog.books.find((book) => book.book.id === args.id) : void 0;
					if (selectedGeneration) {
						const { book: sourceBook, lessons } = selectedGenerationScope(book ? [book] : [], selectedGeneration);
						if (!args.lessonId) result.data = {
							book: sourceBook.book,
							selectedChapters: lessons.slice(offset, offset + 20).map(({ id, unit, title }) => ({
								id,
								unit,
								title
							})),
							nextChapterOffset: offset + 20 < lessons.length ? offset + 20 : null
						};
						else {
							const lesson = lessons.find((item) => item.id === args.lessonId);
							if (!lesson) throw new Error("The requested lesson is outside the selected textbook scope.");
							const selectedPages = lesson.pageIds.slice(offset, offset + 20).map((id) => {
								const page = pages.find((item) => item.id === id);
								return {
									id,
									printedPage: page.printedPage,
									sha256: page.sha256,
									original: page.original,
									markdown: page.status === "confirmed" ? page.content?.path : void 0
								};
							});
							result.data = {
								book: sourceBook.book,
								title: lesson.title,
								selectedPages,
								nextPageOffset: offset + 20 < lesson.pageIds.length ? offset + 20 : null
							};
						}
					} else if (args.lessonId) {
						const reading = source.inputs.at(-1)?.intention?.reading;
						const selected = selectedKnowledgeLesson(book ? [book] : [], {
							bookId: args.id,
							lessonId: args.lessonId,
							indexSha256: reading?.bookId === args.id && reading.lessonId === args.lessonId ? reading.indexSha256 : book?.index?.review.candidateSha256 ?? ""
						});
						result.data = {
							...z.record(z.string(), z.unknown()).parse(result.data),
							selectedLesson: {
								...selected,
								pages: selected.pages.map((page) => ({
									...page,
									original: pages?.find((item) => item.id === page.id)?.original
								}))
							}
						};
					}
				}
			}
			if (args.kind === "files") {
				const matching = read.files.filter((file) => args.id === void 0 || file.file && "id" in file.file && file.file.id === args.id);
				result.data = {
					total: matching.length,
					items: matching.slice(offset, offset + 20).map((file) => ({
						path: file.path,
						version: file.version,
						kind: file.file?.kind,
						termId: file.file?.termId,
						...file.file && "id" in file.file ? { id: file.file.id } : {}
					})),
					nextOffset: offset + 20 < matching.length ? offset + 20 : null
				};
			}
			if (args.kind === "capability-progress" && Array.isArray(result.data)) {
				const items = result.data;
				result.data = {
					items: items.slice(offset, offset + 20),
					total: items.length,
					nextOffset: offset + 20 < items.length ? offset + 20 : null
				};
			}
			if (args.kind === "curriculum" && result.data) {
				const data = z.record(z.string(), z.unknown()).parse(result.data);
				if (data.curriculum !== null) {
					const curriculum = z.record(z.string(), z.unknown()).parse(data.curriculum);
					result.data = { curriculum: {
						...Object.fromEntries([
							"id",
							"subject",
							"grade",
							"term",
							"title",
							"basis",
							"scope",
							"units"
						].filter((key) => key in curriculum).map((key) => [key, curriculum[key]])),
						more: "Use elements with a subject and goal ID for facts/methods, or read the matching installed knowledge/curriculum JSON for the full map."
					} };
				}
			}
			const context = args.kind === "learning-context" ? result : args.kind === void 0 || args.kind === "status" ? boundedRead(queryWorkspace(read, {
				kind: "learning-context",
				...args.subject ? { subject: args.subject } : {}
			}, now), paths) : void 0;
			if (context?.data) {
				const data = z.record(z.string(), z.unknown()).parse(context.data);
				const responses = z.array(z.record(z.string(), z.unknown())).parse(data.responses);
				const saved = z.record(z.string(), z.unknown()).nullable().parse(data.savedResponse);
				const selected = responses.filter((response) => response.id === saved?.id);
				data.goalProgress = Array.isArray(data.goalProgress) ? data.goalProgress.filter((item) => item && typeof item === "object" && "id" in item && item.id === data.nextAction?.goalId).slice(0, 3) : [];
				delete data.activeQuestions;
				if (data.daily && typeof data.daily === "object") {
					const daily = data.daily;
					data.daily = {
						day: daily.day,
						phase: daily.phase,
						currentTaskId: daily.currentTaskId,
						planId: daily.saved?.id ?? null,
						revision: daily.saved?.revision ?? null,
						nextAction: daily.nextAction,
						more: "Read study_status kind=daily-plan for the arrangement and choices."
					};
				}
				delete data.responses;
				data.omittedResponses = responses.length - selected.length;
				delete data.assessments;
				context.data = data;
			}
			if (args.kind === void 0 || args.kind === "status") {
				const data = result.data ? z.record(z.string(), z.unknown()).parse(result.data) : void 0;
				if (data) result.data = Object.fromEntries([
					"phase",
					"profile",
					"interests",
					"interestFocus",
					"time",
					"openmaic",
					"unconfirmedSubjects",
					"recommendation",
					"weakPoints",
					"dueToday"
				].filter((key) => key in data).map((key) => [key, data[key]]));
			}
			const native = {
				status: source.status,
				cut: source.cut,
				inputs: source.inputs.slice(-1),
				admissions: source.admissions.slice(-3),
				omitted: source.omitted + Math.max(0, source.inputs.length - 1),
				omittedAdmissions: source.omittedAdmissions + Math.max(0, source.admissions.length - 3),
				reason: source.reason
			};
			const payload = {
				...result,
				native,
				backupIssues: backupIssues.slice(0, 20).map((issue) => ({
					path: issue.path.slice(0, 240),
					field: issue.field.slice(0, 240),
					rule: issue.rule.slice(0, 80),
					correction: issue.correction.slice(0, 500)
				})),
				omittedBackupIssues: Math.max(0, backupIssues.length - 20),
				...args.kind === void 0 || args.kind === "status" ? { learningContext: context } : {}
			};
			const renderedBytes = () => Buffer.byteLength(JSON.stringify([{
				type: "text",
				text: JSON.stringify(payload)
			}]));
			while (renderedBytes() > 32768 && native.inputs.length > 0) {
				native.inputs.shift();
				native.omitted += 1;
			}
			while (renderedBytes() > 32768 && native.admissions.length > 0) {
				native.admissions.shift();
				native.omittedAdmissions += 1;
			}
			if (renderedBytes() > 32768) {
				payload.data = {
					omitted: true,
					reason: "Requested records exceed the bounded tool result. Read their official files with native read.",
					paths
				};
				if (payload.learningContext) payload.learningContext.data = {
					omitted: true,
					reason: "Read the active block for full question and response content.",
					path: active ? `.study/blocks/${active.id}.json` : ".study/settings.json"
				};
			}
			while (renderedBytes() > 32768) if (payload.versions.length > 0) {
				payload.versions.pop();
				payload.omittedVersions += 1;
			} else if (payload.learningContext?.versions.length) {
				payload.learningContext.versions.pop();
				payload.learningContext.omittedVersions += 1;
			} else if (payload.issues?.length) {
				payload.issues.pop();
				payload.omittedIssues += 1;
			} else if (payload.learningContext?.issues?.length) {
				payload.learningContext.issues.pop();
				payload.learningContext.omittedIssues += 1;
			} else if (payload.backupIssues.length) {
				payload.backupIssues.pop();
				payload.omittedBackupIssues += 1;
			} else break;
			return z.json().parse(JSON.parse(JSON.stringify(payload)));
		}
	}));
}
//#endregion
//#region lib/types/content-review-tool.js
/** Register one explicit paid review operation; ordinary status reads never infer.
* @param ctx - Student Agent scope; completion and receipt storage use Host services.
*/
function registerContentReview(ctx) {
	ctx.tools.register(defineTool({
		name: "study_review",
		description: "Independently check saved local questions, answer keys, explanations and optionally one assessment against exact source material. Returns passed/rejected findings; does not edit, publish, grade or grant mastery. Uses the current model in a fresh context; identical content reuses its receipt.",
		parameters: {
			path: {
				type: "string",
				required: true,
				description: "Workspace-relative .study/blocks/<id>.json or .study/worksheets/<id>.json."
			},
			questionId: {
				type: "string",
				description: "One question ID. Default: current block question, or all worksheet questions (at most eight)."
			},
			responseId: {
				type: "string",
				description: "Also verify this saved original response and its assessment. Omit for question authoring."
			},
			assessmentPath: {
				type: "string",
				description: "Workspace-relative draft assessment JSON matching the official assessment schema. With responseId, review this draft before writing it into the official entity; omit to audit an existing assessment."
			},
			sourcePath: {
				type: "string",
				required: true,
				description: "Workspace-relative UTF-8 source snapshot, at most 48 KiB. Retain the textbook edition, page references and separately marked authored examples. Image references alone do not supply images."
			},
			sourceSha256: {
				type: "string",
				required: true,
				description: "SHA-256 of the exact source bytes read and verified against the original material."
			}
		},
		output: {
			schema: { type: "json" },
			render: (_args, result) => [{
				type: "text",
				text: JSON.stringify(result)
			}]
		},
		isConcurrencySafe: () => false,
		async execute(args, exec) {
			const credentials = ctx.get("credentials");
			if (!credentials || !ctx.get("llm")) throw new Error("Independent review requires the model and protected receipt services.");
			const files = applicationStudyFiles(exec);
			const input = await localReviewInput(files, args, exec.signal);
			const reviewer = new LocalContentReviewer({
				async load(id) {
					const record = await credentials.readRecord(credentialKey("student-content", `review-${id}`));
					return record?.kind === "grant" ? record.payload : void 0;
				},
				async save(id, payload) {
					await credentials.modifyRecord(credentialKey("student-content", `review-${id}`), async () => ({
						kind: "grant",
						payload
					}));
				}
			});
			const route = courseReviewModel(ctx, exec);
			const result = await reviewer.review(input, route.model, route.generate, exec.signal);
			if (canonical(input) !== canonical(await localReviewInput(files, args, exec.signal))) throw new Error("Learning content changed during review. Review its current saved version.");
			return {
				...result,
				detailsTruncated: result.verdict.questions.some((q) => (q.solvedAnswer?.length ?? 0) > 240 || q.reason.length > 300) || result.verdict.assessments.some((a) => a.reason.length > 300),
				verdict: {
					questions: result.verdict.questions.map((q) => ({
						...q,
						solvedAnswer: q.solvedAnswer?.slice(0, 240) ?? null,
						reason: q.reason.slice(0, 300)
					})),
					assessments: result.verdict.assessments.map((a) => ({
						...a,
						reason: a.reason.slice(0, 300)
					}))
				}
			};
		}
	}));
}
//#endregion
//#region lib/types/native-capture.js
/** Receipt-time ownership is support metadata; the agent still authors all academic records. */
/** Host-owned receipt snapshots are released on Agent disposal and Host teardown. */
var StudentNativeCapture = class extends Service {
	owners = /* @__PURE__ */ new WeakMap();
	admissions = /* @__PURE__ */ new WeakMap();
	/** @param ctx - Host lifetime owning receipt metadata. */
	constructor(ctx) {
		super(ctx, "studentNativeCapture");
		ctx.on("agent/disposed", ({ agent }) => {
			this.owners.delete(agent);
			this.admissions.delete(agent);
		});
		ctx.effect(() => () => {
			this.owners = /* @__PURE__ */ new WeakMap();
			this.admissions = /* @__PURE__ */ new WeakMap();
		});
	}
	/** @param agent - Main Agent. @returns Current receipt owner, if available. */
	owner(agent) {
		return this.owners.get(agent);
	}
	/**
	* Cache a complete independent owner publication before later user receipt.
	* @param agent - Owning main native Agent.
	* @param read - Independently read files with observed versions.
	* @returns Frozen owner and question when complete; otherwise removes cached ownership.
	*/
	remember(agent, read) {
		this.owners.delete(agent);
		const workspace = read.status === "valid" ? read.workspace : void 0;
		const block = workspace?.blocks.find((block) => !block.courseSessionId && block.endedAt === void 0);
		const question = block?.questions.find((question) => question.id === block.currentQuestionId);
		if (!workspace?.settings.learnerId || !block?.learnerId || !question || agent.session.header.parentSession || agent.session.header.origin === "subagent") return void 0;
		const paths = [".study/settings.json", `.study/blocks/${block.id}.json`];
		const versions = read.files.filter((file) => paths.includes(file.path) && file.targetKey && file.version).map((file) => ({
			path: file.path,
			targetKey: file.targetKey,
			version: file.version
		}));
		const snapshot = {
			scope: {
				learnerId: block.learnerId,
				termId: block.termId,
				blockId: block.id,
				questionId: question.id
			},
			questionSnapshot: canonical(question),
			versions
		};
		if (versions.length !== 2 || snapshot.questionSnapshot.length > 65536) return void 0;
		this.owners.set(agent, snapshot);
		return snapshot;
	}
	async refresh(agent, signal) {
		if (!agent.session.header.cwd || !agent.ctx.get("fs") || !agent.ctx.get("sandboxPolicy")) {
			this.owners.delete(agent);
			return;
		}
		let read;
		try {
			read = await readWorkspace(applicationStudyFiles({
				agent,
				signal
			}), signal);
		} catch (error) {
			this.owners.delete(agent);
			if (signal.aborted) throw error;
			return;
		}
		signal.throwIfAborted();
		return this.remember(agent, read);
	}
	/**
	* Freeze the cached owner at inbox insertion and recheck it after downstream admission hooks.
	* @param context - Student preset lifetime and native Agent events.
	*/
	register(context) {
		context.on("agent/created", async ({ agent, signal }) => {
			await this.refresh(agent, signal ?? AbortSignal.timeout(3e4));
		});
		context.on("agent/inbox/discarded", ({ agent, message }) => {
			const splice = agent.session.snapshotEvents().at(-1);
			if (splice?.type !== "agent/inbox/spliced" || splice.data.inserted.length !== 1 || splice.data.inserted[0]?.id !== message.id) this.admissions.get(agent)?.delete(message.id);
		});
		context.on("agent/inbox/inserted", ({ agent, message }) => {
			if (message.source.kind !== "user") return;
			const splice = agent.session.snapshotEvents().at(-1);
			if (splice?.type !== "agent/inbox/spliced") return;
			let pending = this.admissions.get(agent);
			if (!pending) {
				pending = /* @__PURE__ */ new Map();
				this.admissions.set(agent, pending);
			}
			const previous = pending.get(message.id);
			const messageHash = nativeMessageHash(message);
			const continuous = previous && splice.data.removedCount === 1 && splice.data.inserted.length === 1 && previous.sourceSnapshot === canonical(message.source);
			const snapshot = continuous ? previous.snapshot : agent.status === "idle" ? this.owner(agent) : void 0;
			pending.delete(message.id);
			if (snapshot) {
				if (pending.size >= 20) pending.delete(pending.keys().next().value);
				pending.set(message.id, {
					snapshot,
					messageHash,
					sourceSnapshot: canonical(message.source),
					receiptSeq: continuous && previous.messageHash === messageHash ? previous.receiptSeq : splice.seq
				});
			}
		});
		context.on("agent/pre-step", async ({ agent, messages, turn, step, signal }, next) => {
			const users = messages.filter((message) => message.source.kind === "user");
			const original = users.length === 1 ? users[0] : void 0;
			const admitted = original ? this.admissions.get(agent)?.get(original.id) : void 0;
			for (const message of users) this.admissions.get(agent)?.delete(message.id);
			const decision = await next();
			if (decision.kind !== "enter") return decision;
			const current = await this.refresh(agent, signal);
			if (original && admitted && nativeMessageHash(original) === admitted.messageHash && decision.messages.filter((message) => nativeMessageHash(message) === admitted.messageHash).length === 1 && canonical(current) === canonical(admitted.snapshot)) {
				signal.throwIfAborted();
				appendPluginRecord(agent.session, "plugin:student/native-owner", {
					...admitted.snapshot,
					sessionId: agent.session.id,
					turn,
					step,
					receiptSeq: admitted.receiptSeq,
					messageHash: admitted.messageHash
				});
			}
			return decision;
		});
	}
};
/** @param context - Student preset registering capture before Agent creation. */
function registerNativeCapture(context) {
	(context.root.get("studentNativeCapture") ?? new StudentNativeCapture(context.root)).register(context);
}
//#endregion
//#region lib/types/agent.js
const name = "student-agent";
const inject = [
	"skills",
	"tools",
	"systemPrompt"
];
/** Register domain Skills and tools for the preset lifetime.
* @param context - preset-scoped host services.
*/
function apply(context) {
	context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), "student: skills");
	context.systemPrompt.section({
		name: "student-panel",
		order: 45,
		text: "For interactive courses, load study and use study_course list/read to find the accepted request and retained textbook source. Write teaching drafts only; study_course profile/prepare/continue/sync owns formal records, review and recovery. Never edit formal learning files or SQLite. Preserve original answers and unknown facts. Navigation, help and generated examples are not learner answers. The new course path does not require a daily plan. Legacy records remain available through study_status."
	});
	registerNativeCapture(context);
	registerStudyTools(context);
	registerCourseTool(context);
	registerContentReview(context);
	context.plugin(agent_exports);
}
//#endregion
export { apply, inject, name };
