// @vitest-environment jsdom
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { StudyDesk } from '../src/client/desk.tsx'
import { DailyHome } from '../src/client/daily-view.tsx'
import { en } from '../src/client/locales.ts'
import { createStudentManualActions } from '../src/client/manual-actions.ts'
import { useDraftFixture } from './draft-fixture.tsx'
import { createStudentDraftStore } from '../src/client/drafts.tsx'
import { readWorkspace, type WorkspaceRead } from '../src/files/read.ts'
import { applicationStudyFiles } from '../src/files/application.ts'
import { manualFields, saveManual } from '../src/files/manual.ts'
import type { StudentManualActions } from '../src/client/manual-actions.ts'
import { nodeStudyFiles } from '../src/files/node.ts'
import { queryWorkspace, queryWorkspaceDashboard } from '../src/learning/queries.ts'
import { blockSchema, dailyPlanSchema, termSettingsSchema } from '../src/files/schema.ts'
import type { DailyLearning } from '../src/learning/daily.ts'
import type { StudentQueryRequest, StudentQueryResult } from '../src/types.ts'
import { setup } from './fixtures.ts'
afterEach(() => { cleanup(); window.localStorage.clear(); window.sessionStorage.clear() })

async function dailySaver(cwd: string, now: number, publish: (read: WorkspaceRead) => void) {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await ctx.plugin(LocalFileSystem, { cwd })
  const agent = { session: { header: { cwd } }, ctx: { root: ctx.root, get: (name: string) => name === 'sandboxPolicy' ? { resolve: () => undefined } : ctx.get(name) } } as Agent
  const signal = new AbortController().signal, fs = applicationStudyFiles({ agent, signal })
  return vi.fn<StudentManualActions['saveDaily']>(async (_session, intent) => {
    const before = await readWorkspace(fs, signal)
    const result = await saveManual(fs, { termId: before.workspace!.settings.termId, expectedVersions: before.files.map(({ path, version }) => ({ path, version })), baseline: manualFields(before, intent), intent }, now, signal)
    expect(result.status).toBe('saved')
    publish(result.read)
    return { status: result.status, current: result.current, termId: result.read.workspace!.settings.termId, versions: result.read.files.map(({ path, version }) => ({ path, version })), readStatus: result.read.status, issues: result.read.issues }
  })
}

it('migrates session drafts into the shared store and retains the new draft after a reload', () => {
  const key = 'student:draft:child:term:answer:q'
  const old = JSON.stringify({ drafts: { [key]: 'original answer' } })
  window.localStorage.setItem('student:drafts.session-one', old)
  window.localStorage.setItem('student:drafts.corrupt-session', '{')
  const store = createStudentDraftStore().create()
  expect(store.getSnapshot().drafts[key]).toBe('original answer')
  store.actions.setDraft(key, 'continued answer')
  expect(createStudentDraftStore().create().getSnapshot().drafts[key]).toBe('continued answer')
  expect(window.localStorage.getItem('student:drafts.session-one')).toBe(old)
})

it('finishes directly, shows a factual summary and restores the same draft in another conversation', async () => {
  const now = Date.parse('2026-11-25T12:00:00+08:00')
  const cwd = await mkdtemp(join(tmpdir(), 'student-daily-flow-'))
  onTestFinished(() => rm(cwd, { recursive: true, force: true }))
  const save = async (path: string, value: unknown) => { await mkdir(join(cwd, path, '..'), { recursive: true }); await writeFile(join(cwd, path), JSON.stringify(value)) }
  const scope = { id: 'counting', description: 'Within twenty', modality: 'written', numberMax: 20 }
  const settings = termSettingsSchema.parse({ format: 2, kind: 'term-settings', learnerId: 'child', termId: 'term', revision: 1, updatedAt: now - 1, profile: setup.profile, materials: [], courses: [], learningScopes: [{ subject: 'math', goalIds: ['m.count'], scope, parentConfirmation: 'Confirmed' }] })
  await save('.study/settings.json', settings)
  const fs = nodeStudyFiles(cwd)
  let read = await readWorkspace(fs, new AbortController().signal, undefined, [], [], { now })
  const plan = dailyPlanSchema.parse((queryWorkspace(read, { kind: 'daily-plan' }, now).data as DailyLearning).preview)
  const block = blockSchema.parse({ format: 2, kind: 'block', learnerId: 'child', termId: 'term', id: 'count', subject: 'math', mode: 'foundation', startedAt: now, context: { profile: setup.profile }, currentQuestionId: 'q', questions: [{ id: 'q', objectiveId: 'm.count', capability: { goalId: 'm.count', familyId: 'math.count', scope }, source: { kind: 'authored', description: 'Original' }, topic: 'Counting', prompt: 'How many: ● ● ●?', answer: '3', explanation: 'Count once', answerEvidence: 'Three objects' }], responses: [], assessments: [], hints: [], plan: { day: plan.day, taskId: plan.tasks[0]!.id } })
  const useResource = (address: string) => {
    const request: StudentQueryRequest = JSON.parse(new URL(address).searchParams.get('query')!)
    const result = request.kind === 'dashboard' ? queryWorkspaceDashboard(read, now, request.options) : queryWorkspace(read, request, now)
    return { status: 'live' as const, failure: undefined, value: { ...result, data: JSON.parse(JSON.stringify(result.data)), token: address, readAt: now, refreshAfter: now + 1000, native: { status: 'available', inputs: [], admissions: [], omitted: 0, omittedAdmissions: 0 }, backupIssues: [] } as StudentQueryResult }
  }
  const ask = vi.fn().mockResolvedValue(undefined)
  const remote = createStudentManualActions({ inspectSubmission: vi.fn(), manualContext: vi.fn(), saveManual: vi.fn() })
  remote.saveDaily = await dailySaver(cwd, now, next => { read = next })
  function Desk({ id }: { id: string }) { return <StudyDesk key={id} {...useDraftFixture()} {...remote} {...{ useResource, ask }} sessionId={id} visible running={false} t={key => en[key]} /> }
  const view = render(<Desk id="first" />)
  expect(screen.getByRole('navigation', { name: en.subject })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.english }))
  expect(screen.getByRole('button', { name: en.courseStart })).toBeTruthy()
  expect(screen.queryByText(en.confirmLearningScope)).toBeNull()
  expect(ask).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: en.math }))
  fireEvent.click(screen.getByRole('button', { name: en.courseStart }))
  await waitFor(() => expect(ask).toHaveBeenCalledOnce())
  expect(String(ask.mock.calls[0]![0])).toContain('"action":"start"')
  // Native writes are accepted only after the independent file streams agree.
  expect(screen.queryByText(block.questions[0]!.prompt)).toBeNull()
  plan.state = 'active'; plan.tasks[0]!.state = 'active'; plan.tasks[0]!.activity = { blockId: block.id, questionId: 'q' }
  await save(`.study/plans/${plan.day}.json`, plan); await save('.study/blocks/count.json', block)
  read = await readWorkspace(fs, new AbortController().signal, undefined, [], [], { now }); expect(read.status).toBe('valid')
  view.rerender(<Desk id="first" />)
  expect(screen.queryByRole('navigation', { name: en.subject })).toBeNull()
  expect(screen.queryByRole('button', { name: en.continueLearning })).toBeNull()
  fireEvent.change(screen.getByLabelText(en.answer), { target: { value: 'My original draft' } })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: en.finishToday }))
    await waitFor(() => expect(remote.saveDaily).toHaveBeenCalledOnce())
    await vi.mocked(remote.saveDaily).mock.results[0]!.value
  })
  expect(screen.getByRole('heading', { name: en.todayGains })).toBeTruthy()
  Object.assign(plan, read.workspace!.plans[0])
  expect(plan.state).toBe('stopped')
  read = await readWorkspace(fs, new AbortController().signal, undefined, [], [], { now }); view.rerender(<Desk id="first" />)
  expect(screen.getByRole('heading', { name: en.todayGains })).toBeTruthy()
  expect(screen.getByText(en.noActualLearning)).toBeTruthy()
  expect(screen.queryByText(en.dailyRecommendations)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.backHome }))
  expect(screen.getByRole('navigation', { name: en.subject })).toBeTruthy()
  expect(screen.getAllByRole('button', { name: en.resumeLearning })).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: en.todayGains }))
  expect(ask).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: en.backHome }))
  fireEvent.click(screen.getByRole('button', { name: en.resumeLearning }))
  await waitFor(() => expect(ask).toHaveBeenCalledTimes(2))
  plan.state = 'active'; plan.tasks[0]!.state = 'active'; plan.revision++
  plan.choices.push({ id: 'resume', at: now, revision: plan.revision, action: 'continue', reason: 'Child continued', taskIds: [plan.tasks[0]!.id], replacedTaskIds: [] })
  await save(`.study/plans/${plan.day}.json`, plan)
  read = await readWorkspace(fs, new AbortController().signal, undefined, [], [], { now }); view.rerender(<Desk id="another-conversation" />)
  expect(screen.getByText(block.questions[0]!.prompt)).toBeTruthy()
  expect((screen.getByLabelText(en.answer) as HTMLInputElement).value).toBe('My original draft')
  const finished = blockSchema.parse({ ...block, endedAt: now, responses: [{ id: 'answer', questionId: 'q', rawResponse: '3', assistance: 'independent', answerDate: { kind: 'day', day: plan.day, parentConfirmation: 'Today' }, source: { kind: 'manual', entry: 'current', parentConfirmation: 'Child answered' } }], assessments: [{ id: 'assessment', responseId: 'answer', result: 'correct', assistance: 'independent', criteria: ['basic'], feedback: 'Counted three', answerEvidence: 'Three circles', assessedAt: now }] })
  plan.state = 'completed'; plan.completedAt = now; plan.revision++; plan.tasks[0]!.state = 'completed'
  plan.tasks[0]!.outcomes = [{ termId: settings.termId, ownerKind: 'block', ownerId: block.id, responseId: finished.responses[0]!.id }]
  await save('.study/blocks/count.json', finished); await save(`.study/plans/${plan.day}.json`, plan)
  read = await readWorkspace(fs, new AbortController().signal, undefined, [], [], { now }); view.rerender(<Desk id="another-conversation" />)
  expect(read.status).toBe('valid')
  fireEvent.click(screen.getByRole('button', { name: en.backHome }))
  expect(screen.queryByRole('button', { name: en.courseStart })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.todayGains }))
  expect(screen.getByRole('heading', { name: en.todayGains })).toBeTruthy()
  expect(ask).toHaveBeenCalledTimes(2)
  fireEvent.click(screen.getByRole('button', { name: en.learnMore }))
  fireEvent.click(screen.getByRole('button', { name: en.learnThis }))
  await waitFor(() => expect(ask).toHaveBeenCalledTimes(3))
  expect(String(ask.mock.calls[2]![0])).toContain('"action":"extra"')
})

it('pauses, resumes and finishes an unplanned activity directly while retaining its question and draft', async () => {
  const now = Date.parse('2026-11-26T12:00:00+08:00')
  const cwd = await mkdtemp(join(tmpdir(), 'student-existing-flow-'))
  onTestFinished(() => rm(cwd, { recursive: true, force: true }))
  const save = async (path: string, value: unknown) => { await mkdir(join(cwd, path, '..'), { recursive: true }); await writeFile(join(cwd, path), JSON.stringify(value)) }
  const settings = termSettingsSchema.parse({ format: 2, kind: 'term-settings', learnerId: 'child', termId: 'term', revision: 1, updatedAt: now - 1, profile: setup.profile, materials: [], courses: [] })
  const block = blockSchema.parse({ format: 2, kind: 'block', learnerId: 'child', termId: 'term', id: 'old', subject: 'math', mode: 'foundation', startedAt: now - 86400000, context: { profile: setup.profile }, currentQuestionId: 'old-question', questions: [{ id: 'old-question', objectiveId: 'm.count', capability: { goalId: 'm.count', familyId: 'math.count', scope: { id: 'counting', description: 'Within twenty', modality: 'written', numberMax: 20 } }, source: { kind: 'authored', description: 'Original' }, topic: 'Counting', prompt: 'How many: ● ● ●?', answer: '3', explanation: 'Count once', answerEvidence: 'Three objects' }], responses: [], assessments: [], hints: [] })
  await save('.study/settings.json', settings); await save('.study/blocks/old.json', block)
  const fs = nodeStudyFiles(cwd)
  let read = await readWorkspace(fs, new AbortController().signal, undefined, [], [], { now })
  const useResource = (address: string) => {
    const request: StudentQueryRequest = JSON.parse(new URL(address).searchParams.get('query')!)
    const result = request.kind === 'dashboard' ? queryWorkspaceDashboard(read, now, request.options) : queryWorkspace(read, request, now)
    return { status: 'live' as const, failure: undefined, value: { ...result, data: JSON.parse(JSON.stringify(result.data)), token: address, readAt: now, refreshAfter: now + 1000, native: { status: 'available', inputs: [], admissions: [], omitted: 0, omittedAdmissions: 0 }, backupIssues: [] } as StudentQueryResult }
  }
  const ask = vi.fn().mockResolvedValue(undefined)
  const remote = createStudentManualActions({ inspectSubmission: vi.fn(), manualContext: vi.fn(), saveManual: vi.fn() })
  remote.saveDaily = await dailySaver(cwd, now, next => { read = next })
  function Desk({ id }: { id: string }) { return <StudyDesk key={id} {...useDraftFixture()} {...remote} {...{ useResource, ask }} sessionId={id} visible running={false} t={key => en[key]} /> }
  const view = render(<Desk id="original" />)
  fireEvent.change(screen.getByLabelText(en.answer), { target: { value: 'Retained old draft' } })
  fireEvent.click(screen.getByRole('button', { name: en.backHome }))
  fireEvent.click(screen.getByRole('button', { name: en.todayGains }))
  expect(screen.getByRole('heading', { name: en.todayGains })).toBeTruthy()
  expect(screen.getByText(en.noActualLearning)).toBeTruthy()
  expect(screen.getByRole('button', { name: en.resumeLearning })).toBeTruthy()
  expect(screen.queryByText(en.dailyRecommendations)).toBeNull()
  expect(ask).not.toHaveBeenCalled()
  // Reload still follows the unchanged active activity and preserves its draft.
  view.rerender(<Desk id="reloaded" />)
  expect((screen.getByLabelText(en.answer) as HTMLInputElement).value).toBe('Retained old draft')
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: en.pauseLearning }))
    await waitFor(() => expect(remote.saveDaily).toHaveBeenCalledOnce())
    await vi.mocked(remote.saveDaily).mock.results[0]!.value
  })
  expect(ask).not.toHaveBeenCalled()
  expect(read.workspace!.blocks[0]).toEqual({ ...block, pausedAt: now })
  read = await readWorkspace(fs, new AbortController().signal, undefined, [], [], { now })
  view.rerender(<Desk id="paused-reloaded" />)
  expect(screen.getByRole('heading', { name: en.todayGains })).toBeTruthy()
  expect(screen.queryByText(block.questions[0]!.prompt)).toBeNull()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: en.resumeLearning }))
    await waitFor(() => expect(remote.saveDaily).toHaveBeenCalledTimes(2))
    await vi.mocked(remote.saveDaily).mock.results[1]!.value
  })
  expect(read.workspace!.blocks[0]).toEqual(block)
  view.rerender(<Desk id="paused-reloaded" />)
  expect((screen.getByLabelText(en.answer) as HTMLInputElement).value).toBe('Retained old draft')
  expect(ask).not.toHaveBeenCalled()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: en.finishToday }))
    await waitFor(() => expect(remote.saveDaily).toHaveBeenCalledTimes(3))
    await vi.mocked(remote.saveDaily).mock.results[2]!.value
  })
  expect(screen.getByRole('heading', { name: en.todayGains })).toBeTruthy()
  expect(ask).not.toHaveBeenCalled()
  expect(read.workspace!.blocks[0]).toEqual({ ...block, endedAt: now })
  expect(read.workspace!.plans).toEqual([])
  expect(read.issues).toEqual([])
  read = await readWorkspace(fs, new AbortController().signal, undefined, [], [], { now })
  expect(read.status).toBe('valid')
  view.rerender(<Desk id="paused-reloaded" />)
  expect(screen.getByRole('heading', { name: en.todayGains })).toBeTruthy()
  expect(screen.getByText(en.noActualLearning)).toBeTruthy()
  expect(screen.queryByText(en.dailyRecommendations)).toBeNull()
  expect(createStudentDraftStore().create().getSnapshot().drafts).toEqual(expect.objectContaining({ 'student:draft:child:term:answer:old:old-question': 'Retained old draft' }))
})


it('shows the current task instead of an earlier paused task and respects the home subject filter', () => {
  const task = (id: string, subject: 'english' | 'chinese', state: 'paused' | 'active') => dailyPlanSchema.shape.tasks.element.parse({ id, subject, purpose: 'resume', familyIds: [], reason: 'unfinished-question', basis: [], ending: 'original-activity', state, outcomes: [], activity: { blockId: id, questionId: 'q' } })
  const english = task('old-english', 'english', 'paused'), chinese = task('current-chinese', 'chinese', 'active')
  const daily: DailyLearning = {
    day: '2026-11-27', phase: 'learning', saved: null, preview: null, currentTaskId: chinese.id,
    tasks: [english, chinese].map(task => ({ task, title: task === english ? 'Unit 4 play ping-pong' : 'Current Chinese', attempted: 0, independent: 0, helped: 0, pending: 0, consolidate: 0, invalidScope: false, preparationIncomplete: false })),
    suggestions: [{ task: { ...english, id: 'new-english', purpose: 'learning', state: 'ready', activity: undefined }, nextAction: { kind: 'learn', reason: 'new-goal', subject: 'english', title: 'Unit 7 Seasons' } }, { task: chinese, nextAction: { kind: 'answer', reason: 'unfinished-question', subject: 'chinese', title: 'Current Chinese', blockId: chinese.id } }],
    recommended: [], summary: [], completionPending: false, missingSubjects: [], confirmedScopes: [], scopeSuggestions: [], nextAction: { kind: 'answer', reason: 'unfinished-question', subject: 'chinese', title: 'Current Chinese', blockId: chinese.id },
  }
  const onResume = vi.fn(), onStart = vi.fn()
  const props = { daily, disabled: false, extra: false, onStart, onResume, onSummary: vi.fn(), t: (key: keyof typeof en) => en[key] }
  const view = render(<DailyHome {...props} subject="all" />)
  expect(screen.queryByText(/Unit 4 play ping-pong/)).toBeNull()
  expect(screen.getByText(`${en.unfinishedLearning} · ${en.chinese} · Current Chinese`)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.resumeLearning }))
  expect(onResume).toHaveBeenCalledOnce()
  view.rerender(<DailyHome {...props} subject="english" />)
  expect(screen.queryByText(/Unit 4 play ping-pong/)).toBeNull()
  expect(screen.queryByText(/Current Chinese/)).toBeNull()
  expect(screen.queryByRole('button', { name: en.resumeLearning })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.courseStart }))
  expect(onStart).toHaveBeenCalledWith(daily.suggestions[0])
  view.rerender(<DailyHome {...props} subject="chinese" />)
  expect(screen.getAllByRole('button', { name: en.resumeLearning })).toHaveLength(1)
})

it('starts the displayed recommendation after the current activity has been removed from the cards', () => {
  const current = dailyPlanSchema.shape.tasks.element.parse({ id: 'current-chinese', subject: 'chinese', purpose: 'resume', familyIds: [], reason: 'missing-evidence', basis: [], ending: 'original-activity', state: 'active', outcomes: [], activity: { blockId: 'chinese-block', questionId: 'answered-question' } })
  const review = dailyPlanSchema.shape.tasks.element.parse({ id: 'math-review', subject: 'math', purpose: 'review', familyIds: [], reason: 'due-review', basis: [], ending: 'review-attempts', state: 'ready', outcomes: [] })
  const recommended: DailyLearning['recommended'] = [
    { task: current, nextAction: { kind: 'supplement', reason: 'missing-evidence', subject: 'chinese', title: 'Previous Chinese question', blockId: 'chinese-block' } },
    { task: review, nextAction: { kind: 'review', reason: 'due-review', subject: 'math', title: 'Place value review' } },
  ]
  const daily: DailyLearning = {
    day: '2026-11-29', phase: 'learning', saved: null, preview: null, currentTaskId: current.id,
    tasks: [{ task: current, title: 'Previous Chinese question', attempted: 1, independent: 1, helped: 0, pending: 0, consolidate: 0, invalidScope: false, preparationIncomplete: false }],
    suggestions: recommended, recommended, summary: [], completionPending: false, missingSubjects: [], confirmedScopes: [], scopeSuggestions: [], nextAction: recommended[0]!.nextAction,
  }
  const onStart = vi.fn(), onResume = vi.fn()
  render(<DailyHome daily={daily} subject="all" extra={false} disabled={false} onStart={onStart} onResume={onResume} onSummary={vi.fn()} t={key => en[key]} />)
  fireEvent.click(screen.getByRole('button', { name: en.startToday }))
  expect(onStart).toHaveBeenCalledWith(recommended[1])
  expect(onResume).not.toHaveBeenCalled()
})
