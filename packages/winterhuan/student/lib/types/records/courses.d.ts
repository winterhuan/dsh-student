import { z } from 'zod';
import type { ToolExecution } from '@deepseek-ai/dsh-tools';
import type { StudentJsonValue } from '../types.ts';
import { type KnowledgeGeneration, type KnowledgeBook } from '../knowledge/schema.ts';
import { type StudentRecordStore } from './store.ts';
type Execution = Pick<ToolExecution, 'agent' | 'signal'>;
declare const requestSchema: z.ZodObject<{
    id: z.ZodString;
    requestId: z.ZodString;
    hash: z.ZodString;
    sessionId: z.ZodString;
    learnerId: z.ZodString;
    termId: z.ZodString;
    selection: z.ZodObject<{
        bookId: z.ZodString;
        indexSha256: z.ZodString;
        target: z.ZodUnion<readonly [z.ZodObject<{
            unit: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            lessonId: z.ZodString;
        }, z.core.$strict>]>;
        mode: z.ZodEnum<{
            course: "course";
            widget: "widget";
        }>;
    }, z.core.$strict>;
    title: z.ZodString;
    subject: z.ZodEnum<{
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    sourcePath: z.ZodString;
    sourceHash: z.ZodString;
    lessonId: z.ZodOptional<z.ZodString>;
    createdAt: z.ZodNumber;
}, z.core.$strict>;
/** Persisted admission is visible before any model output or external submission. */
export type CourseRequest = z.infer<typeof requestSchema>;
/** Small commands shared by native tools, the authenticated CLI and Client. */
export interface CourseCommand {
    action: 'list' | 'read' | 'validate' | 'schema' | 'profile' | 'prepare' | 'continue' | 'sync' | 'finish' | 'results' | 'backup' | 'restore';
    id?: string;
    draftPath?: string;
}
/** List bounded request cards; no reads invoke models or migrate files. */
export declare function courseRequests(store: StudentRecordStore | undefined): CourseRequest[];
/** Store selected material and the request in one transaction before native admission. */
export declare function admitCourse(exec: Execution, requestId: string, hash: string, selection: KnowledgeGeneration, books: KnowledgeBook[]): Promise<CourseRequest>;
/** Execute one authorized operation; external calls run outside SQLite transactions. */
export declare function courseOperation(exec: Execution, raw: CourseCommand): Promise<StudentJsonValue>;
/** Save all original answers before isolated assessment review; interruptions leave them recoverable. */
export declare function syncCourse(exec: Execution, lessonId: string): Promise<StudentJsonValue>;
export {};
//# sourceMappingURL=courses.d.ts.map