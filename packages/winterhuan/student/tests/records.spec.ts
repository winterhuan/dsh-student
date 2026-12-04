import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink, lstat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { expect, it, onTestFinished, vi } from 'vitest'
import { OpenmaicError } from '../src/openmaic/connection.ts'
import { StudentRecords } from '../src/records/service.ts'
import { StudentRecordStore, recordHash } from '../src/records/store.ts'
import { admitCourse, courseOperation, courseRequests } from '../src/records/courses.ts'
import { applicationStudyFiles, workspaceStudyFiles } from '../src/files/application.ts'
import { TextbookStore } from '../src/textbooks/store.ts'
import { readKnowledge } from '../src/knowledge/read.ts'
import { knowledgeIndexSchema } from '../src/knowledge/schema.ts'
import { NOW, setup } from './fixtures.ts'

async function createFixture() {
  const root = await mkdtemp(join(homedir(), '.cache', 'student-v2-')), cwd = join(root, 'workspace')
  await mkdir(cwd)
  const ctx = new Context()
  await ctx.plugin(StudentRecords, { root: join(root, 'private') })
  await ctx.plugin(LocalFileSystem, { cwd })
  const policy = { mode: 'workspace-write', workspaceRoot: cwd }
  ctx.provide('sandboxPolicy', { resolve: () => policy })
  ctx.provide('studentOpenmaic', { connection: { baseUrl: 'https://class.test' } })
  const agent = { ctx, session: { id: 'course-session', header: { cwd } }, model: { current: () => ({ provider: 'fixture', model: 'review' }) } } as Agent
  const exec = { agent, signal: new AbortController().signal }, service = ctx.studentRecords
  const store = service.ensure(exec), source = workspaceStudyFiles(exec)
  const settings = { format: 2, kind: 'term-settings', learnerId: 'child', termId: 'term-1', revision: 1, updatedAt: NOW, profile: setup.profile, materials: [], courses: [] }
  store.commit([{ path: '.study/settings.json', body: JSON.stringify(settings), expected: null }])
  const files = applicationStudyFiles(exec), textbooks = new TextbookStore(cwd, files)
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  return { root, cwd, ctx, agent, exec, policy, service, store, source, settings, files, textbooks }
}

async function courseFixture() {
  const fixture = await createFixture()
  const model = { provider: 'fixture', model: 'vision' }, bookId = 'math-book'
  await fixture.textbooks.command({ action: 'create', id: bookId, title: 'Counting', subject: 'math', expectedPages: 1 }, model)
  const photo = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'white' } }).png().toBuffer()
  const upload = { bookId, pageId: 'page', position: 1, printedPage: '1' }
  let page = await fixture.textbooks.upload(upload, photo)
  expect(await fixture.textbooks.upload(upload, photo)).toEqual(page)
  page = await fixture.textbooks.savePage({ ...page, status: 'parsing', job: { id: 'parse', model } }, page.revision)
  page = await fixture.textbooks.parsed(page, 'There are three dots: ● ● ●.', [], [])
  page = (await fixture.textbooks.command({ action: 'edit', bookId, pageId: page.id, revision: page.revision, markdown: 'There are three dots: ● ● ●.', printedPage: '1', position: 1, confirm: true, useCandidate: false }, model)).page!
  const content = { bookId, pages: [{ id: page.id, position: 1, sha256: page.sha256, contentPath: page.content!.path, contentSha256: recordHash('There are three dots: ● ● ●.') }], lessons: [{ id: 'count', title: 'Count dots', unit: 'Counting', pageIds: [page.id], supplemental: false }], concepts: [] }
  const index = knowledgeIndexSchema.parse({ format: 1, ...content, review: { model: 'jev-test', candidateSha256: recordHash(JSON.stringify(content)), requests: ['a'.repeat(64)], at: new Date(NOW).toISOString(), minimumScore: 1, threshold: 0.7 } })
  index.review.candidateSha256 = recordHash(JSON.stringify({ bookId: index.bookId, pages: index.pages, lessons: index.lessons, concepts: index.concepts }))
  await fixture.textbooks.saveRecord(`.study/textbooks/${bookId}/knowledge.json`, index, undefined)
  const catalog = await readKnowledge(fixture.cwd, fixture.files, { kind: 'catalog' }, fixture.exec.signal)
  if (catalog.kind !== 'catalog') throw new Error('Expected a catalog.')
  expect(catalog.books[0]?.indexState).toBe('current')
  const selection = { bookId, indexSha256: index.review.candidateSha256, mode: 'course' as const, target: { lessonId: 'count' } }
  const request = await admitCourse(fixture.exec, 'request-1', recordHash('request-1'), selection, catalog.books)
  return { ...fixture, request, selection, catalog, page, model, id: request.id }
}

it('admits a textbook once and submits the chosen material as a separate attachment', async () => {
  const f = await courseFixture()
  expect(await admitCourse(f.exec, 'request-1', recordHash('request-1'), f.selection, f.catalog.books)).toEqual(f.request)
  await expect(admitCourse(f.exec, 'request-1', recordHash('different'), f.selection, f.catalog.books)).rejects.toThrow('different')
  const run = vi.fn().mockRejectedValueOnce(new Error('upload failed')).mockResolvedValueOnce({ status: 'generating', jobId: 'job', learnerKey: 'child' }).mockResolvedValueOnce({ status: 'ready', jobId: 'job', classroomId: 'room', learnerKey: 'child' })
  Object.assign(f.ctx.studentOpenmaic, { generation: () => ({ run }) })
  const command = { action: 'continue' as const, id: f.id }
  await expect(courseOperation(f.exec, command)).rejects.toThrow('upload failed')
  expect(await courseOperation(f.exec, command)).toMatchObject({ status: 'generating' })
  expect(run.mock.calls[1]?.[0]).toMatchObject({ blockId: f.id, material: { text: expect.stringContaining('three dots') } })
  expect(run.mock.calls[1]?.[0].requirement).not.toContain('three dots')
  expect(await courseOperation(f.exec, command)).toMatchObject({ status: 'ready', classroomId: 'room' })
  expect(run.mock.calls[2]?.[0]).not.toHaveProperty('material')
  expect(courseRequests(f.store)).toHaveLength(1)
  const observations = [{ responseId: 'answer', source: { questionId: 'q', submittedAnswer: '2' }, question: { snapshot: { id: 'q', type: 'short_answer', question: 'How many?' } } }]
  Object.assign(f.ctx.studentOpenmaic, { feedback: () => ({ prepare: async () => ({ binding: {} }), read: async () => ({ observations }) }) })
  const result = await courseOperation(f.exec, { action: 'results', id: f.id })
  expect(result).toMatchObject({ answers: [{ answer: '2', grade: null }] })
  Object.assign(observations[0]!, { official: { result: { earned: 10, aiComment: 'Official feedback' } } })
  expect(await courseOperation(f.exec, { action: 'results', id: f.id })).toMatchObject({ answers: [{ answer: '2', grade: 10, feedback: 'Official feedback' }] })
  Object.assign(f.ctx.studentOpenmaic, { feedback: () => ({ prepare: async () => { throw new OpenmaicError('service-unavailable') } }) })
  expect(await courseOperation(f.exec, { action: 'results', id: f.id })).toMatchObject({ cached: true, answers: [{ answer: '2', grade: 10 }] })
  expect(JSON.parse(String(f.store.interactive(f.id)!.result))).toHaveLength(1)
})

it('rejects unprotected writes and keeps invalid related writes atomic', async () => {
  const fixture = await createFixture()
  fixture.policy.mode = 'danger-full-access'
  expect(() => fixture.service.ensure(fixture.exec)).toThrow('workspace-write')
  fixture.policy.mode = 'workspace-write'
  await expect(fixture.service.commit(fixture.store, [{ path: '.study/blocks/bad.json', body: '{}', expected: null }, { path: '.study/settings.json', body: JSON.stringify({ ...fixture.settings, revision: 2 }), expected: '1' }], fixture.exec.signal)).rejects.toThrow()
  expect(fixture.store.read('.study/settings.json')?.revision).toBe(1)
})

it('restores the previous Markdown when the metadata commit fails', async () => {
  const fixture = await courseFixture(), original = await fixture.textbooks.bytes(fixture.page.content!.path)
  const interrupted = new TextbookStore(fixture.cwd, { ...fixture.files, write: async () => { throw new Error('injected commit failure') } })
  await expect(interrupted.command({ action: 'edit', bookId: 'math-book', pageId: 'page', revision: fixture.page.revision, markdown: 'Uncommitted correction.', printedPage: '1', position: 1, confirm: true, useCandidate: false }, fixture.model)).rejects.toThrow('injected')
  const reopened = new TextbookStore(fixture.cwd, fixture.files)
  expect((await reopened.page('math-book', 'page')).revision).toBe(fixture.page.revision)
  expect(await reopened.bytes(fixture.page.content!.path)).toEqual(original)
  fixture.store.verifyIntegrity()
})

it('clears old history and old backups once while retaining the same textbook bytes and new courses', async () => {
  const f = await courseFixture()
  const db = new DatabaseSync(f.store.path)
  const directory = join(f.store.path, '..', 'backups')
  const old = join(f.cwd, '.study', 'backups')
  await mkdir(old, { recursive: true })
  await writeFile(join(old, 'history.json'), '{}')
  const outside = join(f.cwd, 'unrelated')
  await mkdir(outside)
  await writeFile(join(outside, 'keep.txt'), 'keep')
  await symlink(outside, join(f.cwd, '.study', 'cleanup'), 'dir')
  for (const name of ['requests', 'course-sources', 'activity-context']) {
    const path = join(f.cwd, '.study', name)
    await mkdir(path)
    await writeFile(join(path, 'old.json'), '{}')
  }
  await mkdir(directory)
  await writeFile(join(directory, 'old-backup'), 'legacy')
  try {
    db.exec("DELETE FROM storage_metadata WHERE key='interactive-course-cutover'")
    db.prepare('INSERT INTO review_receipts VALUES(?,?,?,?,?,?,?,?)').run('old', 'plan', 'a'.repeat(64), 'old', 'old', 'passed', '{}', NOW)
    const original = await f.textbooks.bytes(f.page.content!.path)
    f.store.cutover()
    expect(db.prepare('SELECT count(*) AS n FROM review_receipts').get()?.n).toBe(0)
    await expect(readFile(join(directory, 'old-backup'))).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(readFile(join(old, 'history.json'))).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await readFile(join(outside, 'keep.txt'), 'utf8')).toBe('keep')
    for (const name of ['requests', 'course-sources', 'activity-context', 'cleanup']) await expect(lstat(join(f.cwd, '.study', name))).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await f.textbooks.bytes(f.page.content!.path)).toEqual(original)
    const reopened = new StudentRecordStore(f.store.path, f.cwd)
    try { reopened.cutover(); expect(reopened.interactive(f.id)).toBeDefined(); reopened.verifyIntegrity() } finally { reopened.close() }
  } finally { db.close() }
})
