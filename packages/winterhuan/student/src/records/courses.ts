/** Course operations own identities, source snapshots, atomic saves and explicit recovery. */
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'
import { workspaceStudyFiles } from '../files/application.ts'
import { readWorkspace } from '../files/read.ts'
import { readLessonFile } from '../files/lessons.ts'
import type { StudentJsonValue } from '../types.ts'
import { blockSchema, termSettingsSchema, questionSchema, responseSchema, assessmentSchema } from '../files/schema.ts'
import { hasCourseWorkspace, validateCourseWorkspace } from '../files/course-validation.ts'
import { lessonFileSchema, lessonSchema, OPENMAIC_LESSONS_PATH } from '../openmaic.ts'
import { courseQuestionPlanSchema, teachingPlanSchema } from '../courses.ts'
import { knowledgeGenerationSchema, type KnowledgeGeneration, type KnowledgeBook } from '../knowledge/schema.ts'
import { selectedGenerationScope } from '../knowledge/read.ts'
import { generateCourse } from '../openmaic/agent.ts'
import { courseFeedback } from '../openmaic/feedback-agent.ts'
import { openmaicAcademicQuestion } from '../openmaic/feedback-consumer.ts'
import { openmaicEntityId } from '../openmaic/feedback.ts'
import { readStudentWorkspace } from '../transport.ts'
import { LocalContentReviewer, contentReviewReceiptSchema } from '../content-review.ts'
import { courseReviewModel, type CourseReviewInput, type CourseReviewResult } from '../openmaic/review.ts'
import { canonical } from '../learning/shared.ts'
import { recordHash, type StudentRecordStore, type RecordChange } from './store.ts'
import type {} from './service.ts'

type Execution = Pick<ToolExecution, 'agent' | 'signal'>
const requestSchema = z.object({ id: z.string(), requestId: z.string(), hash: z.string(), sessionId: z.string(), learnerId: z.string(), termId: z.string(), selection: knowledgeGenerationSchema, title: z.string(), subject: z.enum(['math', 'chinese', 'english']), sourcePath: z.string(), sourceHash: z.string(), lessonId: z.string().optional(), createdAt: z.number() }).strict()
/** Persisted admission is visible before any model output or external submission. */
export type CourseRequest = z.infer<typeof requestSchema>
const draftSchema = z.object({ title: z.string().min(1).max(120), requirement: z.string().min(1).max(4000), teaching: teachingPlanSchema, questionPlan: z.object({ revision: courseQuestionPlanSchema.shape.revision, target: courseQuestionPlanSchema.shape.target, questions: courseQuestionPlanSchema.shape.questions }).strict() }).strict()
/** Small commands shared by native tools, the authenticated CLI and Client. */
export interface CourseCommand { action: 'list' | 'read' | 'validate' | 'schema' | 'profile' | 'prepare' | 'continue' | 'sync' | 'finish' | 'results' | 'backup' | 'restore'; id?: string; draftPath?: string }
const commandSchema = z.object({ action: z.enum(['list', 'read', 'validate', 'schema', 'profile', 'prepare', 'continue', 'sync', 'finish', 'results', 'backup', 'restore']), id: z.string().min(1).max(160).optional(), draftPath: z.string().min(1).max(500).optional() }).strict()
const requestPath = (id: string) => `.study/requests/${id}.json`
const json = (value: unknown) => JSON.stringify(value)
const change = (store: StudentRecordStore, path: string, value: unknown): RecordChange => ({ path, body: json(value), expected: store.read(path) ? String(store.read(path)!.revision) : null })
/** List bounded request cards; no reads invoke models or migrate files. */
export function courseRequests(store: StudentRecordStore | undefined): CourseRequest[] {
  return (store?.rows('.study/requests/') ?? []).map(row => requestSchema.parse(JSON.parse(row.body))).sort((a, b) => b.createdAt - a.createdAt)
}
function settings(store: StudentRecordStore) { return termSettingsSchema.parse(JSON.parse(store.read('.study/settings.json')?.body ?? 'null')) }
function log(store: StudentRecordStore) { return lessonFileSchema.parse(JSON.parse(store.read(OPENMAIC_LESSONS_PATH)?.body ?? '{"format":2,"lessons":[]}')) }
function requireStore(exec: Execution) {
  if (!exec.agent?.session.header.cwd) throw new Error('Open a Student workspace.')
  const service = exec.agent.ctx.get('studentRecords')!
  service.assertProtected(exec)
  const store = service.current(exec.agent.session.header.cwd)
  if (!store) throw new Error('Save the learner profile before saving course records.')
  return { service, store, source: workspaceStudyFiles(exec) }
}
/** Store selected material and the request in one transaction before native admission. */
export async function admitCourse(exec: Execution, requestId: string, hash: string, selection: KnowledgeGeneration, books: KnowledgeBook[]): Promise<CourseRequest> {
  if (!exec.agent?.session.header.cwd) throw new Error('Open a Student workspace.')
  return exec.agent.ctx.get('studentRecords')!.run(exec.agent.session.header.cwd, () => saveAdmission(exec, requestId, hash, selection, books))
}
async function saveAdmission(exec: Execution, requestId: string, hash: string, selection: KnowledgeGeneration, books: KnowledgeBook[]): Promise<CourseRequest> {
  if (!exec.agent) throw new Error('Open a Student session.')
  const service = exec.agent.ctx.get('studentRecords')!
  const source = workspaceStudyFiles(exec)
  const store = service.ensure(exec)
  const owner = settings(store)
  if (!owner.learnerId) throw new Error('Save the learner profile before creating a course.')
  const id = recordHash(json([exec.agent.session.id, requestId])).slice(0, 40)
  const saved = store.read(requestPath(id))
  if (saved) { const prior = requestSchema.parse(JSON.parse(saved.body)); if (prior.hash !== hash) throw new Error('This request identity already belongs to different content.'); return prior }
  const { book, lessons } = selectedGenerationScope(books, selection)
  if (!['math', 'chinese', 'english'].includes(book.book.subject)) throw new Error('Choose a Chinese, mathematics or English textbook.')
  const parts: string[] = [`# ${book.book.title}`]
  for (const lesson of lessons) {
    parts.push(`## ${lesson.title}`)
    for (const id of lesson.pageIds) {
      const page = book.index!.pages.find(page => page.id === id)!
      if (!page.contentPath || !book.pages.some(page => page.id === id && page.hasContent && page.status === 'confirmed')) throw new Error('Confirm the selected textbook pages before generating a course.')
      const bytes = await source.read(page.contentPath, exec.signal, 49152)
      if (recordHash(Buffer.from(bytes).toString('utf8')) !== page.contentSha256) throw new Error('Textbook content changed. Refresh the selection.')
      parts.push(Buffer.from(bytes).toString('utf8'))
    }
  }
  const text = parts.join('\n\n')
  if (Buffer.byteLength(text) > 49152) throw new Error('Choose a smaller textbook section for one interactive course.')
  const sourceHash = recordHash(text), sourcePath = `.study/course-sources/course-${id}.md`
  const request = requestSchema.parse({ id, requestId, hash, sessionId: exec.agent.session.id, learnerId: owner.learnerId, termId: owner.termId, selection, subject: book.book.subject, title: 'unit' in selection.target ? selection.target.unit : lessons[0]!.title, sourcePath, sourceHash, createdAt: Date.now() })
  const changes = [change(store, requestPath(id), request)]
  exec.signal.throwIfAborted()
  store.commit(changes)
  return request
}

/** Execute one authorized operation; external calls run outside SQLite transactions. */
export async function courseOperation(exec: Execution, raw: CourseCommand): Promise<StudentJsonValue> {
  if (!exec.agent?.session.header.cwd) throw new Error('Open a Student workspace.')
  return exec.agent.ctx.get('studentRecords')!.run(exec.agent.session.header.cwd, () => executeCourse(exec, raw))
}
async function executeCourse(exec: Execution, raw: CourseCommand): Promise<StudentJsonValue> {
  const command = commandSchema.parse(raw)
  if (!exec.agent?.session.header.cwd) throw new Error('Open a Student workspace.')
  const ctx = exec.agent.ctx
  const source = workspaceStudyFiles(exec)
  if (command.action === 'validate') {
    const store = ctx.get('studentRecords')!.current(exec.agent.session.header.cwd), files = store ? store.files(source) : source
    const read = await readWorkspace(files, exec.signal), lessons = await readLessonFile(files, exec.signal)
    const issues = [...read.issues, ...lessons.issues, ...(lessons.file && read.workspace ? validateCourseWorkspace(lessons.file, read.workspace) : [])]
    return z.json().parse({ storage: store ? 'sqlite' : 'files', status: issues.length ? 'invalid' : read.status, issues: issues.slice(0, 20) })
  }
  if (command.action === 'schema') {
    const kind = z.enum(['course', 'profile']).parse(command.id ?? 'course')
    return z.json().parse({ [kind]: z.toJSONSchema(kind === 'course' ? draftSchema : termSettingsSchema.pick({ profile: true, materials: true, courses: true, interests: true, openmaic: true })) })
  }
  if (command.action === 'list' || command.action === 'read') {
    const store = ctx.get('studentRecords')!.current(exec.agent.session.header.cwd)
    const rows = courseRequests(store)
    if (command.action === 'list') return z.json().parse({ requests: rows.slice(0, 80), storage: store ? 'sqlite' : 'files' })
    const request = rows.find(row => row.id === command.id)
    if (!request || !store) throw new Error('Course request does not exist.')
    return z.json().parse({ request, source: store.read(request.sourcePath)?.body, lesson: log(store).lessons.find(lesson => lesson.id === request.lessonId) ?? null })
  }
  const store = ctx.get('studentRecords')!.ensure(exec)
  if (command.action === 'results') return z.json().parse(command.id && store.result(command.id) || { attempts: store.results(command.id) })
  if (command.action === 'backup') return { backupId: await ctx.get('studentRecords')!.backup(store) }
  if (command.action === 'restore') return z.json().parse(await ctx.get('studentRecords')!.restore(store, source, command.id ?? '', exec.signal))
  if (command.action === 'profile' || command.action === 'prepare') {
    if (!command.draftPath || command.draftPath.startsWith('.study/') && !command.draftPath.startsWith('.study/drafts/')) throw new Error('Write a draft outside formal records, then supply draftPath.')
    const draft: unknown = JSON.parse(Buffer.from(await source.read(command.draftPath, exec.signal, 65536)).toString('utf8'))
    if (command.action === 'profile') {
      const prior = store.read('.study/settings.json')
      const input = termSettingsSchema.pick({ profile: true, materials: true, courses: true, interests: true, openmaic: true }).parse(draft)
      const original = prior ? settings(store) : undefined
      const learnerId = original?.learnerId ?? randomUUID()
      const termId = store.term(learnerId, input.profile.schoolYear, input.profile.term) ?? randomUUID()
      const next = termSettingsSchema.parse({ ...original, ...input, format: 2, kind: 'term-settings', learnerId, termId, revision: (original?.revision ?? 0) + 1, updatedAt: Date.now() })
      await ctx.get('studentRecords')!.commit(store, source, [change(store, '.study/settings.json', next)], exec.signal)
      return { saved: true, learnerId: next.learnerId!, termId: next.termId }
    }
    const request = courseRequests(store).find(row => row.id === command.id)
    if (!request) throw new Error('Read the accepted course request before preparing it.')
    const input = draftSchema.parse(draft), owner = settings(store), lessons = log(store)
    if (request.learnerId !== owner.learnerId || request.termId !== owner.termId) throw new Error('The course belongs to a different learner or term.')
    const id = request.lessonId ?? `course-${request.id}`
    const previous = lessons.lessons.find(lesson => lesson.id === id)
    if (previous && previous.status !== 'planned') throw new Error('This course was already submitted. Continue its existing identity; explicit replacement needs a new request.')
    const block = blockSchema.parse({ format: 2, kind: 'block', learnerId: owner.learnerId, termId: owner.termId, id, courseSessionId: request.sessionId, subject: request.subject, mode: 'foundation', startedAt: request.createdAt, context: { profile: owner.profile }, questions: [], responses: [], assessments: [], hints: [] })
    const lesson = lessonSchema.parse({ id, status: 'planned', purpose: 'foundation', foundationConfirmation: `Selected textbook: ${request.title}`, subject: request.subject, learnerId: owner.learnerId, termId: owner.termId, blockId: id, title: input.title, requirement: input.requirement, teaching: input.teaching, questionPlan: { ...input.questionPlan, source: { path: request.sourcePath, sha256: request.sourceHash } }, base: ctx.get('studentOpenmaic')!.connection.baseUrl, createdAt: previous?.createdAt ?? new Date(request.createdAt).toISOString(), updatedAt: new Date().toISOString(), activity: { state: 'not-started', blockId: id } })
    if (lesson.questionPlan!.questions.some(question => !store.read(request.sourcePath)!.body.includes(question.sourceQuote))) throw new Error('Each planned question requires an exact quote from the selected textbook.')
    const changes = [change(store, OPENMAIC_LESSONS_PATH, { ...lessons, lessons: [...lessons.lessons.filter(row => row.id !== id), lesson] }), change(store, requestPath(request.id), { ...request, lessonId: id })]
    if (!store.read(`.study/blocks/${id}.json`)) changes.push(change(store, `.study/blocks/${id}.json`, block))
    await ctx.get('studentRecords')!.commit(store, source, changes, exec.signal)
    return { saved: true, lessonId: id, blockId: id, learnerId: owner.learnerId!, termId: owner.termId }
  }
  const lessonId = courseRequests(store).find(row => row.id === command.id)?.lessonId ?? command.id
  if (!lessonId) throw new Error('Select the original course.')
  if (command.action === 'finish') {
    await syncCourse(exec, lessonId)
    const attempt = store.results(lessonId)[0]
    if (!attempt?.started_at) throw new Error('Open the course before completing a study.')
    store.finish(attempt.attempt_id)
    return z.json().parse(store.result(attempt.attempt_id))
  }
  if (command.action === 'sync') return syncCourse(exec, lessonId)
  const lessons = log(store), lesson = lessons.lessons.find(lesson => lesson.id === lessonId)
  if (!lesson?.learnerId || !lesson.termId || !lesson.blockId) throw new Error('Prepare the accepted course request first.')
  let result
  try { result = await generateCourse(ctx, { learnerId: lesson.learnerId, termId: lesson.termId, blockId: lesson.blockId, ...(lesson.jobId ? { jobId: lesson.jobId } : { requirement: lesson.requirement }) }, exec) }
  catch (error) {
    if (!exec.signal.aborted) await ctx.get('studentRecords')!.commit(store, source, [change(store, OPENMAIC_LESSONS_PATH, { ...lessons, lessons: lessons.lessons.map(row => row.id === lessonId ? { ...row, error: '生成暂时中断，可继续原课程。' } : row) })], exec.signal)
    throw error
  }
  const generated = z.object({ status: z.enum(['generating', 'ready', 'failed']), jobId: z.string(), pollUrl: z.string(), learnerKey: z.string(), classroomId: z.string().optional(), url: z.string().optional(), retryable: z.boolean() }).safeParse(result)
  if (!generated.success) {
    const rejected = z.object({ status: z.literal('review-rejected'), issues: z.array(z.string()) }).safeParse(result)
    if (rejected.success) await ctx.get('studentRecords')!.commit(store, source, [change(store, OPENMAIC_LESSONS_PATH, { ...lessons, lessons: lessons.lessons.map(row => row.id === lessonId ? { ...row, error: rejected.data.issues.join('；').slice(0, 1000) } : row) })], exec.signal)
    return z.json().parse(result)
  }
  const latest = log(store)
  const original = latest.lessons.find(row => row.id === lessonId)!
  await ctx.get('studentRecords')!.commit(store, source, [change(store, OPENMAIC_LESSONS_PATH, { ...latest, lessons: latest.lessons.map(row => row.id === lessonId ? { ...original, ...generated.data, error: undefined, updatedAt: new Date().toISOString() } : row) })], exec.signal)
  if (generated.data.status !== 'ready') return z.json().parse(generated.data)
  let reviewed: { input: CourseReviewInput; review: CourseReviewResult } | undefined
  const review = await courseFeedback(ctx, { action: 'review', lessonId }, exec, (input, review) => { reviewed = { input, review } })
  const approved = z.object({ quality: lessonSchema.shape.quality.unwrap(), feedback: lessonSchema.shape.feedback.unwrap(), questions: z.array(questionSchema) }).parse(review)
  const before = log(store), current = before.lessons.find(row => row.id === lessonId)!, blockPath = `.study/blocks/${current.blockId}.json`
  const block = blockSchema.parse(JSON.parse(store.read(blockPath)!.body))
  if (block.questions.length && canonical(block.questions) !== canonical(approved.questions)) throw new Error('The original course questions changed; preserve its saved answers.')
  await ctx.get('studentRecords')!.commit(store, source, [change(store, blockPath, { ...block, questions: approved.quality.status === 'passed' ? approved.questions : [] }), change(store, OPENMAIC_LESSONS_PATH, { ...before, lessons: before.lessons.map(row => row.id === lessonId ? { ...row, quality: approved.quality, feedback: approved.feedback, updatedAt: new Date().toISOString() } : row) })], exec.signal)
  if (reviewed) store.publish(lessonId, reviewed.input, reviewed.review)
  return { lessonId, status: approved.quality.status === 'passed' ? 'ready' : 'review-rejected' }
}

/** Save all original answers before isolated assessment review; interruptions leave them recoverable. */
export async function syncCourse(exec: Execution, lessonId: string): Promise<StudentJsonValue> {
  const { service, store, source } = requireStore(exec)
  const ctx = exec.agent!.ctx
  const { read, openmaic } = await readStudentWorkspace(exec, undefined, lessonId)
  if (!hasCourseWorkspace(read)) throw new Error('Restore valid original course ownership before synchronization.')
  const lesson = log(store).lessons.find(row => row.id === lessonId)
  const fact = openmaic.find(row => row.lessonId === lessonId)
  if (!lesson?.feedback || !fact?.source || !lesson.blockId) throw new Error('The original classroom answers are unavailable. Continue the same course later.')
  const path = `.study/blocks/${lesson.blockId}.json`
  let block = store.courseHistory(lesson.blockId)!
  store.capture(lessonId, fact.source)
  const observations = fact.source.observations.filter(observation => store.studiedSubmission(lessonId, observation.source.attemptId, observation.source.submission.id))
  for (const observation of observations) {
    const question = openmaicAcademicQuestion(observation)
    const prior = block.questions.find(row => row.id === question.id)
    if (!prior || canonical(prior) !== canonical(question)) throw new Error('The submitted answer references a changed or unpublished question.')
    const response = responseSchema.parse({ id: observation.responseId, questionId: observation.questionId, rawResponse: JSON.stringify(observation.source.submittedAnswer), assistance: 'unknown', answerDate: { kind: 'unknown' }, source: observation.source })
    const saved = block.responses.find(row => row.id === response.id)
    if (saved && (saved.rawResponse !== response.rawResponse || canonical(saved.source) !== canonical(response.source))) throw new Error('Original classroom response identity conflicts with saved input.')
    if (!saved) block.responses.push(response)
    const priorGrade = block.assessments.find(row => row.responseId === response.id)
    if (!priorGrade || priorGrade.result !== observation.result || priorGrade.grading !== observation.grading || canonical(priorGrade.official ?? null) !== canonical(observation.official ?? null) || canonical(priorGrade.officialHistory ?? null) !== canonical(observation.officialHistory ?? null)) {
      const pendingGrade = assessmentSchema.parse({ id: openmaicEntityId('a', [response.id]), responseId: response.id, result: 'unassessed', grading: 'pending', ...(observation.official ? { official: observation.official, officialHistory: observation.officialHistory } : {}), assistance: response.assistance, assessedAt: priorGrade?.assessedAt ?? Date.now(), feedback: 'Original answer saved; feedback is not yet reviewed.', answerEvidence: question.answerEvidence })
      block.assessments = [...block.assessments.filter(row => row.responseId !== response.id), pendingGrade]
    }
  }
  const pendingKey = (row: NonNullable<typeof block.pendingOpenmaic>[number]) => canonical([row.binding.bindingId, row.record.sessionId, row.record.id])
  const pending = new Map((block.pendingOpenmaic ?? []).map(row => [pendingKey(row), row]))
  for (const row of fact.source.pending) if (!pending.has(pendingKey(row))) pending.set(pendingKey(row), row)
  block.pendingOpenmaic = [...pending.values()]
  const savedLog = log(store)
  await service.commit(store, source, [change(store, path, block), change(store, OPENMAIC_LESSONS_PATH, { ...savedLog, lessons: savedLog.lessons.map(row => row.id === lessonId ? { ...row, checkpoint: fact.source!.checkpoint, updatedAt: new Date().toISOString() } : row) })], exec.signal)
  const reviewer = new LocalContentReviewer({
    load: async id => store.review(id),
    save: async (_id, payload) => { store.receipt('assessment', contentReviewReceiptSchema.parse(payload)) },
  })
  if (!lesson.questionPlan) return { lessonId, saved: observations.length, accepted: 0, pending: observations.length + fact.source.pending.length }
  const material = lesson.questionPlan.questions.map(question => question.sourceQuote).join('\n\n')
  const route = courseReviewModel(ctx, exec)
  let accepted = 0
  for (const observation of observations) {
    exec.signal.throwIfAborted()
    block = store.courseHistory(lesson.blockId)!
    const response = block.responses.find(row => row.id === observation.responseId)!, question = block.questions.find(row => row.id === response.questionId)!
    const previous = block.assessments.find(row => row.responseId === response.id)
    const assessment = assessmentSchema.parse({ id: openmaicEntityId('a', [response.id]), responseId: response.id, result: observation.result, grading: observation.grading, ...(observation.official ? { official: observation.official, officialHistory: observation.officialHistory } : {}), assistance: response.assistance, assessedAt: previous?.assessedAt ?? Date.now(), feedback: 'Checked against the original frozen criterion.', answerEvidence: question.answerEvidence })
    const candidate = { owner: { path, learnerId: block.learnerId!, termId: block.termId, id: block.id }, subject: block.subject, context: block.context, source: { ...lesson.questionPlan.source, text: material }, questions: [question], responses: [response], assessments: [assessment] }
    const expected = String(store.read(path)!.revision)
    if (observation.sourceStatus !== 'known' || observation.grading === 'pending' || observation.grading === 'conflict') continue
    let verdict
    try { verdict = await reviewer.review(candidate, route.model, route.generate, exec.signal) }
    catch (error) { if (exec.signal.aborted) throw error; continue }
    if (verdict.status !== 'passed') continue
    if (!await ctx.get('studentOpenmaic')!.feedback(exec.agent!.session.header.cwd!).verify({ learnerId: lesson.learnerId!, termId: lesson.termId!, blockId: lesson.blockId, classroomId: lesson.classroomId!, base: lesson.base, learnerKey: lesson.learnerKey! }, lesson.feedback, exec.signal, fact.source.revision)) continue
    if (canonical(log(store).lessons.find(row => row.id === lessonId)?.questionPlan) !== canonical(lesson.questionPlan)) continue
    store.receipt('assessment', verdict)
    const next = { ...block, assessments: [...block.assessments.filter(row => row.responseId !== response.id), { ...assessment, contentReviewId: verdict.reviewId }] }
    await service.commit(store, source, [{ path, body: json(next), expected }], exec.signal)
    accepted++
  }
  return { lessonId, saved: observations.length, accepted, pending: observations.length - accepted + fact.source.pending.length }
}
