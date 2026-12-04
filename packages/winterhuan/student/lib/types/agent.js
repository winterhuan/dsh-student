import { createStudySkillProvider } from "./skill-provider.js";
import { registerCourseTool } from "./records/tool.js";
import * as OpenmaicAgent from "./openmaic/agent.js";
export const name = 'student-agent';
export const inject = ['skills', 'tools', 'systemPrompt'];
/** Register domain Skills and tools for the preset lifetime.
 * @param context - preset-scoped host services.
 */
export function apply(context) {
    context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), 'student: skills');
    context.systemPrompt.section({ name: 'student-panel', order: 45, text: 'Load study for a course selected in the textbook library. Use study_course continue with its id. The Host uploads the selected material. Open the classroom and read its official results from the course list.' });
    registerCourseTool(context);
    context.plugin(OpenmaicAgent);
}
//# sourceMappingURL=agent.js.map