import { type StudentRecordStore } from './store.ts';
/** Preserve reviewed source paths and commit the profile and library together.
 * @param store - Empty database for a workspace whose previous Student files the operator trusts.
 * @returns Counts of imported textbooks, pages and chapters.
 */
export declare function importLibrary(store: StudentRecordStore): {
    books: number;
    pages: number;
    chapters: number;
};
//# sourceMappingURL=import-library.d.ts.map