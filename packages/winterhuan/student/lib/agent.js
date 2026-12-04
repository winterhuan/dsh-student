import { n as courseOperation } from "./courses-C54VQQ3l.js";
import "node:module";
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BUNDLED_SKILL_RANK } from "@deepseek-ai/dsh-skill";
import { defineTool } from "@deepseek-ai/dsh-tools";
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
/** Register course authoring and recovery without exposing SQL or formal file mutation. */
function registerCourseTool(ctx) {
	ctx.effect(() => ctx.tools.register(defineTool({
		name: "study_course",
		description: "Generate an admitted textbook course. List or read the selection, then continue its id. The Host attaches the selected pages.",
		parameters: {
			action: {
				type: "string",
				required: true,
				enum: [
					"list",
					"read",
					"continue"
				],
				description: "list finds courses; read returns saved state; continue starts or refreshes the same generation job."
			},
			id: {
				type: "string",
				description: "Course id from the textbook library."
			},
			requirement: {
				type: "string",
				description: "Teaching goal and user instructions for initial generation."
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
/** Reuse the fixed official bundle; adapt only its account and generation transport. */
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
/** Official render/widget/slide and four bundled skills retain their original implementations. */
function apply$2(ctx) {
	const generate = defineTool({
		name: "openmaic_generate",
		description: "Generate or resume the official classroom for a saved textbook selection.",
		parameters: {
			blockId: {
				type: "string",
				required: true,
				description: "Saved course id from the Student library."
			},
			requirement: {
				type: "string",
				description: "Teaching instructions for the first submission."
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
			return courseOperation(exec, {
				action: "continue",
				id: args.blockId,
				requirement: args.requirement
			});
		}
	});
	const tools = new Proxy(ctx.tools, { get(target, key, receiver) {
		if (key === "register") return (tool) => target.register(tool.name === "openmaic_generate" ? generate : tool);
		return Reflect.get(target, key, receiver);
	} });
	const systemPrompt = new Proxy(ctx.systemPrompt, { get(target, key, receiver) {
		if (key === "section") return (section) => target.section(section.name === "tool:dsh-openmaic" ? {
			...section,
			text: "Use openmaic_generate for a complete classroom. It returns the official job identity promptly; continue the same job, Host-owned study_course operations save its metadata. Create interactive courses from the selected textbook. Inline widgets, slides and cards are optional explanations inside the conversation. Use study_course continue with the selected course id and optional teaching instructions. Student attaches the textbook material. Load the matching authoring skill first."
		} : section);
		return Reflect.get(target, key, receiver);
	} });
	apply$1(new Proxy(ctx, { get(target, key, receiver) {
		if (key === "tools") return tools;
		if (key === "systemPrompt") return systemPrompt;
		return Reflect.get(target, key, receiver);
	} }), { baseUrl: ctx.get("studentOpenmaic").connection.baseUrl });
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
		text: "Load study for a course selected in the textbook library. Use study_course continue with its id. The Host uploads the selected material. Open the classroom and read its official results from the course list."
	});
	registerCourseTool(context);
	context.plugin(agent_exports);
}
//#endregion
export { apply, inject, name };
