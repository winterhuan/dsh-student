/** Host-owned SQLite records and explicit migration; source materials remain workspace files. */
import { Service, type Context } from '@deepseek-ai/cordis';
import type { ToolExecution } from '@deepseek-ai/dsh-tools';
import type { StudyFiles } from '../files/read.ts';
import { StudentRecordStore, type RecordChange } from './store.ts';
type Execution = Pick<ToolExecution, 'agent' | 'signal'>;
declare module '@deepseek-ai/cordis' {
    interface Context {
        studentRecords: StudentRecords;
    }
}
/** One database per canonical workspace; disposal closes every connection. */
export declare class StudentRecords extends Service {
    private readonly stores;
    private readonly migrations;
    private readonly operations;
    private stopping;
    private readonly lifetime;
    readonly root: string;
    constructor(ctx: Context, config?: {
        root?: string;
    });
    /** Serialize workspace business operations and finish admitted work before closing SQLite. */
    run<T>(workspace: string, operation: () => Promise<T>): Promise<T>;
    /** Existing stores are read without importing or creating business records. */
    current(workspace: string): StudentRecordStore | undefined;
    /** Reject normal learning writes when the database is inside an agent-writable root. */
    assertProtected(exec: Execution): string;
    /** Reject legacy application writes during import or after cutover. */
    assertLegacyWrite(workspace: string): void;
    /** Back up and validate a stable legacy snapshot before the atomic SQLite switch. */
    migrate(exec: Execution, source: StudyFiles): Promise<StudentRecordStore>;
    private import;
    /** Validate related documents against the current snapshots before committing all changes. */
    commit(store: StudentRecordStore, source: StudyFiles, changes: readonly RecordChange[], signal: AbortSignal): Promise<void>;
    /** Create an online SQLite backup without moving or replacing the current database. */
    backup(store: StudentRecordStore): Promise<string>;
    /** Restore missing rows only; current and post-backup records always win and conflicts are reported. */
    restore(store: StudentRecordStore, source: StudyFiles, id: string, signal: AbortSignal): Promise<{
        restored: number;
        conflicts: string[];
    }>;
}
export {};
//# sourceMappingURL=service.d.ts.map