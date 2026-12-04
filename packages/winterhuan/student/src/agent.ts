/** Learning capabilities scoped to the owning Agent preset and native children. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-skill'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { createStudySkillProvider } from './skill-provider.ts'
import { registerCourseTool } from './records/tool.ts'
import * as OpenmaicAgent from './openmaic/agent.ts'

export const name = 'student-agent'
export const inject = ['skills', 'tools', 'systemPrompt']

/** Register domain Skills and tools for the preset lifetime.
 * @param context - preset-scoped host services.
 */
export function apply(context: Context): void {
  context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), 'student: skills')
  context.systemPrompt.section({ name: 'student-panel', order: 45, text: 'Load study for a course selected in the textbook library. Use study_course continue with its id. The Host uploads the selected material. Open the classroom and read its official results from the course list.' })
  registerCourseTool(context)
  context.plugin(OpenmaicAgent)
}
