/** Reuse the fixed official bundle; adapt only its account and generation transport. */
import { courseOperation } from "../records/courses.js";
import { apply as officialApply } from '@openmaic/dsh-openmaic';
import { defineTool } from '@deepseek-ai/dsh-tools';
export const name = 'student-openmaic-agent';
export const inject = ['llm', 'studentOpenmaic', 'tools', 'skills', 'systemPrompt'];
/** Official render/widget/slide and four bundled skills retain their original implementations. */
export function apply(ctx) {
    const generate = defineTool({
        name: 'openmaic_generate',
        description: 'Generate or resume the official classroom for a saved textbook selection.',
        parameters: {
            blockId: { type: 'string', required: true, description: 'Saved course id from the Student library.' },
            requirement: { type: 'string', description: 'Teaching instructions for the first submission.' },
        },
        output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        isConcurrencySafe: () => true,
        async execute(args, exec) {
            return courseOperation(exec, { action: 'continue', id: args.blockId, requirement: args.requirement });
        },
    });
    const tools = new Proxy(ctx.tools, { get(target, key, receiver) {
            if (key === 'register')
                return (tool) => target.register(tool.name === 'openmaic_generate' ? generate : tool);
            return Reflect.get(target, key, receiver);
        } });
    const systemPrompt = new Proxy(ctx.systemPrompt, { get(target, key, receiver) {
            if (key === 'section')
                return (section) => target.section(section.name === 'tool:dsh-openmaic' ? { ...section, text: 'Use openmaic_generate for a complete classroom. It returns the official job identity promptly; continue the same job, Host-owned study_course operations save its metadata. Create interactive courses from the selected textbook. Inline widgets, slides and cards are optional explanations inside the conversation. Use study_course continue with the selected course id and optional teaching instructions. Student attaches the textbook material. Load the matching authoring skill first.' } : section);
            return Reflect.get(target, key, receiver);
        } });
    officialApply(new Proxy(ctx, { get(target, key, receiver) { if (key === 'tools')
            return tools; if (key === 'systemPrompt')
            return systemPrompt; return Reflect.get(target, key, receiver); } }), { baseUrl: ctx.get('studentOpenmaic').connection.baseUrl });
}
//# sourceMappingURL=agent.js.map