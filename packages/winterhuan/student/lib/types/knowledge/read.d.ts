/** Read-only library projection over the same contained files as textbook imports. */
import type { StudyFiles } from '../files/read.ts';
import { type KnowledgeReply, type KnowledgeRequest } from './schema.ts';
/** Read navigation or one exact page revision without activating a tutor or changing records. */
export declare function readKnowledge(workspace: string, files: StudyFiles, request: KnowledgeRequest, signal: AbortSignal): Promise<KnowledgeReply>;
//# sourceMappingURL=read.d.ts.map