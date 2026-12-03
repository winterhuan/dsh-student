import { z } from 'zod';
import type { StudyFiles } from '../files/read.ts';
declare const rowSchema: z.ZodObject<{
    path: z.ZodString;
    body: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strip>;
type Row = z.infer<typeof rowSchema>;
/** Exact expected versions make multi-record updates atomic across Host requests. */
export interface RecordChange {
    path: string;
    body: string;
    expected: string | null;
}
/** Formal documents retain their existing validated schemas inside one transactional store. */
export declare class StudentRecordStore {
    readonly path: string;
    private readonly db;
    constructor(path: string);
    /** Close this Host-owned database after its work has stopped. */
    close(): void;
    /** A completed import is the sole switch from workspace records to SQLite. */
    get initialized(): boolean;
    /** Read one original document with its compare-and-swap revision. */
    read(path: string): Row | undefined;
    /** Read a bounded collection in stable path order. */
    rows(prefix?: string): Row[];
    /** Validate all versions before committing any related record. */
    commit(changes: readonly RecordChange[], snapshot?: readonly {
        path: string;
        revision: number;
    }[]): void;
    /** Import once, including original bytes, before any learning writes are admitted. */
    initialize(records: readonly {
        path: string;
        body: string;
    }[]): void;
    /** SQLite's online backup includes a consistent committed snapshot, including WAL writes. */
    backup(destination: string): Promise<void>;
    /** Reuse existing readers while keeping formal documents outside agent-writable paths. */
    files(source: StudyFiles): StudyFiles;
}
/** Stable source identity for immutable material snapshots. */
export declare function recordHash(body: string): string;
/** Documents owned by Student; textbooks and generated media stay in the workspace. */
export declare function formalRecordPath(path: string): boolean;
export {};
//# sourceMappingURL=store.d.ts.map