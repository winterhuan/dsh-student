# Integrated knowledge base

English | [中文](knowledge-library.zh.md)

This implementation follows the approved D design: bookshelf overview → units and whole-lesson reading ↔ concept map. The `student-knowledge` primary entry reuses the native main slot, Session authorization and resource lifecycle. The tutoring sidebar retains learning actions; textbook management and knowledge progress move to the bottom of the primary page.

## Index contract

Each imported textbook stores a `format: 1` index at `.study/textbooks/<bookId>/knowledge.json`. `src/knowledge/schema.ts` owns the complete types and constraints:

- `pages`: every valid source page's ID, original-image SHA-256, text SHA-256, text path and original order.
- `lessons`: stable ID, unit, title, continuous ordered `pageIds` and a `supplemental` flag. Each source page belongs to exactly one lesson.
- `concepts`: stable ID, name, definition, example, foundations, related concept IDs and valid lesson/source-page references.
- `review`: Jev model, review time, exact request digests, minimum score and threshold (at least 0.7). `candidateSha256` is the SHA-256 of `JSON.stringify({ bookId, pages, lessons, concepts })`.

The Host validates structure, the candidate digest and current source content. Missing, unreviewed, stale and invalid indices have distinct states; these states disable lesson groupings and concept relationships while preserving access to original pages. Original-image reads also verify the actual byte digest. Digests detect content drift; they are not cryptographic signatures for writable local files. Workspace files remain the trust boundary.

Images and text are fetched separately at exact revisions; the book catalog contains no image data. Illustrations load progressively. Failures preserve displayed text and illustrations and offer retry. Cancellation discards late responses; switching workspaces creates a new selection state. The existing textbook store and native filesystem constrain paths, and child Sessions cannot use the main Session's read entry.

## Jev integration

The repeatable project review tools live in `/Users/winter/dsh-creative/phone/scripts/textbooks/`: `index-knowledge.mjs` reuses the existing request cache, mutex and cumulative cost ledger in `jev.mjs`. That directory's `README.md` documents commands and maintenance. The browser does not generate indices, and server credentials never enter the client.

The Agent submits candidates; Jev judges titles, page membership, units and concept evidence. Code computes directory ranges, validates relationships, preserves reading order and decides whether to publish. Every judgment must reach 0.7, and source content and the destination revision must remain unchanged before a write. Failed reviews retain reports; revised candidates are reviewed again without manual item-by-item approval. New uploads do not yet trigger this project script automatically.

On 2026-11-29, the two books' 244 pages formed 94 sections (81 ordinary lessons/sections), with 9 prototype concepts individually reviewed. Concept coverage is limited to these 9; the full curriculum has not been automatically extracted. Cumulative estimated and reserved cost is USD 0.712814298, reusing the earlier transcription-review ledger, with a USD 5 maximum. Textbook reading makes no paid model calls. Imported concept relationships and existing curriculum progress are stored separately; browsing does not migrate or rewrite learner responses.

## Development acceptance

Run `pnpm run typecheck`, `pnpm run build:client` and `pnpm test`. Backend tests cover missing indices, insufficient review, changed source text, altered candidates, page order, replaced originals, path traversal, excluded pages and cold Sessions. Client tests cover whole lessons, sources, search, no relationships, stale indices, illustration retry and late responses.

Real DSH acceptance uses `STUDENT_TEST_PORT=13092 STUDENT_TEST_TEXTBOOKS=<workspace>/.study/textbooks node packages/winterhuan/student/tests/textbook-web.mjs`. This command copies the textbooks into an isolated temporary profile with a deterministic model. Startup prints the temporary root; its `server.log` contains the authenticated entry. Do not replace the daily profile's remote installation with a development package.

Type checking, Host/Client builds, 537 plugin tests and 5 review-script tests passed. Isolated DSH checks covered the bookshelf, whole-lesson text, every illustration, exercise tables, expanded pronunciation, cross-book unit search, empty results, lesson/appendix boundaries, concept navigation, exact original pages and existing progress controls; reads also worked after restart. Desktop, 1120px and 390px layouts and light/dark display were checked. Native resource integration tests cover content retention on failure, retry and cancellation; a physical phone and the full visual sequence under induced network failure were not checked.
