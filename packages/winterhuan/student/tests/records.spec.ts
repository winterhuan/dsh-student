import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { expect, it, onTestFinished, vi } from 'vitest'
import { StudentRecords } from '../src/records/service.ts'
import { recordHash } from '../src/records/store.ts'
import { admitCourse, courseOperation, courseRequests } from '../src/records/courses.ts'
import { applicationStudyFiles, workspaceStudyFiles } from '../src/files/application.ts'
import { readWorkspace } from '../src/files/read.ts'
import { callCourseHost } from '../src/records/cli.ts'
import { TextbookStore } from '../src/textbooks/store.ts'
import { readKnowledge } from '../src/knowledge/read.ts'
import { knowledgeIndexSchema } from '../src/knowledge/schema.ts'
import { courseReviewInput } from '../src/openmaic/review-input.ts'
import { openmaicAcademicQuestion } from '../src/openmaic/feedback-consumer.ts'
import { canonical } from '../src/learning/shared.ts'
import { lessonFileSchema } from '../src/openmaic.ts'
import { blockSchema } from '../src/files/schema.ts'
import type { OpenmaicInputObservation } from '../src/openmaic/feedback-schema.ts'
import type { OpenmaicFeedbackRead } from '../src/openmaic/feedback.ts'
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
  const snapshot = { id: 'official', type: 'single' as const, question: 'How many dots: ● ● ●?', options: [{ value: 'A', label: '3' }, { value: 'B', label: '2' }], answer: ['A'], analysis: 'Three dots.' }
  const target = { goalId: 'm.count', familyId: 'math.count', scope: { id: 'three', description: 'Count three', modality: 'written' as const, numberMax: 3 } }
  const draft = { title: 'Count dots', requirement: 'Teach counting objects', teaching: { revision: 'v1', goal: 'Count three objects', scope: 'Within three', materialLimitations: 'Written only', introduction: 'Show dots', explanation: 'One count per dot', demonstration: 'Count two', guidedPractice: 'Count together', independentPractice: 'Count three', summary: 'Count once each', maxAssessmentQuestions: 1 }, questionPlan: { revision: 'v1', target, questions: [{ ...snapshot, id: 'planned', sourceQuote: 'three dots', completedAnswer: 'There are 3 dots.' }] } }
  await writeFile(join(fixture.cwd, 'draft.json'), JSON.stringify(draft))
  await courseOperation(fixture.exec, { action: 'prepare', id: request.id, draftPath: 'draft.json' })
  const id = `course-${request.id}`
  return { ...fixture, request, selection, catalog, page, model, id, snapshot, target }
}

it('connects phone upload, current Markdown, chapter admission and course drafts to relational tables', async () => {
  const fixture = await courseFixture()
  expect(courseRequests(fixture.store)).toHaveLength(1)
  expect(await admitCourse(fixture.exec, 'request-1', recordHash('request-1'), fixture.selection, fixture.catalog.books)).toEqual({ ...fixture.request, lessonId: fixture.id })
  await expect(admitCourse(fixture.exec, 'request-1', recordHash('different'), fixture.selection, fixture.catalog.books)).rejects.toThrow('different')
  expect((await readWorkspace(fixture.files, fixture.exec.signal)).status).toBe('valid')
  expect(fixture.store.read(fixture.request.sourcePath)?.body).toContain('three dots')
  const path = fixture.page.content!.path
  const changed = (await fixture.textbooks.command({ action: 'edit', bookId: 'math-book', pageId: 'page', revision: fixture.page.revision, markdown: 'Corrected text.', printedPage: '1', position: 1, confirm: true, useCandidate: false }, fixture.model)).page!
  expect(changed.content!.path).toBe(path)
  expect(await readFile(join(fixture.cwd, path), 'utf8')).toBe('Corrected text.')
  const database = new DatabaseSync(fixture.store.path, { readOnly: true })
  try {
    expect(database.prepare('SELECT chapter_id,course_id FROM course_chapters').all()).toEqual([{ chapter_id: 'math-book:count', course_id: fixture.id }])
    expect(database.prepare('SELECT count(*) AS total FROM pages').get()).toEqual({ total: 1 })
    expect(database.prepare('SELECT count(*) AS total FROM study_attempts').get()).toEqual({ total: 0 })
  } finally { database.close() }
})

it('backs up SQLite and photos/Markdown, restores separately and preserves newer records', async () => {
  const fixture = await courseFixture(), id = await fixture.service.backup(fixture.store)
  fixture.store.commit([{ path: '.study/settings.json', body: JSON.stringify({ ...fixture.settings, revision: 2 }), expected: '1' }])
  const result = await fixture.service.restore(fixture.store, fixture.source, id, fixture.exec.signal)
  onTestFinished(() => rm(result.workspace, { recursive: true, force: true }))
  expect(result.workspace).not.toBe(fixture.cwd)
  expect(fixture.service.current(result.workspace).read('.study/settings.json')?.revision).toBe(1)
  expect(fixture.store.read('.study/settings.json')?.revision).toBe(2)
  expect(await readFile(join(result.workspace, fixture.page.original))).toEqual(await readFile(join(fixture.cwd, fixture.page.original)))
})

it('rejects unprotected writes and keeps invalid related writes atomic', async () => {
  const fixture = await createFixture()
  fixture.policy.mode = 'danger-full-access'
  expect(() => fixture.service.ensure(fixture.exec)).toThrow('workspace-write')
  fixture.policy.mode = 'workspace-write'
  await expect(fixture.service.commit(fixture.store, fixture.source, [{ path: '.study/blocks/bad.json', body: '{}', expected: null }, { path: '.study/settings.json', body: JSON.stringify({ ...fixture.settings, revision: 2 }), expected: '1' }], fixture.exec.signal)).rejects.toThrow()
  expect(fixture.store.read('.study/settings.json')?.revision).toBe(1)
})

async function publishedFixture() {
  const fixture = await courseFixture()
  let log = lessonFileSchema.parse(JSON.parse(fixture.store.read('.study/openmaic-lessons.json')!.body)), lesson = log.lessons[0]!
  const input = await courseReviewInput(fixture.files, fixture.cwd, lesson, log, fixture.exec.signal)
  const receipt = { policy: 'student-course-review-7' as const, inputHash: recordHash('plan'), reviewId: recordHash('plan-receipt'), model: 'fixture', status: 'passed' as const, checkedAt: Date.now(), issues: [] }
  fixture.store.seal(fixture.id, input, receipt, 'one-account')
  lesson = { ...lesson, status: 'ready', learnerKey: 'one-account', classroomId: 'classroom', jobId: 'job' }
  fixture.store.commit([{ path: '.study/openmaic-lessons.json', body: JSON.stringify({ ...log, lessons: [lesson] }), expected: String(fixture.store.read('.study/openmaic-lessons.json')!.revision) }])
  const binding = { ...fixture.target, bindingId: 'binding', learnerId: 'child', termId: 'term-1', blockId: fixture.id }
  const observation: OpenmaicInputObservation = { binding, questionId: 'academic', responseId: 'response', question: { bindingId: 'binding', sceneId: 'scene', questionId: 'official', snapshot: fixture.snapshot, snapshotHash: recordHash(canonical(fixture.snapshot)), revision: { kind: 'manifest', stageRev: 1, sceneRev: 1 } }, source: { kind: 'openmaic', bindingId: 'binding', attemptId: 'external-session', sceneId: 'scene', questionId: 'official', submission: { id: 'submission', seq: 0, createdAt: new Date(Date.now() + 1000).toISOString() }, submittedAnswer: 'A' }, sourceStatus: 'known', result: 'correct', grading: 'aligned' }
  const blockPath = `.study/blocks/${fixture.id}.json`, block = blockSchema.parse(JSON.parse(fixture.store.read(blockPath)!.body))
  fixture.store.commit([{ path: blockPath, body: JSON.stringify({ ...block, questions: [openmaicAcademicQuestion(observation)] }), expected: String(fixture.store.read(blockPath)!.revision) }])
  fixture.store.publish(fixture.id, { ...input, content: { contentHash: recordHash('classroom'), scenes: [] } }, { ...receipt, inputHash: recordHash('course'), reviewId: recordHash('course-receipt') })
  log = lessonFileSchema.parse(JSON.parse(fixture.store.read('.study/openmaic-lessons.json')!.body))
  fixture.store.commit([{ path: '.study/openmaic-lessons.json', body: JSON.stringify({ ...log, lessons: [{ ...log.lessons[0], feedback: binding }] }), expected: String(fixture.store.read('.study/openmaic-lessons.json')!.revision) }])
  const attempt = fixture.store.start(fixture.id, false, { bindingId: 'binding', attempts: [] })
  fixture.store.opened(attempt)
  const record = { id: 'submission', sessionId: 'external-session', seq: 0, sceneId: 'scene', createdAt: observation.source.submission.createdAt, payloadVersion: '0.1.0' as const, payload: { phase: 'submitted' as const, answers: { official: 'A' } } }
  const feedbackRead: OpenmaicFeedbackRead = { sessions: [{ id: 'external-session', records: [record] }], observations: [observation], pending: [], omitted: 0, drafts: 0, revision: 'source-1', checkpoint: { bindingId: 'binding', attempts: [{ attemptId: 'external-session', seq: 0 }] } }
  const feedback = { read: vi.fn(async () => structuredClone(feedbackRead)), verify: vi.fn(async () => true) }
  Object.assign(fixture.ctx.studentOpenmaic, { feedback: () => feedback })
  const receipts = new Map()
  fixture.ctx.provide('credentials', { readRecord: async (key: string) => receipts.get(key), modifyRecord: async (key: string, update: () => Promise<unknown>) => { receipts.set(key, await update()) } })
  let fails = true
  const stream = vi.fn(async function* () {
    if (fails) throw new Error('upstream_error')
    yield { type: 'text-delta', text: JSON.stringify({ questions: [{ id: 'academic', solvedAnswer: 'A', answerCorrect: true, explanationCorrect: true, sourceSupported: true, languageClear: true, scopeCorrect: true, reason: 'Three dots.' }], assessments: [{ responseId: 'response', correct: true, reason: 'Correct.' }] }) }
    yield { type: 'finish', reason: { kind: 'stop' } }
  })
  fixture.ctx.provide('llm', { stream })
  return { ...fixture, attempt, observation, feedbackRead, feedback, stream, pass: () => { fails = false }, block: () => blockSchema.parse(JSON.parse(fixture.store.read(blockPath)!.body)) }
}

it('preserves original answers before review and appends accepted grading without duplicate responses', async () => {
  const fixture = await publishedFixture()
  expect(await courseOperation(fixture.exec, { action: 'sync', id: fixture.id })).toMatchObject({ saved: 1, accepted: 0 })
  expect(fixture.block().responses).toHaveLength(1)
  fixture.pass()
  expect(await courseOperation(fixture.exec, { action: 'sync', id: fixture.id })).toMatchObject({ accepted: 1 })
  await courseOperation(fixture.exec, { action: 'sync', id: fixture.id })
  expect(fixture.block().responses).toHaveLength(1)
  expect(fixture.store.results(fixture.id)).toMatchObject([{ attempt_id: fixture.attempt, correct_count: 1 }])
  const database = new DatabaseSync(fixture.store.path, { readOnly: true })
  try { expect(database.prepare('SELECT count(*) AS total FROM assessments').get()).toEqual({ total: 2 }) } finally { database.close() }
})

it('repeats a course on the same account/session and retains the first study result', async () => {
  const fixture = await publishedFixture()
  await courseOperation(fixture.exec, { action: 'sync', id: fixture.id })
  const second = fixture.store.start(fixture.id, true, fixture.feedbackRead.checkpoint)
  fixture.store.opened(second)
  expect(second).not.toBe(fixture.attempt)
  expect(fixture.block().responses).toEqual([])
  const next = structuredClone(fixture.feedbackRead.sessions![0]!.records[0]!)
  next.id = 'second-submission'; next.seq = 1; next.createdAt = new Date(Date.now() + 2000).toISOString()
  fixture.feedbackRead.sessions![0]!.records.push(next)
  fixture.feedbackRead.observations.push({ ...fixture.observation, responseId: 'second-response', source: { ...fixture.observation.source, submission: { id: next.id, seq: 1, createdAt: next.createdAt } } })
  fixture.feedbackRead.checkpoint.attempts[0]!.seq = 1
  await courseOperation(fixture.exec, { action: 'sync', id: fixture.id })
  expect(fixture.block().responses.map(response => response.id)).toEqual(['second-response'])
  expect(fixture.store.results(fixture.id)).toMatchObject([{ attempt_id: second, submission_count: 1 }, { attempt_id: fixture.attempt, submission_count: 1 }])
})

it('sends CLI operations through the authorized session', async () => {
  const request = vi.fn(async () => new Response(JSON.stringify({ result: { ok: true, value: { storage: 'sqlite' } } })))
  expect(await callCourseHost('http://127.0.0.1:3094', 'session', 'fixture=cookie', { action: 'list' }, new AbortController().signal, request)).toEqual({ storage: 'sqlite' })
  await expect(callCourseHost('http://external.example', 'session', 'secret', { action: 'list' }, new AbortController().signal, request)).rejects.toThrow('HTTPS')
})

it('keeps one learner across terms and can return to the original course', async () => {
  const fixture = await courseFixture()
  await writeFile(join(fixture.cwd, 'profile.json'), JSON.stringify({ profile: { ...setup.profile, term: 'second' }, materials: [], courses: [] }))
  const next = await courseOperation(fixture.exec, { action: 'profile', draftPath: 'profile.json' })
  expect(next).toMatchObject({ learnerId: 'child' })
  expect(next).not.toMatchObject({ termId: 'term-1' })
  expect((await readWorkspace(fixture.files, fixture.exec.signal)).status).toBe('valid')
  expect(fixture.store.read(`.study/blocks/${fixture.id}.json`)).toBeUndefined()
  await writeFile(join(fixture.cwd, 'profile.json'), JSON.stringify({ profile: setup.profile, materials: [], courses: [] }))
  expect(await courseOperation(fixture.exec, { action: 'profile', draftPath: 'profile.json' })).toMatchObject({ learnerId: 'child', termId: 'term-1' })
  expect(fixture.store.read(`.study/blocks/${fixture.id}.json`)).toBeDefined()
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

it('backs up processing checkpoints and the pending OCR draft without changing current text', async () => {
  const fixture = await courseFixture()
  let page = await fixture.textbooks.savePage({ ...fixture.page, status: 'parsing', job: { id: 'reparse', model: fixture.model } }, fixture.page.revision)
  page = await fixture.textbooks.parsed(page, 'Candidate transcription.', [], [])
  await fixture.textbooks.command({ action: 'process', bookId: 'math-book', requestId: 'index-job', retryUncertain: false }, fixture.model)
  const checkpoint = '.study/textbooks/math-book/processing/index-job/page.json'
  await fixture.textbooks.saveRecord(checkpoint, { state: 'pending' }, undefined)
  const backup = await fixture.service.backup(fixture.store), restored = await fixture.service.restore(fixture.store, fixture.source, backup, fixture.exec.signal)
  onTestFinished(() => rm(restored.workspace, { recursive: true, force: true }))
  expect(JSON.parse(fixture.service.current(restored.workspace).read(checkpoint)!.body)).toEqual({ state: 'pending' })
  expect(await readFile(join(restored.workspace, page.candidate!.path), 'utf8')).toBe('Candidate transcription.')
  expect(await readFile(join(restored.workspace, page.content!.path), 'utf8')).toContain('three dots')
})

it('retries a failed opening, completes explicitly and updates an earlier study after a retake starts', async () => {
  const fixture = await publishedFixture()
  await courseOperation(fixture.exec, { action: 'sync', id: fixture.id })
  const second = fixture.store.start(fixture.id, true, fixture.feedbackRead.checkpoint)
  expect(fixture.store.start(fixture.id, true, fixture.feedbackRead.checkpoint)).toBe(second)
  fixture.store.opened(second)
  fixture.pass()
  await courseOperation(fixture.exec, { action: 'finish', id: fixture.id })
  expect(fixture.store.results(fixture.id)).toMatchObject([{ attempt_id: second, state: 'completed', submission_count: 0 }, { attempt_id: fixture.attempt, correct_count: 1 }])
  expect(await courseOperation(fixture.exec, { action: 'results', id: fixture.attempt })).toMatchObject({ answers: [{ rawAnswer: 'A', assessments: [{ state: 'pending' }, { state: 'accepted' }] }] })
  expect(fixture.store.start(fixture.id, false, fixture.feedbackRead.checkpoint)).not.toBe(fixture.attempt)
})

it('restores provider jobs and question captures together with course receipts', async () => {
  const fixture = await publishedFixture(), payload = { binding: { blockId: fixture.id }, original: 'capture' }, job = { learnerId: 'child', termId: 'term-1', blockId: fixture.id, jobId: 'job' }
  fixture.store.questionCapture('partition', payload)
  fixture.store.job(fixture.id, job)
  const backup = await fixture.service.backup(fixture.store), restored = await fixture.service.restore(fixture.store, fixture.source, backup, fixture.exec.signal)
  onTestFinished(() => rm(restored.workspace, { recursive: true, force: true }))
  const recovered = fixture.service.current(restored.workspace)
  expect(recovered.questionCapture('partition')).toEqual(payload)
  expect(recovered.job(fixture.id)).toEqual(job)
  expect(recovered.review(recordHash('course-receipt'))).toMatchObject({ status: 'passed' })
})
