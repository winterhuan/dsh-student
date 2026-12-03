import type { Context } from '@deepseek-ai/cordis';
import { z } from 'zod';
import type { ToolExecution } from '@deepseek-ai/dsh-tools';
import { type CourseReviewInput, type CourseReviewResult } from './review.ts';
/**
 * Register the source read alongside the official teaching tools in the Student preset.
 * @param ctx - Preset-scoped tool registry and protected Host connection.
 */
export declare function registerOpenmaicFeedback(ctx: Context): void;
/** Read and review original classroom content through the same authorized operation. */
export declare function courseFeedback(ctx: Context, args: unknown, exec: Pick<ToolExecution, 'agent' | 'signal'>, reviewed?: (input: CourseReviewInput, review: CourseReviewResult) => void): Promise<z.core.util.JSONType>;
//# sourceMappingURL=feedback-agent.d.ts.map