/** Reuse the fixed official bundle; adapt only its account and generation transport. */
import { courseOperation } from "../records/courses.js";
import { apply as officialApply } from '@openmaic/dsh-openmaic';
import { z } from 'zod';
import { defineTool } from '@deepseek-ai/dsh-tools';
import { readWorkspace } from "../files/read.js";
import { registerOpenmaicFeedback } from "./feedback-agent.js";
import { applicationStudyFiles } from "../files/application.js";
import { readLessonFile } from "../files/lessons.js";
import { validateCourseWorkspace } from "../files/course-validation.js";
import { sectionReadiness } from "../courses.js";
import { courseReviewInput, reviewedCourseRequirement } from "./review-input.js";
import { courseReviewModel } from "./review.js";
import { generationRequestSchema } from "./generation.js";
export const name = 'student-openmaic-agent';
export const inject = ['llm', 'studentOpenmaic', 'tools', 'skills', 'systemPrompt'];
/** Official render/widget/slide and four bundled skills retain their original implementations. */
export function apply(ctx) {
    registerOpenmaicFeedback(ctx);
    const generate = defineTool({
        name: 'openmaic_generate',
        description: 'Start one official OpenMAIC classroom and return its structured job identity immediately. Continue with the same learner, term, block and jobId to poll after interruption; generating and failed jobs are not learning evidence.',
        parameters: {
            learnerId: { type: 'string', required: true, description: 'Stable Student learner identity from the validated profile.' },
            termId: { type: 'string', required: true, description: 'Original learning term identity.' },
            blockId: { type: 'string', required: true, description: 'Original active learning block identity. One generated classroom per block.' },
            requirement: { type: 'string', description: 'Concrete goal, scope, gaps and teaching activity. Required for the initial submission.' },
            jobId: { type: 'string', description: 'Original returned job identity when continuing. Never replace it after timeout.' },
            language: { type: 'string', enum: ['zh-CN', 'en-US'], description: 'Classroom language.' },
            enableWebSearch: { type: 'boolean', description: 'Search factual sources for this lesson.' },
            enableImageGeneration: { type: 'boolean', description: 'Generate slide images.' },
            enableVideoGeneration: { type: 'boolean', description: 'Generate lesson video.' },
            enableTTS: { type: 'boolean', description: 'Generate spoken narration.' },
            agentMode: { type: 'string', enum: ['default', 'generate'], description: 'Official classroom generation mode.' },
        },
        output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        isConcurrencySafe: () => true,
        async execute(args, exec) {
            if (exec.agent?.ctx.get('studentRecords')?.current(exec.agent.session.header.cwd))
                return courseOperation(exec, { action: 'continue', id: args.blockId });
            return generateCourse(ctx, args, exec);
        },
    });
    const tools = new Proxy(ctx.tools, { get(target, key, receiver) {
            if (key === 'register')
                return (tool) => target.register(tool.name === 'openmaic_generate' ? generate : tool);
            return Reflect.get(target, key, receiver);
        } });
    const systemPrompt = new Proxy(ctx.systemPrompt, { get(target, key, receiver) {
            if (key === 'section')
                return (section) => target.section(section.name === 'tool:dsh-openmaic' ? { ...section, text: 'Use openmaic_generate for a complete classroom. It returns the official job identity promptly; continue the same job, Host-owned study_course operations save its metadata. Create interactive courses from the selected textbook. Inline widgets, slides and cards are optional explanations inside the conversation. Read study and submit teaching drafts through study_course prepare; questions receive independent review. study_course continue reviews and publishes the exact classroom; study_course sync preserves original answers before reviewing grades. Load the matching authoring skill first.' } : section);
            return Reflect.get(target, key, receiver);
        } });
    officialApply(new Proxy(ctx, { get(target, key, receiver) { if (key === 'tools')
            return tools; if (key === 'systemPrompt')
            return systemPrompt; return Reflect.get(target, key, receiver); } }), { baseUrl: ctx.get('studentOpenmaic').connection.baseUrl });
}
/** Generate or resume the original reviewed classroom; shared by Host and native tools. */
export async function generateCourse(ctx, args, exec) {
    const request = generationRequestSchema.parse(args);
    const workspace = exec.agent?.session.header.cwd;
    if (!workspace)
        throw new Error('OpenMAIC requires the current Student workspace.');
    const read = await readWorkspace(applicationStudyFiles(exec), exec.signal);
    const settings = z.object({ learnerId: z.string(), termId: z.string() }).safeParse(read.workspace?.settings);
    if (!settings.success || settings.data.learnerId !== request.learnerId || settings.data.termId !== request.termId || !read.workspace?.blocks.some(block => block.id === request.blockId))
        throw new Error('Confirm the original Student learner, term and learning block before generating or continuing a classroom.');
    if (request.requirement && !request.jobId) {
        const lessons = await readLessonFile(applicationStudyFiles(exec), exec.signal);
        const lesson = lessons.file?.lessons.find(item => item.blockId === request.blockId && item.learnerId === request.learnerId && item.termId === request.termId);
        if (!lesson?.purpose || !lesson.teaching || lessons.status !== 'valid' || !read.workspace || validateCourseWorkspace(lessons.file, read.workspace).length)
            throw new Error('Save and validate the unit section or explicitly chosen foundational lesson and full teaching plan before submission. Read references/unit-courses.md.');
        const course = lessons.file.courses?.find(item => item.id === lesson.course?.id);
        if (lesson.course && (!course || sectionReadiness(course, lesson.course.sectionId) !== 'ready'))
            throw new Error('Confirm the material and school position before generating this section.');
        if (request.requirement !== lesson.requirement)
            throw new Error('Use the saved teaching requirement without replacing the original request.');
        const input = await courseReviewInput(applicationStudyFiles(exec), workspace, lesson, lessons.file, exec.signal);
        request.requirement = reviewedCourseRequirement(input);
        const model = courseReviewModel(ctx, exec);
        const review = await ctx.get('studentOpenmaic').reviewer(workspace).review(input, model.model, model.generate, exec.signal);
        if (review.status !== 'passed')
            return { status: 'review-rejected', submitted: false, lessonId: lesson.id, reviewId: review.reviewId, issues: review.issues };
        request.reviewId = review.reviewId;
        const latest = await readLessonFile(applicationStudyFiles(exec), exec.signal);
        if (latest.observation?.version !== lessons.observation?.version || latest.observation?.targetKey !== lessons.observation?.targetKey)
            throw new Error('The lesson changed during review. Read the current version before submission.');
        await courseReviewInput(applicationStudyFiles(exec), workspace, lesson, lessons.file, exec.signal);
        const identity = await ctx.get('studentOpenmaic').connection.identity(exec.signal);
        ctx.get('studentRecords')?.current(workspace).seal(lesson.id, input, review, identity.learnerKey);
    }
    if ((request.requirement?.length ?? 0) > 8000)
        throw new Error('Keep the saved requirement and teaching plan within 8000 characters in total before submitting.');
    return z.json().parse(await ctx.get('studentOpenmaic').generation(workspace).run(request, exec.signal));
}
//# sourceMappingURL=agent.js.map