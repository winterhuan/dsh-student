import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { nodeStudyFiles } from '../src/files/node.ts'
import { readWorkspace } from '../src/files/read.ts'
import { authoringExample } from '../src/files/resources.ts'
import { termSettingsSchema } from '../src/files/schema.ts'
import { readKnowledge } from '../src/knowledge/read.ts'
import { importLibrary } from '../src/records/import-library.ts'
import { recordHash, StudentRecordStore } from '../src/records/store.ts'
import { TextbookStore } from '../src/textbooks/store.ts'

it('restores a confirmed profile and the reviewed library atomically, then saves edits at the original path', async () => {
  const root = await mkdtemp(join(tmpdir(), 'student-library-restore-'))
  const store = new StudentRecordStore(join(root, 'records.sqlite'), root)
  onTestFinished(async () => { store.close(); await rm(root, { recursive: true, force: true }) })
  const book = '.study/textbooks/math'
  const page = `${book}/pages/p1`
  const original = `${page}/original.png`
  const contentPath = `${page}/revisions/markdown-import.md`
  const markdown = '# Count two'
  await mkdir(join(root, page, 'revisions'), { recursive: true })
  const save = (path: string, value: unknown) => writeFile(join(root, path), JSON.stringify(value))
  const settings = termSettingsSchema.parse(authoringExample('term-settings'))
  await save('.study/settings.json', { ...settings, revision: 1 })
  await save('.study/openmaic-lessons.json', { format: 2, lessons: [] })
  await mkdir(join(root, '.study/worksheets'))
  await mkdir(join(root, '.study/backups'))
  await save('.study/worksheets/previous.json', {})
  await save('.study/backups/previous.json', {})
  await save('.study/collections.json', {})
  await save(`${book}/book.json`, { format: 1, id: 'math', title: 'Math', subject: 'math', expectedPages: 1, revision: 1 })
  await save(`${page}/page.json`, { format: 1, id: 'p1', bookId: 'math', position: 1, printedPage: '1', sha256: recordHash('photo'), mediaType: 'image/png', width: 1, height: 1, original, revision: 1, status: 'review', updatedAt: 1, content: { path: contentPath, issues: [], assets: [], source: 'manual' } })
  const directory = { bookId: 'math', pages: [{ id: 'p1', sha256: recordHash('photo'), contentSha256: recordHash(markdown), contentPath, position: 1 }], lessons: [{ id: 'count', unit: 'Numbers', title: 'Counting', pageIds: ['p1'], supplemental: false }], concepts: [] }
  await save(`${book}/knowledge.json`, { format: 1, ...directory, review: { model: 'jev-test', candidateSha256: recordHash(JSON.stringify(directory)), at: new Date(0).toISOString(), requests: [recordHash('review')], minimumScore: 1, threshold: 0.7 } })
  await writeFile(join(root, original), 'different photo')
  await writeFile(join(root, contentPath), markdown)
  expect(() => importLibrary(store)).toThrow('Original photo hash differs.')
  expect(store.rows()).toEqual([])
  await writeFile(join(root, original), 'photo')
  expect(importLibrary(store)).toEqual({ books: 1, pages: 1, chapters: 1 })
  expect(JSON.parse(store.read('.study/settings.json')?.body ?? 'null')).toMatchObject({ learnerId: settings.learnerId, profile: settings.profile })
  expect(store.read('.study/openmaic-lessons.json')).toBeUndefined()
  expect(store.materialFiles()).toEqual(expect.arrayContaining([expect.objectContaining({ path: contentPath, sha256: recordHash(markdown) })]))
  expect(await readFile(join(root, contentPath), 'utf8')).toBe(markdown)
  const files = store.files(nodeStudyFiles(root))
  const signal = new AbortController().signal
  expect(await readWorkspace(files, signal)).toMatchObject({ status: 'valid', issues: [], backupIssues: [] })
  await expect(files.write?.('.study/worksheets/previous.json', '{}', { kind: 'createIfAbsent' }, signal)).rejects.toThrow('Use Student Host operations')
  expect(await readFile(join(root, '.study/worksheets/previous.json'), 'utf8')).toBe('{}')
  const catalog = () => readKnowledge(root, files, { kind: 'catalog' }, signal)
  expect(await catalog()).toMatchObject({ books: [{ indexState: 'current', pages: [{ status: 'review' }] }] })
  expect(() => importLibrary(store)).toThrow('requires an empty Student database')
  const textbook = new TextbookStore(root, files)
  await textbook.command({ action: 'edit', bookId: 'math', pageId: 'p1', revision: 1, position: 1, printedPage: '1', markdown: '# Count three', confirm: true, useCandidate: false }, { provider: 'test', model: 'test' })
  expect(await readFile(join(root, contentPath), 'utf8')).toBe('# Count three')
  expect(await catalog()).toMatchObject({ books: [{ indexState: 'stale', pages: [{ status: 'confirmed' }] }] })
})
