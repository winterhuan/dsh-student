import { defineTool } from '@deepseek-ai/dsh-tools';
import { credentialKey } from '@deepseek-ai/dsh-credentials';
import { applicationStudyFiles } from "./files/application.js";
import { LocalContentReviewer, localReviewInput } from "./content-review.js";
import { courseReviewModel } from "./openmaic/review.js";
import { canonical } from "./learning/shared.js";
/** Register one explicit paid review operation; ordinary status reads never infer.
 * @param ctx - Student Agent scope; completion and receipt storage use Host services.
 */
export function registerContentReview(ctx) {
    ctx.tools.register(defineTool({
        name: 'study_review',
        description: 'Independently check saved local questions, answer keys, explanations and optionally one assessment against exact source material. Returns passed/rejected findings; does not edit, publish, grade or grant mastery. Uses the current model in a fresh context; identical content reuses its receipt.',
        parameters: {
            path: { type: 'string', required: true, description: 'Workspace-relative .study/blocks/<id>.json or .study/worksheets/<id>.json.' },
            questionId: { type: 'string', description: 'One question ID. Default: current block question, or all worksheet questions (at most eight).' },
            responseId: { type: 'string', description: 'Also verify this saved original response and its assessment. Omit for question authoring.' },
            assessmentPath: { type: 'string', description: 'Workspace-relative draft assessment JSON matching the official assessment schema. With responseId, review this draft before writing it into the official entity; omit to audit an existing assessment.' },
            sourcePath: { type: 'string', required: true, description: 'Workspace-relative UTF-8 source snapshot, at most 48 KiB. Retain the textbook edition, page references and separately marked authored examples. Image references alone do not supply images.' },
            sourceSha256: { type: 'string', required: true, description: 'SHA-256 of the exact source bytes read and verified against the original material.' },
        },
        output: { schema: { type: 'json' }, render: (_args, result) => [{ type: 'text', text: JSON.stringify(result) }] },
        isConcurrencySafe: () => false,
        async execute(args, exec) {
            const credentials = ctx.get('credentials');
            if (!credentials || !ctx.get('llm'))
                throw new Error('Independent review requires the model and protected receipt services.');
            const files = applicationStudyFiles(exec);
            const input = await localReviewInput(files, args, exec.signal);
            const reviewer = new LocalContentReviewer({
                async load(id) { const record = await credentials.readRecord(credentialKey('student-content', `review-${id}`)); return record?.kind === 'grant' ? record.payload : undefined; },
                async save(id, payload) { await credentials.modifyRecord(credentialKey('student-content', `review-${id}`), async () => ({ kind: 'grant', payload })); },
            });
            const route = courseReviewModel(ctx, exec);
            const result = await reviewer.review(input, route.model, route.generate, exec.signal);
            if (canonical(input) !== canonical(await localReviewInput(files, args, exec.signal)))
                throw new Error('Learning content changed during review. Review its current saved version.');
            return { ...result, detailsTruncated: result.verdict.questions.some(q => (q.solvedAnswer?.length ?? 0) > 240 || q.reason.length > 300) || result.verdict.assessments.some(a => a.reason.length > 300), verdict: { questions: result.verdict.questions.map(q => ({ ...q, solvedAnswer: q.solvedAnswer?.slice(0, 240) ?? null, reason: q.reason.slice(0, 300) })), assessments: result.verdict.assessments.map(a => ({ ...a, reason: a.reason.slice(0, 300) })) } };
        },
    }));
}
//# sourceMappingURL=content-review-tool.js.map