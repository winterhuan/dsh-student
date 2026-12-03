/** Compact native entry to the same authorized operations as the Client and CLI. */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { courseOperation } from './courses.ts'

/** Register course authoring and recovery without exposing SQL or formal file mutation. */
export function registerCourseTool(ctx: Context): void {
  ctx.effect(() => ctx.tools.register(defineTool({
    name: 'study_course',
    description: 'Manage saved interactive courses through the Host. list/read find requests and retained source; schema gives draft formats; profile/prepare accept a draft file; continue generates or reviews the same course; sync saves original answers before reviewing grades. migrate/backup/restore manage SQLite; restore preserves newer records. Never edit formal learning files.',
    parameters: {
      action: { type: 'string', required: true, enum: ['list', 'read', 'validate', 'schema', 'profile', 'prepare', 'continue', 'sync', 'migrate', 'backup', 'restore'], description: 'Explicit business operation. Reads never start models or migrate.' },
      id: { type: 'string', description: 'Saved request or lesson identity; backup identity for restore; course (default) or profile for schema.' },
      draftPath: { type: 'string', description: 'Workspace-relative JSON draft for profile or prepare; obtain schema first.' },
    },
    output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    isConcurrencySafe: () => false,
    execute: (args, exec) => courseOperation(exec, args),
  })), 'student: course operations')
}
