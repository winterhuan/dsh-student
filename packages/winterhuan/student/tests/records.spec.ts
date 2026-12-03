import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { expect, it, onTestFinished, vi } from 'vitest'
import { StudentRecords } from '../src/records/service.ts'
import { StudentRecordStore, recordHash } from '../src/records/store.ts'
import { admitCourse, courseOperation, courseRequests } from '../src/records/courses.ts'
import { applicationStudyFiles, workspaceStudyFiles } from '../src/files/application.ts'
import { readWorkspace } from '../src/files/read.ts'
import { callCourseHost } from '../src/records/cli.ts'
import { generateCourse } from '../src/openmaic/agent.ts'
import { readInteractiveLessons } from '../src/openmaic.ts'
import type { KnowledgeBook } from '../src/knowledge/schema.ts'
import { NOW, setup } from './fixtures.ts'

async function fixture() {
  const root = await mkdtemp(join(homedir(), '.cache', 'student-records-')), cwd = join(root, 'workspace'), data = join(root, 'private')
  await mkdir(join(cwd, '.study'), { recursive: true })
  const ctx = new Context()
  const recordFiber = await ctx.plugin(StudentRecords, { root: data })
  const service = ctx.studentRecords
  await ctx.plugin(LocalFileSystem, { cwd })
  const policy = { mode: 'workspace-write', workspaceRoot: cwd }
  ctx.provide('sandboxPolicy', { resolve: () => policy })
  ctx.provide('studentOpenmaic', { connection: { baseUrl: 'https://class.test' } })
  const agent = { ctx, session: { id: 'course-session', header: { cwd } } } as Agent
  const exec = { agent, signal: new AbortController().signal }
  const settings = { format: 2, kind: 'term-settings', learnerId: 'child', termId: 'term-1', revision: 1, updatedAt: NOW, profile: setup.profile, materials: [], courses: [] }
  await writeFile(join(cwd, '.study/settings.json'), JSON.stringify(settings))
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  const source = workspaceStudyFiles(exec)
  return { root, cwd, data, ctx, recordFiber, service, agent, exec, source, settings, policy }
}

it('imports exact original bytes once, preserves a backup and reads only SQLite after cutover', async () => {
  const f = await fixture()
  const original = await readFile(join(f.cwd, '.study/settings.json'), 'utf8')
  await mkdir(join(f.cwd, '.study/plans'))
  await writeFile(join(f.cwd, '.study/plans/2026-12-03.json'), 'broken obsolete plan')
  await mkdir(join(f.cwd, '.study/sources'))
  await writeFile(join(f.cwd, '.study/sources/original.md'), 'Original course material')
  const store = await f.service.migrate(f.exec, f.source)
  expect(store.read('.study/sources/original.md')?.body).toBe('Original course material')
  expect(store.read('.study/settings.json')?.body).toBe(original)
  const directory = dirname(store.path)
  const backup = (await readdir(directory)).find(name => name.startsWith('legacy-'))!
  const saved = JSON.parse(await readFile(join(directory, backup), 'utf8'))
  expect(saved.records.find((row: { path: string }) => row.path === '.study/settings.json').body).toBe(original)
  await writeFile(join(f.cwd, '.study/settings.json'), '{}')
  expect((await readWorkspace(applicationStudyFiles(f.exec), f.exec.signal)).status).toBe('valid')
  expect(await f.service.migrate(f.exec, f.source)).toBe(store)
  expect(store.read('.study/plans/2026-12-03.json')?.body).toBe('broken obsolete plan')
})

it('rejects invalid migration without switching storage or overwriting the source', async () => {
  const f = await fixture()
  await writeFile(join(f.cwd, '.study/settings.json'), 'broken')
  await expect(f.service.migrate(f.exec, f.source)).rejects.toThrow('Repair')
  expect(f.service.current(f.cwd)).toBeUndefined()
  expect(await readFile(join(f.cwd, '.study/settings.json'), 'utf8')).toBe('broken')
})

it('rejects writable private storage and unrestricted learning sessions', async () => {
  const f = await fixture()
  f.policy.mode = 'danger-full-access'
  await expect(f.service.migrate(f.exec, f.source)).rejects.toThrow('workspace-write')
  f.policy.mode = 'workspace-write'
  f.agent.session.header.cwd = f.root
  f.policy.workspaceRoot = f.root
  expect(() => f.service.assertProtected(f.exec)).toThrow('outside')
})

it('persists admission before authoring and atomically prepares a plan-free course with Host identities', async () => {
  const f = await fixture()
  const text = 'There are three dots: ● ● ●.'
  await writeFile(join(f.cwd, 'page.md'), text)
  const book: KnowledgeBook = { book: { format: 1, id: 'math-book', title: 'Counting', subject: 'math', expectedPages: 1, revision: 1 }, pages: [{ id: 'p1', position: 1, printedPage: '1', revision: 1, status: 'confirmed', hasContent: true }], indexState: 'current', index: { format: 1, bookId: 'math-book', pages: [{ id: 'p1', sha256: 'a'.repeat(64), contentSha256: recordHash(text), contentPath: 'page.md', position: 1 }], lessons: [{ id: 'count', title: 'Count dots', unit: 'Counting', pageIds: ['p1'], supplemental: false }], concepts: [], review: { model: 'jev-test', candidateSha256: 'b'.repeat(64), requests: ['b'.repeat(64)], at: new Date(NOW).toISOString(), minimumScore: 1, threshold: 0.7 } } }
  const selection = { bookId: 'math-book', indexSha256: 'b'.repeat(64), mode: 'course' as const, target: { lessonId: 'count' } }
  const request = await admitCourse(f.exec, 'request-1', 'hash-1', selection, [book])
  const store = f.service.current(f.cwd)!
  expect(courseRequests(store)).toHaveLength(1)
  expect(store.read(request.sourcePath)?.body).toContain(text)
  expect(await admitCourse(f.exec, 'request-1', 'hash-1', selection, [book])).toEqual(request)
  await expect(admitCourse(f.exec, 'request-1', 'different', selection, [book])).rejects.toThrow('different')
  const draft = { title: 'Count dots', requirement: 'Teach counting objects', teaching: { revision: 'v1', goal: 'Count three objects', scope: 'Within three', materialLimitations: 'Written only', introduction: 'Show dots', explanation: 'One count per dot', demonstration: 'Count two', guidedPractice: 'Count together', independentPractice: 'Count three', summary: 'Count once each', maxAssessmentQuestions: 1 }, questionPlan: { revision: 'v1', target: { goalId: 'm.count', familyId: 'math.count', scope: { id: 'count-three', description: 'Within three', modality: 'written', numberMax: 3 } }, questions: [{ id: 'q1', type: 'short_answer', question: 'How many dots: ● ● ●?', options: [], answer: '3', analysis: 'Three dots', sourceQuote: 'three dots', completedAnswer: 'There are 3 dots.' }] } }
  await writeFile(join(f.cwd, 'draft.json'), JSON.stringify(draft))
  const result = await courseOperation(f.exec, { action: 'prepare', id: request.id, draftPath: 'draft.json' })
  expect(result).toMatchObject({ saved: true, lessonId: `course-${request.id}` })
  const read = await readWorkspace(applicationStudyFiles(f.exec), f.exec.signal)
  expect(read.status, JSON.stringify(read.issues)).toBe('valid')
  expect(read.workspace!.blocks).toHaveLength(1)
  expect(read.workspace!.plans).toHaveLength(0)
  const catalog = await readInteractiveLessons(applicationStudyFiles(f.exec), f.exec.signal, undefined, read.workspace)
  expect(catalog.error).toBeUndefined()
  expect(catalog.lessons).toMatchObject([{ id: `course-${request.id}`, title: draft.title }])
  expect(store.rows('.study/plans/')).toEqual([])
  const observeSession = vi.fn(async () => { throw new Error('Unrelated history must not block generation') })
  f.ctx.provide('sessionQuery', { observeSession })
  const run = vi.fn(async () => ({ status: 'generating', jobId: 'original-job' }))
  Object.assign(f.ctx.studentOpenmaic, { generation: () => ({ run }) })
  expect(await generateCourse(f.ctx, { learnerId: 'child', termId: 'term-1', blockId: `course-${request.id}`, jobId: 'original-job' }, f.exec)).toMatchObject({ jobId: 'original-job' })
  expect(run).toHaveBeenCalledTimes(1)
  expect(observeSession).not.toHaveBeenCalled()
  await courseOperation(f.exec, { action: 'prepare', id: request.id, draftPath: 'draft.json' })
  expect(store.rows('.study/blocks/')).toHaveLength(1)
})

it('rejects an invalid related write as a whole and preserves new records during restore', async () => {
  const f = await fixture(), store = await f.service.migrate(f.exec, f.source)
  await expect(f.service.commit(store, f.source, [{ path: '.study/blocks/bad.json', body: '{}', expected: null }, { path: '.study/settings.json', body: JSON.stringify({ ...f.settings, revision: 2 }), expected: '1' }], f.exec.signal)).rejects.toThrow('Invalid')
  expect(store.rows('.study/blocks/')).toHaveLength(0)
  expect(store.read('.study/settings.json')!.revision).toBe(1)
  const id = await f.service.backup(store)
  store.commit([{ path: '.study/settings.json', body: JSON.stringify({ ...f.settings, revision: 2 }), expected: '1' }, { path: '.study/sources/new.md', body: 'new source', expected: null }])
  const result = await f.service.restore(store, f.source, id, f.exec.signal)
  expect(result.conflicts).toContain('.study/settings.json')
  expect(JSON.parse(store.read('.study/settings.json')!.body).revision).toBe(2)
  expect(store.read('.study/sources/new.md')!.body).toBe('new source')
  const reopen = new StudentRecordStore(store.path)
  expect(reopen.rows()).toEqual(store.rows())
  reopen.close()
})

it('sends CLI operations through the authorized session and propagates denial without opening a database', async () => {
  const request = vi.fn(async () => new Response(JSON.stringify({ result: { ok: true, value: { storage: 'sqlite' } } })))
  expect(await callCourseHost('http://127.0.0.1:3094', 'session', 'fixture=cookie', { action: 'list' }, new AbortController().signal, request)).toEqual({ storage: 'sqlite' })
  expect(JSON.parse(request.mock.calls[0]![1]!.body as string)).toMatchObject({ method: 'student/course', payload: { args: { sessionId: 'session', command: { action: 'list' } } } })
  await expect(callCourseHost('http://external.example', 'session', 'secret', { action: 'list' }, new AbortController().signal, request)).rejects.toThrow('HTTPS')
  expect(request).toHaveBeenCalledTimes(1)
})

import { openmaicAcademicQuestion } from '../src/openmaic/feedback-consumer.ts'
import { canonical } from '../src/learning/shared.ts'
import { blockSchema } from '../src/files/schema.ts'
import { lessonFileSchema } from '../src/openmaic.ts'
import type { OpenmaicInputObservation } from '../src/openmaic/feedback-schema.ts'

async function syncFixture() {
  const f = await fixture(), store = await f.service.migrate(f.exec, f.source)
  const target = { goalId: 'm.count', familyId: 'math.count', scope: { id: 'three', description: 'Count three', modality: 'written' as const, numberMax: 3 } }
  const binding = { ...target, bindingId: 'binding', learnerId: 'child', termId: 'term-1', blockId: 'course' }
  const snapshot = { id: 'official', type: 'single', question: 'How many dots: ● ● ●?', options: [{ value: 'A', label: '3' }, { value: 'B', label: '2' }], answer: ['A'], analysis: 'Three dots.' }
  const observation: OpenmaicInputObservation = { binding, questionId: 'q1', responseId: 'r1', question: { bindingId: 'binding', sceneId: 'scene', questionId: 'official', snapshot, snapshotHash: recordHash(canonical(snapshot)), revision: { kind: 'manifest', stageRev: 1, sceneRev: 1 } }, source: { kind: 'openmaic', bindingId: 'binding', attemptId: 'attempt', sceneId: 'scene', questionId: 'official', submission: { id: 'submission', seq: 1, createdAt: new Date(NOW).toISOString() }, submittedAnswer: 'A' }, sourceStatus: 'known', result: 'correct', grading: 'aligned' }
  const question = openmaicAcademicQuestion(observation)
  const block = blockSchema.parse({ format: 2, kind: 'block', id: 'course', courseSessionId: 'course-session', learnerId: 'child', termId: 'term-1', subject: 'math', mode: 'foundation', startedAt: NOW, context: { profile: setup.profile }, questions: [question], responses: [], assessments: [], hints: [] })
  const lesson = { id: 'course', status: 'ready', ...binding, bindingId: undefined, goalId: undefined, familyId: undefined, scope: undefined, title: 'Counting', requirement: 'Count three', createdAt: new Date(NOW).toISOString(), updatedAt: new Date(NOW).toISOString(), base: 'https://class.test', learnerKey: 'learner', classroomId: 'classroom', feedback: binding, questionPlan: { revision: '1', target, source: { path: '.study/sources/count.md', sha256: recordHash('Three dots.') }, questions: [{ id: 'official', type: 'single', question: snapshot.question, options: snapshot.options, answer: snapshot.answer, analysis: snapshot.analysis, sourceQuote: 'Three dots.', completedAnswer: 'There are three dots.' }] } }
  const log = lessonFileSchema.parse(JSON.parse(JSON.stringify({ format: 2, lessons: [lesson] })))
  await f.service.commit(store, f.source, [{ path: '.study/blocks/course.json', body: JSON.stringify(block), expected: null }, { path: '.study/openmaic-lessons.json', body: JSON.stringify(log), expected: null }, { path: '.study/sources/count.md', body: 'Three dots.', expected: null }], f.exec.signal)
  const feedback = { read: vi.fn(async () => ({ observations: [structuredClone(observation)], pending: [], omitted: 0, drafts: 0, revision: 'source-1', checkpoint: { bindingId: 'binding', attempts: [{ attemptId: 'attempt', seq: 1 }] } })), verify: vi.fn(async () => true) }
  Object.assign(f.ctx.studentOpenmaic, { feedback: () => feedback })
  const receipts = new Map()
  f.ctx.provide('credentials', { readRecord: async (key: string) => receipts.get(key), modifyRecord: async (key: string, update: () => Promise<unknown>) => { receipts.set(key, await update()) } })
  Object.assign(f.agent, { model: { current: () => ({ provider: 'fixture', model: 'review' }) } })
  let fails = true
  const stream = vi.fn(async function* () {
    if (fails) throw new Error('upstream_error')
    yield { type: 'text-delta', text: JSON.stringify({ questions: [{ id: 'q1', solvedAnswer: 'A', answerCorrect: true, explanationCorrect: true, sourceSupported: true, languageClear: true, scopeCorrect: true, reason: 'Counted three.' }], assessments: [{ responseId: 'r1', correct: true, reason: 'Original answer matches.' }] }) }
    yield { type: 'finish', reason: { kind: 'stop' } }
  })
  f.ctx.provide('llm', { stream })
  return { ...f, store, feedback, stream, observation, pass: () => { fails = false }, fail: () => { fails = true }, block: () => blockSchema.parse(JSON.parse(store.read('.study/blocks/course.json')!.body)) }
}

it('saves original answers and checkpoint before bounded review retries, then resumes without duplicates', async () => {
  const f = await syncFixture()
  expect(await courseOperation(f.exec, { action: 'sync', id: 'course' })).toMatchObject({ saved: 1, accepted: 0, pending: 1 })
  expect(f.stream).toHaveBeenCalledTimes(2)
  expect(f.block().responses).toMatchObject([{ id: 'r1', rawResponse: '"A"' }])
  expect(f.block().assessments).toMatchObject([{ result: 'unassessed', grading: 'pending' }])
  expect(JSON.parse(f.store.read('.study/openmaic-lessons.json')!.body).lessons[0].checkpoint.attempts).toEqual([{ attemptId: 'attempt', seq: 1 }])
  f.pass()
  expect(await courseOperation(f.exec, { action: 'sync', id: 'course' })).toMatchObject({ accepted: 1, pending: 0 })
  expect(f.block().assessments).toMatchObject([{ result: 'correct', contentReviewId: expect.stringMatching(/^[a-f0-9]{64}$/u) }])
  await courseOperation(f.exec, { action: 'sync', id: 'course' })
  expect(f.block().responses).toHaveLength(1)
  expect(f.block().assessments).toHaveLength(1)
  expect(f.stream).toHaveBeenCalledTimes(3)
  f.observation.result = 'incorrect'
  f.fail()
  await courseOperation(f.exec, { action: 'sync', id: 'course' })
  expect(f.block().assessments).toMatchObject([{ result: 'unassessed' }])
  expect(f.block().assessments[0]).not.toHaveProperty('contentReviewId')
  expect(f.block().responses[0]!.rawResponse).toBe('"A"')
})

it('does not publish a reviewed grade when the source changes during review', async () => {
  const f = await syncFixture()
  f.pass()
  // Three transport verifications precede the final post-review freshness check.
  f.feedback.verify.mockImplementation(async () => f.stream.mock.calls.length === 0)
  await courseOperation(f.exec, { action: 'sync', id: 'course' })
  expect(f.block().assessments).toMatchObject([{ result: 'unassessed' }])
})

it('freezes legacy application writes during migration and rejects writable temporary storage', async () => {
  const f = await fixture()
  const migrating = f.service.migrate(f.exec, f.source)
  expect(() => f.service.assertLegacyWrite(f.cwd)).toThrow('migrating')
  await migrating
  expect(() => f.service.assertLegacyWrite(f.cwd)).toThrow('SQLite')
  const context = new Context()
  onTestFinished(() => context.fiber.dispose())
  const temporary = new StudentRecords(context, { root: (await import('node:os')).tmpdir() })
  expect(() => temporary.assertProtected(f.exec)).toThrow('outside')
})

it('finishes admitted workspace operations before shutdown and rejects new writes', async () => {
  const f = await fixture(), store = await f.service.migrate(f.exec, f.source)
  let release!: () => void
  const waiting = new Promise<void>(resolve => { release = resolve })
  const admitted = f.service.run(f.cwd, async () => { await waiting; store.commit([{ path: '.study/sources/last.md', body: 'saved', expected: null }]) })
  const stopped = f.recordFiber.dispose()
  try { await expect(f.service.run(f.cwd, async () => undefined)).rejects.toThrow('stopping') }
  finally { release() }
  await admitted
  await stopped
  const reopened = new StudentRecordStore(store.path)
  expect(reopened.read('.study/sources/last.md')?.body).toBe('saved')
  reopened.close()
})

it('does not silently replace a format-1 archive with an empty database', async () => {
  const f = await fixture()
  await rm(join(f.cwd, '.study/settings.json'))
  await writeFile(join(f.cwd, '.study/state.json'), '{"format":1}')
  await expect(f.service.migrate(f.exec, f.source)).rejects.toThrow('format-1')
  expect(f.service.current(f.cwd)).toBeUndefined()
})

it('loads only the requested authoring schema without migrating learning records', async () => {
  const f = await fixture()
  expect(Object.keys(await courseOperation(f.exec, { action: 'schema' }) as object)).toEqual(['course'])
  expect(Object.keys(await courseOperation(f.exec, { action: 'schema', id: 'profile' }) as object)).toEqual(['profile'])
  await expect(courseOperation(f.exec, { action: 'schema', id: 'unknown' })).rejects.toThrow()
  expect(f.service.current(f.cwd)).toBeUndefined()
})

it('preserves answers but refuses grades when the original material changes during review', async () => {
  const f = await syncFixture()
  f.pass()
  const original = f.stream.getMockImplementation()!
  f.stream.mockImplementationOnce(async function* () {
    f.store.commit([{ path: '.study/sources/count.md', body: 'Changed material', expected: '1' }])
    yield* original()
  })
  expect(await courseOperation(f.exec, { action: 'sync', id: 'course' })).toMatchObject({ saved: 1, accepted: 0, pending: 1 })
  expect(f.block().responses).toHaveLength(1)
  expect(f.block().assessments[0]).not.toHaveProperty('contentReviewId')
})
