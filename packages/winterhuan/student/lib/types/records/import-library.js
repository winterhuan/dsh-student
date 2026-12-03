/** Offline import of trusted profile and textbook documents into an empty v2 workspace. */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { termSettingsSchema } from "../files/schema.js";
import { knowledgeIndexSchema } from "../knowledge/schema.js";
import { bookSchema, pageSchema, textbookId } from "../textbooks/schema.js";
import { materialBytes } from "./textbooks.js";
import { recordHash } from "./store.js";
/** Preserve reviewed source paths and commit the profile and library together.
 * @param store - Empty database for a workspace whose previous Student files the operator trusts.
 * @returns Counts of imported textbooks, pages and chapters.
 */
export function importLibrary(store) {
    if (store.rows().length)
        throw new Error('Library import requires an empty Student database.');
    const { workspace } = store;
    const read = (path) => {
        try {
            return JSON.parse(materialBytes(workspace, path).toString('utf8'));
        }
        catch (error) {
            if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
                return undefined;
            throw new Error(`Cannot read ${path}.`, { cause: error });
        }
    };
    const directories = (path) => {
        try {
            return readdirSync(join(workspace, path), { withFileTypes: true })
                .filter(entry => entry.isDirectory() && textbookId.safeParse(entry.name).success)
                .map(entry => entry.name);
        }
        catch (error) {
            if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
                return [];
            throw error;
        }
    };
    const settingsPath = '.study/settings.json';
    const settings = termSettingsSchema.parse(read(settingsPath));
    if (!settings.learnerId || settings.archivedAt !== undefined)
        throw new Error('Import requires an active, confirmed learner profile.');
    const { format, termId, learnerId, kind, revision, updatedAt, profile, materials } = settings;
    const changes = [];
    const add = (path, value) => changes.push({ path, body: JSON.stringify(value), expected: null });
    add(settingsPath, { format, termId, learnerId, kind, revision, updatedAt, profile, materials, courses: [] });
    const counts = { books: 0, pages: 0, chapters: 0 };
    const textbooks = '.study/textbooks';
    for (const bookId of directories(textbooks)) {
        const bookPath = `${textbooks}/${bookId}`;
        const rawBook = read(`${bookPath}/book.json`);
        if (rawBook === undefined)
            continue;
        add(`${bookPath}/book.json`, bookSchema.parse(rawBook));
        counts.books++;
        const pages = directories(`${bookPath}/pages`).flatMap(pageId => {
            const path = `${bookPath}/pages/${pageId}/page.json`;
            const rawPage = read(path);
            if (rawPage === undefined)
                return [];
            const { job: _job, status, ...page } = pageSchema.parse(rawPage);
            for (const file of page.candidate ? [page.candidate.path, ...page.candidate.assets.map(asset => asset.path)] : [])
                materialBytes(workspace, file);
            return [{ path, page: { ...page, status: status === 'queued' || status === 'parsing' ? page.content ? 'review' : 'received' : status } }];
        });
        for (const { path, page } of [...pages.filter(({ page }) => !page.duplicateOf), ...pages.filter(({ page }) => page.duplicateOf)])
            add(path, page);
        counts.pages += pages.length;
        const indexPath = `${bookPath}/knowledge.json`;
        const rawIndex = read(indexPath);
        if (rawIndex === undefined)
            continue;
        const index = knowledgeIndexSchema.parse(rawIndex);
        const { pages: sources, lessons, concepts, review } = index;
        const selected = new Map(pages.filter(({ page }) => !page.excluded).map(({ page }) => [page.id, page]));
        if (review.candidateSha256 !== recordHash(JSON.stringify({ bookId, pages: sources, lessons, concepts })) || selected.size !== sources.length || sources.some(source => {
            const page = selected.get(source.id);
            return !page || page.position !== source.position || page.sha256 !== source.sha256 || page.content?.path !== source.contentPath;
        }))
            throw new Error(`Textbook directory differs from its recorded sources: ${bookId}.`);
        add(indexPath, index);
        counts.chapters += lessons.length;
    }
    store.commit(changes, []);
    store.verifyIntegrity();
    return counts;
}
//# sourceMappingURL=import-library.js.map