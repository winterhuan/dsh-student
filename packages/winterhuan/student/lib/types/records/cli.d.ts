import { z } from 'zod';
import type { CourseCommand } from './courses.ts';
/** Call the configured Host using an operator-provided session cookie; never open SQLite directly. */
export declare function callCourseHost(url: string, sessionId: string, cookie: string, command: CourseCommand, signal: AbortSignal, request?: typeof fetch): Promise<z.core.util.JSONType>;
//# sourceMappingURL=cli.d.ts.map