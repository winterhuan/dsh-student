import type { Context } from '@deepseek-ai/cordis';
import { z } from 'zod';
import type { ToolExecution } from '@deepseek-ai/dsh-tools';
export declare const name = "student-openmaic-agent";
export declare const inject: string[];
/** Official render/widget/slide and four bundled skills retain their original implementations. */
export declare function apply(ctx: Context): void;
/** Generate or resume the original reviewed classroom; shared by Host and native tools. */
export declare function generateCourse(ctx: Context, args: unknown, exec: Pick<ToolExecution, 'agent' | 'signal'>): Promise<z.core.util.JSONType>;
//# sourceMappingURL=agent.d.ts.map