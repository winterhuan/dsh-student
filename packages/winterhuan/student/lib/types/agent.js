import { createStudySkillProvider } from "./skill-provider.js";
import { registerCourseTool } from "./records/tool.js";
import { registerStudyTools } from "./tools.js";
import { registerContentReview } from "./content-review-tool.js";
import { registerNativeCapture } from "./native-capture.js";
import * as OpenmaicAgent from "./openmaic/agent.js";
export const name = 'student-agent';
export const inject = ['skills', 'tools', 'systemPrompt'];
/** Register domain Skills and tools for the preset lifetime.
 * @param context - preset-scoped host services.
 */
export function apply(context) {
    context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), 'student: skills');
    context.systemPrompt.section({ name: 'student-panel', order: 45, text: 'For interactive courses, load study and use study_course list/read to find the accepted request and retained textbook source. Write teaching drafts only; study_course profile/prepare/continue/sync owns formal records, review and recovery. Never edit formal learning files or SQLite. Preserve original answers and unknown facts. Navigation, help and generated examples are not learner answers. The new course path does not require a daily plan. Legacy records remain available through study_status.' });
    registerNativeCapture(context);
    registerStudyTools(context);
    registerCourseTool(context);
    registerContentReview(context);
    context.plugin(OpenmaicAgent);
}
//# sourceMappingURL=agent.js.map