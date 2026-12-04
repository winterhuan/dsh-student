/** Compact native entry to the same authorized operations as the course list. */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { courseOperation } from './courses.ts'

/** Register course authoring and recovery without exposing SQL or formal file mutation. */
export function registerCourseTool(ctx: Context): void {
  ctx.effect(() => ctx.tools.register(defineTool({
    name: 'study_course',
    description: 'Generate an admitted textbook course. List or read the selection, then continue its id. The Host attaches the selected pages.',
    parameters: {
      action: { type: 'string', required: true, enum: ['list', 'read', 'continue'], description: 'list finds courses; read returns saved state; continue starts or refreshes the same generation job.' },
      id: { type: 'string', description: 'Course id from the textbook library.' },
      requirement: { type: 'string', description: 'Teaching goal and user instructions for initial generation.' },
    },
    output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    isConcurrencySafe: () => false,
    execute: (args, exec) => courseOperation(exec, args),
  })), 'student: course operations')
}
