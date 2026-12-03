/** Read-only application and CLI queries consume the same validated entity files. */
import type { WorkspaceRead, ObservedFile } from '../files/read.ts'
import type { FileIssue } from '../files/validation.ts'
import type { TermSettings } from '../files/schema.ts'
import { stateSchema, type StudyState } from '../schema.ts'
import { migrateStudyFile } from '../files/legacy.ts'
import { dashboard } from '../dashboard.ts'
import type { InteractiveLessons } from '../openmaic.ts'
import { checkInHistory, curriculumView, exercisesFor, objectiveElements, reviewPlan } from './view.ts'
import { evidenceOf } from './evidence.ts'
import { studyDay, taughtUnit, canonical } from './shared.ts'
import { projectWorkspace } from '../files/projection.ts'
import { diagnosticFor, insightSummary, studyInsight, learningContinuation, capabilityProgress } from './mastery.ts'
import { studyStatus, weeklySummary, timeStatus, summaryMinutes } from './status.ts'
import { effectiveKnowledge, knowledgeSources } from '../capabilities.ts'
import { builtinObjectiveAnywhere, curriculumFor, subjectExercises, subjectIdeas } from '../curriculum.ts'
import { z } from 'zod'
import type { StudentJsonValue } from '../types.ts'
import { applyCapabilityView } from './capability-view.ts'
import { dailyLearning } from './daily.ts'
import { StudyReadCache } from '../files/cache.ts'

/** Bounded read query; an explicit clock belongs to the caller. */
export interface WorkspaceQuery {
  kind: 'daily-plan' | 'capability-progress' | 'capabilities' | 'families' | 'knowledge-sources' | 'legacy-references' | 'learning-context' | 'summary' | 'files' | 'settings' | 'status' | 'curriculum' | 'elements' | 'exercises' | 'review-sheet' | 'diagnose' | 'weak' | 'due' | 'pending' | 'progress' | 'concepts' | 'objectives' | 'relations' | 'worksheets' | 'paper-results' | 'materials' | 'mistakes' | 'sessions' | 'attempts'
  subject?: 'math' | 'chinese' | 'english'; id?: string; unit?: string; grade?: number; term?: 'first' | 'second'; offset?: number
}
/** Dynamic CLI projection; typed page consumers use queryDashboard and the validated file DTOs. */
export interface WorkspaceQueryResult<T = unknown> { status: WorkspaceRead['status'] | 'partial'; versions: Pick<ObservedFile, 'path' | 'targetKey' | 'version'>[]; issues?: FileIssue[]; refreshAfter?: number; data?: T }
function workspaceProjection(read: WorkspaceRead, now: number) {
  const workspaceQueryCache = (read.cache ??= new StudyReadCache()).queries
  const workspace = read.workspace!
  const identity = read.files.find(file => file.path === '.study/settings.json')!.targetKey
  const signature = JSON.stringify([[...read.files, ...read.archiveFiles ?? []].map(({ path, targetKey, version }) => ({ path, targetKey, version })), workspace.nativeSources ?? [], workspace.openmaicSources ?? [], read.archiveIssues ?? [], read.sourceVerification ?? null])
  let cached = workspaceQueryCache.get(identity)
  if (!cached || cached.signature !== signature || now >= cached.refreshAfter || now < cached.at) {
    const state = projectWorkspace(workspace, now)
    cached = { signature, state, at: now, refreshAfter: nextRefreshAfter(state, now), queries: new Map() }
    if (workspaceQueryCache.size >= 8) workspaceQueryCache.clear()
    workspaceQueryCache.set(identity, cached)
  }
  return cached
}

/**
 * Read a dashboard using the same version- and time-bound projection as other workspace queries.
 * @param read - independently validated current files.
 * @param now - caller clock.
 * @param options - selected dashboard page and scope.
 * @param lessons - separately read classroom status.
 * @returns current data for valid files or a labelled legacy display; failures retain their file issues.
 */
export function queryWorkspaceDashboard(read: WorkspaceRead, now: number, options: Parameters<typeof dashboard>[2] = {}, lessons?: InteractiveLessons): WorkspaceQueryResult<ReturnType<typeof queryDashboard>> {
  const facts = { status: read.status, versions: read.files.map(({ path, targetKey, version }) => ({ path, targetKey, version })), issues: read.issues }
  if (read.status === 'legacy') return { ...facts, data: queryDashboard(stateSchema.parse(migrateStudyFile(structuredClone(read.legacy))), now, options, lessons) }
  return (read.status === 'valid' || read.status === 'invalid' && read.issues.every(issue => issue.path.startsWith('.study/plans'))) && read.workspace ? { ...facts, data: applyCapabilityView(queryDashboard(workspaceProjection(read, now).state, now, options, lessons), read.workspace, workspaceProjection(read, now).state, now) } : facts
}
/**
 * Query current validated facts. Settings and materials remain explicitly partial when unrelated entities fail.
 * @param read - one consistent workspace read.
 * @param request - bounded projection selector.
 * @param now - caller's clock in milliseconds.
 * @returns the requested projection, source versions and next refresh time; cached nested values are read-only to callers.
 */
export function queryWorkspace(read: WorkspaceRead, request: WorkspaceQuery & { kind: 'settings' }, now: number): WorkspaceQueryResult<TermSettings>
/**
 * Query current validated facts; incomplete evidence never produces a complete statistics projection.
 * @param read - one consistent workspace read.
 * @param request - bounded projection selector.
 * @param now - caller's clock in milliseconds.
 * @returns requested data, explicit partial or failure status, versions and next refresh time.
 */
export function queryWorkspace(read: WorkspaceRead, request: WorkspaceQuery, now: number): WorkspaceQueryResult
export function queryWorkspace(read: WorkspaceRead, request: WorkspaceQuery, now: number): WorkspaceQueryResult {
  const versions = read.files.map(({ path, targetKey, version }) => ({ path, targetKey, version }))
  const relevantInvalid = request.kind === 'files' ? false : request.kind === 'settings' || request.kind === 'materials' ? read.issues.some(issue => issue.path === '.study/settings.json') : request.kind === 'learning-context' ? read.issues.some(issue => issue.path === '.study/settings.json' || issue.path.startsWith('.study/blocks')) : read.status !== 'valid'
  if (!read.workspace || relevantInvalid || ['changing', 'legacy', 'archived', 'missing'].includes(read.status)) return { status: read.status, issues: read.issues, versions }
  const workspace = read.workspace
  if (request.kind === 'files') return { status: read.status === 'valid' ? 'valid' : 'partial', issues: read.issues, versions, data: workspace }
  if (request.kind === 'settings') return { status: read.status === 'valid' ? 'valid' : 'partial', issues: read.issues, versions, data: workspace.settings }
  if (['capabilities', 'families', 'knowledge-sources', 'legacy-references'].includes(request.kind)) {
    const knowledge = effectiveKnowledge(workspace.collections?.knowledge)
    const items = request.kind === 'capabilities' ? knowledge.goals : request.kind === 'families' ? knowledge.families : request.kind === 'legacy-references' ? workspace.collections?.legacyReferences ?? [] : []
    const selected = items.filter(item => (!request.subject || 'subject' in item && item.subject === request.subject) && (!request.id || ('id' in item ? item.id : item.oldId) === request.id))
    const offset = Math.max(0, request.offset ?? 0)
    return { status: read.status === 'valid' ? 'valid' : 'partial', versions, issues: read.issues,
      data: request.kind === 'knowledge-sources' ? knowledgeSources() : { learnerId: workspace.settings.learnerId ?? null, items: selected.slice(offset, offset + 20), total: selected.length, offset, ...(request.kind === 'families' ? { aliases: knowledge.familyAliases } : {}) } }
  }
  const cached = workspaceProjection(read, now)
  const { state, refreshAfter } = cached
  const index = evidenceOf(state)
  if (request.kind === 'daily-plan') return { status: read.status, issues: read.issues, versions, refreshAfter, data: dailyLearning(read, state, now, request.subject, request.id) }
  if (request.kind === 'capability-progress') return { status: read.status, versions, refreshAfter, data: capabilityProgress(workspace, state, now).filter(item => (!request.subject || item.subject === request.subject) && (!request.id || item.id === request.id)) }
  if (request.kind === 'learning-context') {
    const active = workspace.blocks.find(block => !block.courseSessionId && block.endedAt === undefined)
    const currentQuestion = active?.questions.find(question => question.id === active.currentQuestionId)
    const originals = active?.responses.filter(response => response.questionId === currentQuestion?.id) ?? []
    const selected = originals.find(response => response.id === active?.currentResponseId) ?? originals.at(-1)
    const recent = originals.slice(-20)
    if (selected && !recent.some(response => response.id === selected.id)) recent[0] = selected
    const responses = recent.map(response => { const effective = index.entries.find(item => item.ownerId === active?.id && item.responseId === response.id); return { ...response, answerDate: effective?.answerDate ?? { kind: 'unknown' }, assistance: effective?.assistance ?? 'unknown', sourceStatus: effective?.sourceStatus ?? 'unknown', effectiveResult: effective?.result ?? 'unassessed' } })
    const knowledge = effectiveKnowledge(workspace.collections?.knowledge)
    const capability = currentQuestion?.capability ? knowledge.goals.find(goal => goal.id === currentQuestion.capability?.goalId) : undefined
    const target = capability ? { ...capability, goal: capability.criterion, method: currentQuestion!.capability!.scope.modality } : currentQuestion && typeof currentQuestion.objectiveId === 'string' ? builtinObjectiveAnywhere(currentQuestion.objectiveId) ?? workspace.collections?.objectives.find(goal => goal.id === currentQuestion.objectiveId) : undefined
    const selectedProfile = active?.context.profile ? { ...active.context.profile, ...active.context.scope } : state.profile
    const scopedState = { ...state, profile: selectedProfile }
    const elements = currentQuestion && typeof currentQuestion.objectiveId === 'string' ? objectiveElements(scopedState, currentQuestion.objectiveId) : undefined
    const savedResponse = responses.find(response => response.id === active?.currentResponseId) ?? responses.at(-1) ?? null
    const declaredAssessment = savedResponse ? active?.assessments.find(assessment => assessment.responseId === savedResponse.id) ?? null : null
    const effectiveAssessment = savedResponse ? index.entries.find(item => item.ownerId === active?.id && item.responseId === savedResponse.id) : undefined
    const savedAssessment = declaredAssessment && savedResponse?.source.kind === 'openmaic' ? { ...declaredAssessment, declaredResult: declaredAssessment.result, result: effectiveAssessment?.result ?? 'unassessed', assistance: effectiveAssessment?.assistance ?? 'unknown' } : declaredAssessment
    const daily = dailyLearning(read, state, now)
    const continuation = learningContinuation(workspace, state, now, request.subject, read.sourceVerification)
    const closed = daily.saved?.state === 'completed' && daily.phase !== 'learning'
    const discardedSheets = new Set<string>(workspace.worksheets.filter(sheet => sheet.discardedAt !== undefined).map(sheet => sheet.id))
    const pendingFacts = index.entries.filter(item => (item.ownerKind !== 'worksheet' || !discardedSheets.has(item.ownerId)) && (item.answerDate.kind === 'unknown' || item.assistance === 'unknown' || item.sourceStatus === 'unknown' || !item.objectiveId))
    return { status: read.status === 'valid' ? 'valid' : 'partial', issues: read.issues, versions, refreshAfter, data: { termId: workspace.settings.termId, learnerId: workspace.settings.learnerId ?? null,
      activeBlock: active ? { id: active.id, subject: active.subject, mode: active.mode, context: active.context, currentQuestionId: active.currentQuestionId } : null, currentQuestion: currentQuestion ?? null, activeQuestions: active?.questions ?? [], responses, daily,
      ...continuation, ...(!request.subject && daily.saved ? { nextAction: daily.nextAction, ...(closed ? { legalActions: ['extra', 'view-summary'] } : {}) } : {}), ...(read.status !== 'valid' ? { nextAction: null, legalActions: [] } : {}), archiveIssues: read.archiveIssues ?? [],
      assessments: active?.assessments.filter(assessment => responses.some(response => response.id === assessment.responseId)) ?? [], savedResponse, savedAssessment, pendingAssessment: savedResponse !== null && savedAssessment === null,
      target: target ? { id: target.id, title: target.title, goal: target.goal, method: target.method, source: currentQuestion?.source, facts: elements?.facts ?? [] } : null,
      pendingFactCount: pendingFacts.length,
      pendingFacts: pendingFacts.slice(0, 20).map(item => ({ ownerId: item.ownerId, ownerKind: item.ownerKind, responseId: item.responseId, subject: item.subject, topic: item.topic, fields: [...(item.answerDate.kind === 'unknown' ? ['answerDate'] : []), ...(item.assistance === 'unknown' ? ['assistance'] : []), ...(item.sourceStatus === 'unknown' ? ['source'] : []), ...(item.basisStatus ? ['answerBasis'] : !item.objectiveId ? ['objectiveId'] : [])] })),
      sourceVerification: read.sourceVerification ?? { native: [], openmaic: [] },
      officialFeedback: index.entries.filter(item => item.source.kind === 'openmaic').slice(-20).map(item => {
        const original = [workspace, ...(workspace.archivedEvidence ?? []).map(archive => archive.workspace)].find(owner => owner.settings.termId === item.termId)
        const question = original?.blocks.find(block => block.id === item.ownerId)?.questions.find(question => question.id === item.questionId)
        return { termId: item.termId, ownerId: item.ownerId, responseId: item.responseId, questionId: item.questionId, objectiveId: item.objectiveId ?? null, rawResponse: item.rawResponse, prompt: question?.prompt ?? null, feedback: item.feedback ?? '', result: item.result, grading: item.grading ?? 'pending', official: item.official ?? null, officialHistory: item.officialHistory ?? [], sourceStatus: item.sourceStatus, assistance: item.assistance, answerDate: item.answerDate }
      }),
      capability: capability ?? null, sourceExercise: currentQuestion?.capability ? knowledge.families.find(family => family.id === (knowledge.familyAliases[currentQuestion.capability!.familyId] ?? currentQuestion.capability!.familyId))?.representative ?? null : null,
      seeds: currentQuestion && typeof currentQuestion.objectiveId === 'string' ? subjectExercises(active!.subject).filter(item => item.objectiveId === currentQuestion.objectiveId).slice(0, 3) : [],
      elements: elements ? { ...elements, exercises: elements.exercises.slice(0, 3) } : null,
    } }
  }
  if (request.kind === 'curriculum' && !request.subject) throw new Error('知识地图查询需要指定科目（subject）。')
  if (request.kind === 'curriculum') return { status: read.status, versions, refreshAfter, data: { revision: state.revision, curriculum: applyCapabilityView(queryDashboard(state, now, { ...(request.subject ? { subject: request.subject } : {}), tab: 'map', ...(request.grade !== undefined ? { mapGrade: request.grade } : {}), ...(request.term ? { mapTerm: request.term } : {}) }), workspace, state, now).study?.curriculum ?? null } }
  if (request.kind === 'weak') return { status: read.status, versions, refreshAfter, data: { items: capabilityProgress(workspace, state, now).filter(item => (!request.subject || item.subject === request.subject) && ['weak', 'due'].includes(item.level)).slice(request.offset ?? 0, (request.offset ?? 0) + 20) } }
  if (request.kind === 'summary') {
    const summary = cached.summary ??= (() => {
      const legacy = weeklySummary(state, now, studyInsight(state, now))
      const progress = learningContinuation(workspace, state, now).goalProgress
      const firstDay = studyDay(now - 6 * 86_400_000)
      return { ...legacy, masteredGoals: progress.filter(item => item.level === 'mastered' && !item.baseline && item.firstMasteredDay && item.firstMasteredDay >= firstDay).length,
        recoveredGoals: progress.filter(item => item.level === 'mastered' && item.recoveredDay && item.recoveredDay >= firstDay).length }
    })()
    const minutesByDay = summaryMinutes(state, now)
    return { status: 'valid', versions, refreshAfter, data: { ...summary, minutesByDay, activeDays: minutesByDay.filter(item => item.minutes > 0).length } }
  }
  const key = canonical(request)
  let data = cached.queries.get(key)
  if (!data) {
    data = queryStudy(state, request.kind, request.offset ?? 0, request, now)
    if (cached.queries.size >= 8) cached.queries.clear()
    cached.queries.set(key, data)
  }
  return { status: read.status === 'valid' ? 'valid' : 'partial', issues: read.issues, versions, refreshAfter, data: request.kind === 'status' ? { ...data, ...timeStatus(state, now) } : data }
}

/**
 * Bounded history and status queries. Only the requested collection is computed; offset pagination applies to every collection.
 * @param state - current durable learning state, or undefined before setup.
 * @param kind - record collection or projection to read.
 * @param offset - zero-based collection offset.
 * @param options - optional exact record ID, subject and unit filters, grade/term for browsing another knowledge map or a cross-grade check-in plan.
 * @param now - explicit query clock; legacy tool callers default to the host clock.
 * @returns the projection or one page of records.
 */
export function queryStudy(state: StudyState | undefined, kind: string, offset: number, options: { id?: string; subject?: 'chinese' | 'math' | 'english'; unit?: string; grade?: number; term?: 'first' | 'second' } = {}, now = Date.now()): Record<string, unknown> {
  if (!state) return { phase: 'setup-required', path: '.study/state.json' }
  const { id, subject, unit } = options
  if (kind === 'status') {
    const summary = studyStatus(state, now)
    return { ...summary, ...insightSummary(studyInsight(state, now)),
      progress: summary.progress.slice(0, 20), progressCount: summary.progress.length,
      dueMistakes: summary.dueMistakes.slice(0, 20), dueMistakeCount: summary.dueMistakes.length,
      pendingMistakes: summary.pendingMistakes.slice(0, 20), pendingMistakeCount: summary.pendingMistakes.length,
      teachingQueue: state.teachingQueue.slice(0, 20), teachingQueueCount: state.teachingQueue.length,
      workbookDrafts: state.workbookDrafts.slice(0, 20), workbookDraftCount: state.workbookDrafts.length,
      workbookResults: state.workbookResults.slice(-20).reverse(), workbookResultCount: state.workbookResults.length,
      more: 'The study skill owns what to do next; kind=progress, due, weak, exercises or curriculum with offset pages more records. Preserve unfinished work and explicitly selected goals before recommendations. interests and interestFocus wrap question context; facts stay on the knowledge map. dueToday lists at most two optional reviews. openmaic.baseUrl is the interactive-lesson service; author its independent lesson log and validate it with the packaged CLI.',
    }
  }
  if (kind === 'curriculum') {
    if (!subject) throw new Error('知识地图查询需要指定科目（subject）。')
    const scope = options.grade !== undefined || options.term !== undefined ? { grade: options.grade ?? state.profile.grade, term: options.term ?? state.profile.term } : undefined
    return { revision: state.revision, curriculum: curriculumView(state, subject, studyInsight(state, now), scope) }
  }
  if (kind === 'elements') {
    if (!subject) throw new Error('知识要素查询需要指定科目（subject）。')
    if (options.grade !== undefined || options.term !== undefined) throw new Error('知识要素只支持当前学期的知识地图。')
    const file = curriculumFor(state.profile, subject)
    if (!file) throw new Error('当前档案没有该科知识地图。')
    const page = file.objectives
      .filter(objective => {
        const unitId = file.concepts.find(concept => concept.id === objective.conceptIds[0])?.unit ?? ''
        if (!taughtUnit(state, subject, unitId)) return false
        if (unit !== undefined && unitId !== unit) return false
        return id === undefined || objective.id === id
      })
      .map(objective => {
        const elements = objectiveElements(state, objective.id)
        const unitId = file.concepts.find(concept => concept.id === objective.conceptIds[0])?.unit ?? ''
        return {
          id: objective.id, title: objective.title, goal: objective.goal, method: objective.method, unit: unitId,
          errorTypes: elements?.errorTypes ?? [], questionPoints: elements?.questionPoints ?? [], variationAxes: elements?.variationAxes ?? [],
          misconceptions: elements?.misconceptions ?? [], examples: elements?.examples ?? [], hintLadder: elements?.hintLadder ?? ['', '', ''],
          exercises: elements?.exercises ?? [],
          knowledgePoints: file.concepts.filter(concept => objective.conceptIds.includes(concept.id)).map(concept => ({
            id: concept.id, name: concept.name, definition: concept.definition, example: concept.example,
            ...((concept.ideaIds?.length ?? 0) > 0 ? { ideas: subjectIdeas(subject).filter(idea => concept.ideaIds?.includes(idea.id)).map(idea => ({ id: idea.id, name: idea.name, definition: idea.definition, example: idea.example })) } : {}),
            ...(concept.facts !== undefined ? { facts: concept.facts } : {}),
            ...(concept.misconceptions !== undefined ? { misconceptions: concept.misconceptions } : {}),
            ...(concept.examples !== undefined ? { examples: concept.examples } : {}),
          })),
        }
      })
    return {
      revision: state.revision, subject, objectives: page.slice(offset, offset + 20),
      nextOffset: offset + 20 < page.length ? offset + 20 : null,
      more: 'Write questions and hints from these elements, reference exercises and the hint ladder; the full rules live in the study skill.',
    }
  }
  if (kind === 'exercises') {
    const subjects = subject ? [subject] : (['chinese', 'math', 'english'] as const)
    const saved = state.exercises.filter(item => !subject || item.subject === subject)
    const seen = new Set(saved.map(item => item.id))
    const shipped = subjects.flatMap(sub => subjectExercises(sub)).filter(item => !seen.has(item.id))
    const all = [...saved.map(item => ({ ...item, source: 'workspace' as const })), ...shipped.map(item => ({ ...item, source: 'shipped' as const }))]
    const filtered = all.filter(item => {
      if (id !== undefined && item.id !== id && item.objectiveId !== id) return false
      if (unit !== undefined) {
        const objective = builtinObjectiveAnywhere(item.objectiveId)
        if (objective?.unit !== unit) return false
      }
      return true
    })
    return {
      revision: state.revision, total: filtered.length, items: filtered.slice(offset, offset + 20),
      nextOffset: offset + 20 < filtered.length ? offset + 20 : null,
    }
  }
  if (kind === 'review-sheet') {
    if (!subject) throw new Error('巩固卷查询需要指定科目（subject）。')
    return { revision: state.revision, ...reviewPlan(state, subject, now),
      more: 'Write one new question per pick and one per objectiveFill; variant distance and reuse limits are schema-enforced and explained in the study skill.', }
  }
  if (kind === 'diagnose') {
    const scope = options.grade !== undefined || options.term !== undefined
      ? { grade: options.grade ?? state.profile.grade, term: options.term ?? state.profile.term, ...(options.unit !== undefined ? { units: [options.unit] } : {}) }
      : undefined
    if (scope && !subject) throw new Error('跨年级摸底计划需要指定科目（subject）。')
    const diagnostics = (scope && subject ? [diagnosticFor(state, subject, now, scope)] : studyInsight(state, now).diagnostics)
      .filter(plan => !subject || plan.subject === subject)
      .map(plan => ({
        ...plan,
        sample: plan.sample.map(sample => {
          const exercise = exercisesFor(state, sample.id).find(item => item.role === 'diagnose') ?? exercisesFor(state, sample.id)[0]
          return { ...sample, ...(exercise !== undefined ? { exercise } : {}) }
        }),
      }))
    return { revision: state.revision, diagnostics,
      history: checkInHistory(state).filter(item => !subject || item.subject === subject),
      more: 'Ask one short task per sampled objective and record each answer; the study skill describes the flow and intensities, and grade/term narrows the scope.', }
  }
  if (kind === 'weak') {
    const insight = studyInsight(state, now)
    return { revision: state.revision, ...insightSummary(insight),
      weakPoints: insight.weakPoints.map(item => ({ id: item.id, subject: item.subject, title: item.title, goal: item.goal, level: item.level, priority: item.priority, reasons: item.reasons })),
      practised: insight.objectives.filter(item => item.attempts > 0 || item.activeMistakes > 0).map(item => ({ id: item.id, subject: item.subject, title: item.title, level: item.level, independentDays: item.independentDays, attempts: item.attempts, helpedOrWrong: item.helpedOrWrong, activeMistakes: item.activeMistakes, dueMistakes: item.dueMistakes })),
      more: 'Use kind=curriculum with a subject for the map behind these weak points.',
    }
  }
  type CollectionItem = (StudyState['mistakes'] | StudyState['concepts'] | StudyState['objectives'] | StudyState['relations'] | StudyState['worksheets'] | StudyState['paperResults'] | StudyState['materials'] | StudyState['sessions'] | StudyState['attempts'] | ReturnType<typeof studyStatus>['progress'])[number]
  const collections: Record<string, () => CollectionItem[]> = {
    due: () => state.mistakes.filter(item => item.dueAt !== undefined && item.dueAt <= now),
    pending: () => state.mistakes.filter(item => item.confirmedAt === undefined),
    progress: () => studyStatus(state, now).progress,
    concepts: () => state.concepts, objectives: () => state.objectives, relations: () => state.relations,
    worksheets: () => state.worksheets.filter(sheet => id || sheet.archivedAt === undefined).map(sheet => ({ ...sheet, drafts: state.paperDrafts.filter(draft => draft.worksheetId === sheet.id) })),
    'paper-results': () => state.paperResults, materials: () => state.materials, mistakes: () => state.mistakes,
    sessions: () => state.sessions, attempts: () => state.attempts,
  }
  const chosen = Object.hasOwn(collections, kind) ? collections[kind] : undefined
  if (chosen === undefined) throw new Error(`未知的查询类型：${kind}。可用的类型见 study_status 工具说明。`)
  const selected = chosen().filter(item => {
    if (id && (!('id' in item) || item.id !== id)) return false
    if (!subject) return true
    if ('subject' in item) return item.subject === subject
    if ('fromId' in item) return state.concepts.some(concept => concept.id === item.fromId && concept.subject === subject)
    if ('worksheetId' in item) return state.worksheets.some(sheet => sheet.id === item.worksheetId && sheet.subject === subject)
    return true
  })
  const availableSources = kind === 'materials' ? (subject ? [subject] : ['chinese', 'math', 'english'] as const).map(selectedSubject => {
    const map = curriculumFor(state.profile, selectedSubject)
    const defaultTextbook = state.profile.grade === 2 && state.profile.term === 'first' && selectedSubject !== 'english'
      ? { title: selectedSubject === 'chinese' ? '人教版语文二年级上册' : '北师大版数学二年级上册', index: `textbooks/${selectedSubject}-grade2-first/index.md`, schoolMatchQuestion: selectedSubject === 'chinese' ? '学校用的也是人教版二年级上册语文（封面标注2024年审定）吗？现在学到哪一篇？' : '学校用的也是北师大版二年级上册数学（2025年7月第1版）吗？现在学到哪一课？', reuse: 'Already bundled: cover, copyright page, contents and lesson pages. Read these locally first. Reuse available pages for the selected learning scope. Only for explicit school synchronization, ask schoolMatchQuestion if matching is unconfirmed; request photos only for missing or different pages.' }
      : null
    return { subject: selectedSubject, knowledgeMap: map ? { id: map.id, basis: map.basis, query: { kind: 'curriculum', subject: selectedSubject } } : null, defaultTextbook }
  }) : undefined
  return { revision: state.revision, total: selected.length, items: selected.slice(offset, offset + 20), nextOffset: offset + 20 < selected.length ? offset + 20 : null,
    ...(availableSources ? { availableSources, sourceGuide: 'Study skill references/unit-courses.md selects sources. Textbook indexes are relative to the study skill directory; read the actual pages before using them. Availability does not confirm the school edition or progress. User-selected materials take priority. Maps are edition-specific references: their unit order and omissions do not restrict another textbook. Match capabilities to the selected source; never equate units by number.' } : {}) }

}


/**
 * Compute the next relevant evidence, diagnosis, due-date or Shanghai-day refresh.
 * @param state - current normalized display state.
 * @param now - explicit query clock.
 * @returns the earliest future projection threshold in milliseconds.
 */
export function nextRefreshAfter(state: StudyState, now: number): number {
  const thresholds = [Date.parse(`${studyDay(now)}T00:00:00+08:00`) + 86_400_000]
  for (const entry of evidenceOf(state).entries) {
    if (entry.answerDate.kind === 'unknown') continue
    const at = entry.answerDate.kind === 'instant' ? entry.answerDate.at : Date.parse(`${entry.answerDate.day}T00:00:00+08:00`) + 86_400_000
    thresholds.push(at + 10 * 86_400_000 + 1, at + 14 * 86_400_000 + 1, at + 35 * 86_400_000)
  }
  for (const mistake of state.mistakes) if (mistake.dueAt !== undefined) thresholds.push(mistake.dueAt)
  for (const block of state.sessions) if (block.mode === 'diagnose') thresholds.push(block.startedAt + 14 * 86_400_000)
  return Math.min(...thresholds.filter(at => at > now))
}
const DASHBOARD_CACHE = Symbol('studentDashboardCache')
type DashboardState = StudyState & { [DASHBOARD_CACHE]?: Map<string, { refreshAfter: number; value: ReturnType<typeof dashboard> }> }
/**
 * Reuse expensive map/mastery projections until an actual file version or time threshold changes.
 * @param state - version-cached current state, or undefined before setup.
 * @param now - explicit query clock.
 * @param options - selected page and scope.
 * @param lessons - independently read external-classroom projection.
 * @returns current elapsed fields, summary minutes and cached business projections with refreshAfter.
 */
export function queryDashboard(state: StudyState | undefined, now: number, options: Parameters<typeof dashboard>[2] = {}, lessons?: InteractiveLessons): ReturnType<typeof dashboard> & { refreshAfter: number } {
  if (!state) return { ...dashboard(state, now, options, lessons), refreshAfter: Date.parse(`${studyDay(now)}T00:00:00+08:00`) + 86_400_000 }
  const key = canonical(options)
  const owner = state as DashboardState
  const entries = owner[DASHBOARD_CACHE] ?? new Map()
  let cached = entries.get(key)
  if (!cached || now >= cached.refreshAfter || now < cached.value.serverNow) {
    cached = { refreshAfter: nextRefreshAfter(state, now), value: dashboard(state, now, options, lessons) }
    if (entries.size >= 8) entries.clear()
    entries.set(key, cached)
    Object.defineProperty(owner, DASHBOARD_CACHE, { value: entries, configurable: true })
  }
  const value = cached.value
  return { ...value, serverNow: now, refreshAfter: cached.refreshAfter, interactiveLessons: lessons ?? value.interactiveLessons,
    study: value.study ? { ...value.study, ...timeStatus(state, now), weekly: { ...value.study.weekly, minutesByDay: summaryMinutes(state, now), activeDays: summaryMinutes(state, now).filter(item => item.minutes > 0).length } } : null }
}

/**
 * Serialize a shared query projection for both CLI and typed Remote consumers.
 * @param result - shared query facts and projection.
 * @returns JSON-compatible data without absent optional fields.
 */
export function queryJsonData(result: WorkspaceQueryResult): StudentJsonValue {
  return result.data === undefined ? null : z.json().parse(JSON.parse(JSON.stringify(result.data)))
}
