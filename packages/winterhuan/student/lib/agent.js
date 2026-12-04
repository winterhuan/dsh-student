import { n as courseOperation } from "./courses-aENEgAOa.js";
import { a as courseGenerationOptionsSchema, i as COURSE_REQUIREMENT_LIMIT, r as boundedOpenmaicOperation, s as lessonSchema } from "./connection-rdz2nb_g.js";
import "node:module";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BUNDLED_SKILL_RANK } from "@deepseek-ai/dsh-skill";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { z } from "zod";
import { setTimeout } from "node:timers/promises";
import { apply as apply$1 } from "./openmaic/lib/index.js";
//#region \0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!no_symbols) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return target;
};
//#endregion
//#region lib/types/skill-provider.js
/** Provide the study skill from the installed package. */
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
/** Register read-only course discovery for selected textbook generation. */
function registerCourseTool(ctx) {
	ctx.effect(() => ctx.tools.register(defineTool({
		name: "study_course",
		description: "Find saved textbook courses or read their selected material, user requirements and local generation state.",
		parameters: {
			action: {
				type: "string",
				required: true,
				enum: ["list", "read"],
				description: "list finds courses; read returns the selection and saved state."
			},
			id: {
				type: "string",
				description: "Course id from the textbook library."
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
//#region lib/types/openmaic/agent.js
/** Reuse official tools and prompts; bind generation to Student attachments and durable jobs. */
var agent_exports = /* @__PURE__ */ __exportAll({
	apply: () => apply$2,
	inject: () => inject$1,
	name: () => name$1
});
const name$1 = "student-openmaic-agent";
const inject$1 = [
	"llm",
	"studentOpenmaic",
	"tools",
	"skills",
	"systemPrompt"
];
const inputSchema = courseGenerationOptionsSchema.extend({
	blockId: z.string().min(1).max(160),
	requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT)
});
/** Retain the official generation contract, adding the selected Student course identity. */
function apply$2(ctx) {
	const provider = ctx.get("studentOpenmaic");
	const tools = new Proxy(ctx.tools, { get(target, key, receiver) {
		if (key === "register") return (tool) => {
			if (tool.name !== "openmaic_generate") return target.register(tool);
			const parameters = z.object({
				properties: z.record(z.string(), z.unknown()),
				required: z.array(z.string())
			}).parse(tool.parameters);
			return target.register({
				...tool,
				parameters: {
					...tool.parameters,
					properties: {
						...parameters.properties,
						blockId: {
							type: "string",
							description: "Course id from the textbook selection. Reuse it when retrying or resuming generation."
						}
					},
					required: [...parameters.required, "blockId"]
				},
				async execute(raw, exec) {
					const { blockId, ...options } = inputSchema.parse(raw);
					return boundedOpenmaicOperation(exec.signal, provider.maxWaitMs, async (signal) => {
						const execution = {
							...exec,
							signal
						};
						let lesson = lessonSchema.parse(await courseOperation(execution, {
							action: "continue",
							id: blockId,
							...options
						}));
						while (lesson.status === "generating") {
							await setTimeout(provider.pollIntervalMs, void 0, { signal });
							lesson = lessonSchema.parse(await courseOperation(execution, {
								action: "continue",
								id: blockId
							}));
						}
						if (lesson.status !== "ready" || !lesson.classroomId || !lesson.url) throw new Error(`OpenMAIC generation failed. Retry the same course ${blockId}.`);
						return `Classroom ID: ${lesson.classroomId}\nClassroom URL:\n${lesson.url}`;
					});
				}
			});
		};
		return Reflect.get(target, key, receiver);
	} });
	apply$1(new Proxy(ctx, { get(target, key, receiver) {
		return key === "tools" ? tools : Reflect.get(target, key, receiver);
	} }), {
		baseUrl: provider.connection.baseUrl,
		pollIntervalMs: provider.pollIntervalMs,
		maxWaitMs: provider.maxWaitMs
	});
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
		text: "Load study for a course selected in the textbook library. Generate it with openmaic_generate and its course id. The Host attaches the selected material and saves the classroom. The course list opens classrooms and reads official results."
	});
	registerCourseTool(context);
	context.plugin(agent_exports);
}
//#endregion
export { apply, inject, name };
