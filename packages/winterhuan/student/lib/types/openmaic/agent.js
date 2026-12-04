/** Reuse official tools and prompts; bind generation to Student attachments and durable jobs. */
import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';
import { courseOperation } from "../records/courses.js";
import { COURSE_REQUIREMENT_LIMIT, courseGenerationOptionsSchema, lessonSchema } from "../openmaic.js";
import { boundedOpenmaicOperation } from "./connection.js";
import { apply as officialApply } from '@openmaic/dsh-openmaic';
export const name = 'student-openmaic-agent';
export const inject = ['llm', 'studentOpenmaic', 'tools', 'skills', 'systemPrompt'];
const inputSchema = courseGenerationOptionsSchema.extend({
    blockId: z.string().min(1).max(160),
    requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT),
});
/** Retain the official generation contract, adding the selected Student course identity. */
export function apply(ctx) {
    const provider = ctx.get('studentOpenmaic');
    const tools = new Proxy(ctx.tools, { get(target, key, receiver) {
            if (key === 'register')
                return (tool) => {
                    if (tool.name !== 'openmaic_generate')
                        return target.register(tool);
                    const parameters = z.object({ properties: z.record(z.string(), z.unknown()), required: z.array(z.string()) }).parse(tool.parameters);
                    return target.register({
                        ...tool,
                        parameters: {
                            ...tool.parameters,
                            properties: { ...parameters.properties, blockId: { type: 'string', description: 'Course id from the textbook selection. Reuse it when retrying or resuming generation.' } },
                            required: [...parameters.required, 'blockId'],
                        },
                        async execute(raw, exec) {
                            const { blockId, ...options } = inputSchema.parse(raw);
                            return boundedOpenmaicOperation(exec.signal, provider.maxWaitMs, async (signal) => {
                                const execution = { ...exec, signal };
                                let lesson = lessonSchema.parse(await courseOperation(execution, { action: 'continue', id: blockId, ...options }));
                                while (lesson.status === 'generating') {
                                    await setTimeout(provider.pollIntervalMs, undefined, { signal });
                                    lesson = lessonSchema.parse(await courseOperation(execution, { action: 'continue', id: blockId }));
                                }
                                if (lesson.status !== 'ready' || !lesson.classroomId || !lesson.url)
                                    throw new Error(`OpenMAIC generation failed. Retry the same course ${blockId}.`);
                                return `Classroom ID: ${lesson.classroomId}\nClassroom URL:\n${lesson.url}`;
                            });
                        },
                    });
                };
            return Reflect.get(target, key, receiver);
        } });
    officialApply(new Proxy(ctx, { get(target, key, receiver) { return key === 'tools' ? tools : Reflect.get(target, key, receiver); } }), { baseUrl: provider.connection.baseUrl, pollIntervalMs: provider.pollIntervalMs, maxWaitMs: provider.maxWaitMs });
}
//# sourceMappingURL=agent.js.map