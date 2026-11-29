import { Children, cloneElement, isValidElement } from 'react'
import { useDraftFixture } from './draft-fixture.tsx'
import { createStudentManualActions } from '../src/client/manual-actions.ts'
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { StudyDesk as RealStudyDesk } from '../src/client/desk.tsx'
import { WorksheetCorrections as RealWorksheetCorrections } from '../src/client/worksheet-corrections.tsx'
import { SaveForm as RealSaveForm, DraftInput } from '../src/client/forms.tsx'
import { dashboard } from '../src/dashboard.ts'
import { updateStudy } from './fixtures.ts'
import { NOW, setup, start, attempt } from './fixtures.ts'
import { en } from '../src/client/locales.ts'
import type { StudentQueryResult } from '../src/types.ts'

const t = (key: keyof typeof en) => en[key]
afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.localStorage.clear(); window.sessionStorage.clear() })

it('uses the confirmed save baseline when immediately reopening before the live resource refresh', async () => {
  const submit = vi.fn().mockResolvedValue({ baseline: JSON.stringify({ nickname: 'First save', region: 'Saved region' }), currentValues: { nickname: 'First save', region: 'Saved region' }, observation: 'saved-v2' })
  const form = (observation = 'old-v1', region = 'Original region') => <SaveForm revision={1} observation={observation} baseline={JSON.stringify({ nickname: 'Original', region })} currentValues={{ nickname: 'Original', region }} entity="profile" draftScope="immediate-reopen" t={t} submit={submit}><label>Nickname<input name="nickname" defaultValue="Original" /></label><label>Region<input name="region" defaultValue={region} /></label></SaveForm>
  const mounted = render(form())
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'First save' } })
  fireEvent.click(screen.getByRole('button', { name: en.save }))
  await screen.findByRole('status')
  mounted.unmount()
  const reopened = render(form())
  expect((screen.getByLabelText('Nickname') as HTMLInputElement).value).toBe('First save')
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Second save' } })
  reopened.unmount()
  const edited = render(form())
  expect((screen.getByLabelText('Nickname') as HTMLInputElement).value).toBe('Second save')
  expect((screen.getByLabelText('Region') as HTMLInputElement).value).toBe('Saved region')
  edited.rerender(form('saved-v3', 'Newest region'))
  expect((screen.getByLabelText('Nickname') as HTMLInputElement).value).toBe('Second save')
  expect((screen.getByLabelText('Region') as HTMLInputElement).value).toBe('Newest region')
  fireEvent.click(screen.getByRole('button', { name: en.save }))
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2))
  expect(JSON.parse(submit.mock.calls[1]![2]).baseline).toBe(JSON.stringify({ nickname: 'First save', region: 'Saved region' }))
})

it('lets a parent resolve a changed baseline while retaining or adopting current values', async () => {
  const submit = vi.fn().mockRejectedValueOnce(new Error('Current name changed')).mockResolvedValue(undefined)
  const form = (name: string) => <SaveForm revision={2} baseline={JSON.stringify({ nickname: name })} currentValues={{ nickname: name }} entity="profile" draftScope="conflict" t={t} submit={submit}>
    <label>Nickname<input name="nickname" defaultValue={name} /></label>
  </SaveForm>
  const { rerender } = render(form('Original name'))
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'My draft' } })
  rerender(form('Current name'))
  fireEvent.click(screen.getByRole('button', { name: en.save }))
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: en.keepDraft }))
  expect((screen.getByLabelText('Nickname') as HTMLInputElement).value).toBe('My draft')
  fireEvent.click(screen.getByRole('button', { name: en.save }))
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2))
  expect(JSON.parse(submit.mock.calls[1]![2])).toEqual({ baseline: JSON.stringify({ nickname: 'Current name' }), editedFields: ['nickname'] })
  submit.mockRejectedValueOnce(new Error('Changed again'))
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Another draft' } })
  rerender(form('Newest name'))
  fireEvent.click(screen.getByRole('button', { name: en.save }))
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: en.useCurrentValues }))
  expect((screen.getByLabelText('Nickname') as HTMLInputElement).value).toBe('Newest name')
  expect(window.sessionStorage.getItem('conflict:profile')).toBeNull()
})

it('sends the complete original answer to native chat without a business pre-save', async () => {
  const state = updateStudy(updateStudy(updateStudy(undefined, setup, NOW), start, NOW), { action: 'task', task: { id: 'q1', sessionId: start.id, subject: 'math', topic: 'Addition', prompt: '8 + 7?' } }, NOW)
  const body = dashboard(state, NOW)
  const fetch = vi.fn(async () => new Response(JSON.stringify(body)))
  vi.stubGlobal('fetch', fetch)
  const ask = vi.fn().mockResolvedValue({ requestId: 'native-1', admission: 'accepted' })
  const useResource = (address: string) => ({ status: 'live' as const, failure: undefined, value: { status: 'valid', token: 'one', readAt: NOW, refreshAfter: NOW + 1000, versions: [], native: { status: 'available', inputs: [], admissions: [], omitted: 0, omittedAdmissions: 0 }, backupIssues: [], data: new URL(address).searchParams.get('query')?.includes('learning-context') ? { termId: 'term-one', pendingFacts: [] } : body } as StudentQueryResult })
  const remote = { inspectSubmission: vi.fn(), manualContext: vi.fn(), saveManual: vi.fn() }
  render(<StudyDesk useResource={useResource} {...createStudentManualActions(remote)} sessionId="native-session" visible running={false} ask={ask} t={t} />)
  fireEvent.change(await screen.findByLabelText(en.answer), { target: { value: attempt.response } })
  fireEvent.click(screen.getByRole('button', { name: en.submit }))
  await waitFor(() => expect(ask).toHaveBeenCalledOnce())
  const message = String(ask.mock.calls[0]![0])
  expect(message).toContain('term-one')
  expect(message).toContain(start.id)
  expect(message).toContain('q1')
  expect(message).toContain(attempt.response)
  expect(message).toContain('responseId')
  expect(fetch.mock.calls.every(call => call.length === 1)).toBe(true)
  expect(screen.queryByText(`${en.answer}: ${attempt.response}`)).toBeNull()
  await waitFor(() => expect(window.sessionStorage.getItem('student:submissions:native-session')).toContain('native-1'))
  expect(screen.queryByText('Message and saving status')).toBeNull()
  expect(screen.queryByText('Native message admitted')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Inspect original message and saved result' })).toBeNull()
})

it('hides the unfinished question while browsing another subject and restores it on return', async () => {
  const state = updateStudy(updateStudy(updateStudy(undefined, setup, NOW), start, NOW), { action: 'task', task: { id: 'q1', sessionId: start.id, subject: 'math', topic: 'Addition', prompt: '8 + 7?' } }, NOW)
  const useResource = (address: string) => ({ status: 'live' as const, failure: undefined, value: { status: 'valid', token: 'one', readAt: NOW, refreshAfter: NOW + 1000, versions: [], native: { status: 'available', inputs: [], admissions: [], omitted: 0, omittedAdmissions: 0 }, backupIssues: [], data: new URL(address).searchParams.get('query')?.includes('learning-context') ? { termId: 'term-one', pendingFacts: [] } : dashboard(state, NOW, { subject: new URL(address).searchParams.get('query')?.includes('chinese') ? 'chinese' : 'math' }) } as StudentQueryResult })
  const remote = { inspectSubmission: vi.fn(), manualContext: vi.fn(), saveManual: vi.fn() }
  render(<StudyDesk useResource={useResource} {...createStudentManualActions(remote)} sessionId="native-session" visible running={false} ask={vi.fn()} t={t} />)
  await screen.findByText('8 + 7?')
  fireEvent.click(screen.getByRole('button', { name: en.parentProgress }))
  fireEvent.click(screen.getByRole('button', { name: en.chinese }))
  expect(screen.queryByText('8 + 7?')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.math }))
  fireEvent.click(screen.getByRole('button', { name: en.learningEntry }))
  expect(screen.getByText('8 + 7?')).toBeTruthy()
  expect(screen.queryByRole('button', { name: en.startNow })).toBeNull()
})

it.each(['answer', 'hint', 'stop'] as const)('keeps the active question subject and scope in a %s intention after returning from browsing', async action => {
  const scope = { grade: 2, term: 'first' as const, units: ['m2a-u-sub'], objectiveIds: ['m2a-o-sub'] }
  const state = updateStudy(updateStudy(updateStudy(undefined, setup, NOW), { ...start, scope }, NOW), { action: 'task', task: { id: 'q1', sessionId: start.id, subject: 'math', objectiveId: 'm2a-o-sub', topic: 'Subtraction', prompt: '18 - 7?' } }, NOW)
  const useResource = (address: string) => ({ status: 'live' as const, failure: undefined, value: { status: 'valid', token: 'one', readAt: NOW, refreshAfter: NOW + 1000, versions: [], native: { status: 'available', inputs: [], admissions: [], omitted: 0, omittedAdmissions: 0 }, backupIssues: [], data: new URL(address).searchParams.get('query')?.includes('learning-context') ? { termId: 'term-one', pendingFacts: [], nextAction: { kind: 'answer', reason: 'unfinished-question', subject: 'math', title: 'Subtraction', goalId: 'm2a-o-sub', blockId: start.id, questionId: 'q1', scope } } : dashboard(state, NOW, { subject: new URL(address).searchParams.get('query')?.includes('chinese') ? 'chinese' : 'math' }) } as StudentQueryResult })
  state.task!.hintLevel = 1
  const ask = vi.fn().mockResolvedValue({ requestId: 'native-1', admission: 'accepted' })
  const manualContext = vi.fn().mockResolvedValue({ ok: true, value: { termId: 'term-one', versions: [], baseline: { endedAt: null } } })
  const saveManual = vi.fn().mockResolvedValue({ ok: true, value: { status: 'saved' } })
  render(<StudyDesk useResource={useResource} {...createStudentManualActions({ inspectSubmission: vi.fn(), manualContext, saveManual })} sessionId="browse-native" visible running={false} ask={ask} t={t} />)
  fireEvent.click(screen.getByRole('button', { name: en.parentProgress }))
  fireEvent.click(screen.getByRole('button', { name: en.chinese }))
  fireEvent.click(screen.getByRole('button', { name: en.math }))
  fireEvent.click(screen.getByRole('button', { name: en.learningEntry }))
  if (action === 'answer') {
    fireEvent.change(screen.getByLabelText(en.answer), { target: { value: '11' } })
    fireEvent.click(screen.getByRole('button', { name: en.submit }))
  } else fireEvent.click(screen.getByRole('button', { name: action === 'hint' ? en.hintMore : en.finishToday }))
  if (action === 'stop') {
    await waitFor(() => expect(saveManual).toHaveBeenCalledOnce())
    expect(saveManual.mock.calls[0]![1]).toMatchObject({ termId: 'term-one', intent: { kind: 'daily-control', action: 'stop', owner: { kind: 'block', id: start.id } } })
    expect(ask).not.toHaveBeenCalled()
    return
  }
  await waitFor(() => expect(ask).toHaveBeenCalledOnce())
  const intent = JSON.parse(String(ask.mock.calls[0]![0]).split('Student panel v2\n')[1]!.split('\n')[0]!)
  expect(intent).toMatchObject({ blockId: start.id, questionId: 'q1', selection: { subject: 'math', goalId: 'm2a-o-sub', scope } })
  expect(intent.operation).toMatchObject({ action, ...(action === 'answer' ? { response: '11' } : {}) })
})

it('retains a parent nickname draft across navigation and saves only its original edited-field baseline', async () => {
  const state = updateStudy(undefined, setup, NOW)
  const body = dashboard(state, NOW)
  const result = (data: unknown) => ({ status: 'valid', token: 'one', readAt: NOW, refreshAfter: NOW + 1000, versions: [], native: { status: 'available', inputs: [], admissions: [], omitted: 0, omittedAdmissions: 0 }, backupIssues: [], data })
  const useResource = (address: string) => ({ status: 'live' as const, failure: undefined, value: result(new URL(address).searchParams.get('query')?.includes('learning-context') ? { termId: 'term-one', pendingFacts: [] } : body) as StudentQueryResult })
  const manualContext = vi.fn().mockResolvedValue({ ok: true, value: { termId: 'term-one', versions: [{ path: '.study/settings.json', version: 'v2' }], baseline: { 'profile:nickname': setup.profile.nickname }, readStatus: 'valid', issues: [] } })
  const saveManual = vi.fn().mockResolvedValue({ ok: true, value: { status: 'conflict', current: { 'profile:nickname': 'Current name' }, versions: [], readStatus: 'valid', issues: [] } })
  const ask = vi.fn()
  render(<StudyDesk {...{ useResource, ask }} {...createStudentManualActions({ manualContext, saveManual, inspectSubmission: vi.fn() })} sessionId="parent-native" visible running={false} t={t} />)
  fireEvent.click(screen.getByRole('button', { name: en.parentProfile }))
  fireEvent.click(screen.getByText(en.manualForms))
  fireEvent.change(screen.getByLabelText(en.nickname), { target: { value: 'My draft name' } })
  fireEvent.click(screen.getByRole('button', { name: en.learningEntry }))
  fireEvent.click(screen.getByRole('button', { name: en.parentProfile }))
  fireEvent.click(screen.getByText(en.manualForms))
  expect((screen.getByLabelText(en.nickname) as HTMLInputElement).value).toBe('My draft name')
  fireEvent.submit(screen.getByLabelText(en.nickname).closest('form')!)
  await screen.findByRole('alert')
  expect(screen.getByRole('alert').textContent).toContain('Current name')
  expect((screen.getByLabelText(en.nickname) as HTMLInputElement).value).toBe('My draft name')
  expect(saveManual.mock.calls[0]?.[1]).toMatchObject({ termId: 'term-one', expectedVersions: [{ path: '.study/settings.json', version: 'v2' }], baseline: { 'profile:nickname': setup.profile.nickname }, intent: { kind: 'settings', editedProfileFields: ['nickname'] } })
  expect(ask).not.toHaveBeenCalled()
})

it('retains a worksheet correction draft and separates its original assessment, assistance and answer-day baselines', async () => {
  const state = updateStudy(undefined, setup, NOW)
  const body = dashboard(state, NOW)
  const response = { id: 'paper-response', questionId: 'paper-question', rawResponse: '24', assistance: 'independent', answerDate: { kind: 'unknown' }, source: { kind: 'paper', imagePaths: [], parentConfirmation: 'Parent confirmed original answer' } }
  const assessment = { id: 'paper-assessment', responseId: response.id, result: 'incorrect', assistance: 'independent', feedback: 'Original feedback', answerEvidence: '24 + 28 = 52', assessedAt: NOW, userConfirmation: 'Parent confirmed original assessment' }
  const sheet = { format: 2, kind: 'worksheet', termId: 'term-one', id: 'paper-sheet', subject: 'math', origin: 'prepared', createdAt: NOW, context: {}, items: [{ id: response.questionId, objectiveId: 'm2a-o-sub', source: { kind: 'authored', description: 'Original question' }, topic: 'Subtraction', prompt: '52 - 28 = ?', answer: '24', explanation: 'Subtract after regrouping', answerEvidence: '24 + 28 = 52' }], responses: [response], assessments: [assessment], drafts: [] }
  const useResource = (address: string) => ({ status: 'live' as const, failure: undefined, value: { status: 'valid', token: 'one', readAt: NOW, refreshAfter: NOW + 1000, versions: [], native: { status: 'available', inputs: [], admissions: [], omitted: 0, omittedAdmissions: 0 }, backupIssues: [], data: new URL(address).searchParams.get('query')?.includes('learning-context') ? { termId: 'term-one', pendingFacts: [] } : new URL(address).searchParams.get('query')?.includes('files') ? { worksheets: [sheet] } : body } as StudentQueryResult })
  const manualContext = vi.fn().mockResolvedValue({ ok: true, value: { termId: 'term-one', versions: [{ path: '.study/worksheets/paper-sheet.json', version: 'paper-v2' }], baseline: {}, readStatus: 'valid', issues: [] } })
  const saveManual = vi.fn().mockResolvedValue({ ok: true, value: { status: 'conflict', current: { 'assessment:paper-response': { ...assessment, feedback: 'Current feedback' } }, versions: [], readStatus: 'valid', issues: [] } })
  const ask = vi.fn()
  render(<StudyDesk {...{ useResource, ask }} {...createStudentManualActions({ manualContext, saveManual, inspectSubmission: vi.fn() })} sessionId="paper-native" visible running={false} t={t} />)
  fireEvent.click(screen.getByRole('button', { name: en.parentPractice, exact: false }))
  fireEvent.click(screen.getByText('Optional: correct saved worksheet records'))
  fireEvent.change(screen.getByLabelText(en.feedback), { target: { value: 'My retained feedback' } })
  fireEvent.change(screen.getByLabelText('Help used'), { target: { value: 'hint' } })
  fireEvent.change(screen.getByLabelText('Actual answer day'), { target: { value: '2026-11-10' } })
  fireEvent.click(screen.getByRole('button', { name: en.learningEntry }))
  fireEvent.click(screen.getByRole('button', { name: en.parentPractice, exact: false }))
  fireEvent.click(screen.getByText('Optional: correct saved worksheet records'))
  expect((screen.getByLabelText(en.feedback) as HTMLTextAreaElement).value).toBe('My retained feedback')
  fireEvent.submit(screen.getByLabelText(en.feedback).closest('form')!)
  expect((await screen.findByRole('alert')).textContent).toContain('Current feedback')
  expect(saveManual.mock.calls[0]?.[1]).toMatchObject({ termId: 'term-one', expectedVersions: [{ path: '.study/worksheets/paper-sheet.json', version: 'paper-v2' }], baseline: { 'assessment:paper-response': assessment, 'response:paper-response': { assistance: 'independent', answerDate: { kind: 'unknown' } } }, intent: { kind: 'worksheet-assessments', worksheetId: 'paper-sheet', assessments: [{ responseId: response.id, feedback: 'My retained feedback', assistance: 'hint', result: 'incorrect' }], responseUpdates: [{ responseId: response.id, assistance: 'hint', answerDate: { kind: 'day', day: '2026-11-10' } }] } })
  expect((screen.getByLabelText(en.feedback) as HTMLTextAreaElement).value).toBe('My retained feedback')
  expect(ask).not.toHaveBeenCalled()
})

it('shows the inherited worksheet day and saves an explicit unknown override without changing the original answer', async () => {
  const response = { id: 'r1', questionId: 'q1', rawResponse: '24', assistance: 'unknown', source: { kind: 'paper', imagePaths: [], parentConfirmation: 'Confirmed answer' } }
  const sheet = { format: 2, kind: 'worksheet', termId: 'term-one', id: 'sheet-one', subject: 'math', origin: 'prepared', createdAt: NOW, context: {}, answerDate: { kind: 'day', day: '2026-11-10', parentConfirmation: 'Confirmed day' }, items: [{ id: 'q1', objectiveId: 'm2a-o-sub', source: { kind: 'authored', description: 'Original' }, topic: 'Subtraction', prompt: '52 - 28?', answer: '24', explanation: 'Subtract', answerEvidence: '24 + 28 = 52' }], responses: [response], assessments: [], drafts: [] }
  const useResource = () => ({ status: 'live' as const, failure: undefined, value: { versions: [], data: { worksheets: [sheet] } } as StudentQueryResult })
  const save = vi.fn().mockResolvedValue(undefined)
  render(<WorksheetCorrections subject="math" sessionId="native-paper" termId="term-one" draftScope="inherited-day" {...{ useResource, save, t }} disabled={false} />)
  fireEvent.click(screen.getByText(en.manualWorksheet))
  expect((screen.getByLabelText(en.actualAnswerDay) as HTMLInputElement).value).toBe('2026-11-10')
  fireEvent.change(screen.getByLabelText(en.actualAnswerDay), { target: { value: '' } })
  fireEvent.submit(screen.getByLabelText(en.actualAnswerDay).closest('form')!)
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
  expect(save.mock.calls[0]![0]).toMatchObject({ kind: 'worksheet-assessments', worksheetId: 'sheet-one', assessments: [], responseUpdates: [{ responseId: 'r1', answerDate: { kind: 'unknown' } }] })
  expect(save.mock.calls[0]![1]).toEqual({ 'response:r1': { answerDate: null } })
  expect(screen.getByText(`${en.learnerAnswer}: 24`)).toBeTruthy()
})

it.each(['block', 'worksheet'] as const)('keeps incomplete historical facts in a folded parent view and sends the chosen %s record for verification', async kind => {
  const body = dashboard(updateStudy(undefined, setup, NOW), NOW)
  const useResource = (address: string) => ({ status: 'live' as const, failure: undefined, value: { status: 'valid', token: 'one', readAt: NOW, refreshAfter: NOW + 1000, versions: [], native: { status: 'available', inputs: [], admissions: [], omitted: 0, omittedAdmissions: 0 }, backupIssues: [], data: new URL(address).searchParams.get('query')?.includes('learning-context') ? { termId: 'term-one', pendingFactCount: 1, pendingFacts: [{ ownerId: 'earlier-block', ownerKind: kind, responseId: 'earlier-response', subject: 'math', topic: 'Addition practice', fields: ['answerDate', 'assistance', 'source'] }] } : body } as StudentQueryResult })
  const ask = vi.fn().mockResolvedValue({ requestId: 'verify-1', admission: 'accepted' })
  const saveManual = vi.fn()
  render(<StudyDesk {...{ useResource, ask }} {...createStudentManualActions({ inspectSubmission: vi.fn(), manualContext: vi.fn(), saveManual })} sessionId="current-native" visible running={false} t={t} />)
  expect(screen.queryByText(en.pendingFacts)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.parentProfile }))
  const fold = screen.getByText(en.pendingFacts).closest('details')!
  expect(fold.open).toBe(false)
  fireEvent.click(screen.getByText(en.pendingFacts))
  fireEvent.click(screen.getByText(`${en.pendingFactsDetails} · 1`))
  expect(screen.getByText('Math · Addition practice')).toBeTruthy()
  expect(screen.getByText(en.answerDateUnknown, { exact: false })).toBeTruthy()
  expect(screen.getByText(en.assistanceUnknown, { exact: false })).toBeTruthy()
  expect(screen.getByText('Answer source awaiting verification', { exact: false })).toBeTruthy()
  expect(screen.queryByText('earlier-response', { exact: false })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.verifySavedResponse }))
  await waitFor(() => expect(ask).toHaveBeenCalledOnce())
  const message = String(ask.mock.calls[0]![0])
  expect(message).toContain(`.study/${kind === 'block' ? 'blocks' : 'worksheets'}/earlier-block.json`)
  expect(message).toContain('earlier-response')
  expect(message).toContain('无法核实的信息保留未知')
  expect(message).toContain('不新增一次作答')
  const intent = JSON.parse(message.split('Student panel v2\n')[1]!.split('\n')[0]!)
  expect(intent.request).toMatchSnapshot()
  expect(saveManual).not.toHaveBeenCalled()
})

it('keeps a large history backlog optional and submits one request to check all saved records', async () => {
  const body = dashboard(updateStudy(undefined, setup, NOW), NOW)
  const pendingFacts = Array.from({ length: 20 }, (_, index) => ({ ownerId: 'earlier-block', ownerKind: 'block', responseId: `earlier-${index}`, subject: 'math', topic: 'Historical addition', fields: ['answerDate', 'assistance'] }))
  const useResource = (address: string) => ({ status: 'live' as const, failure: undefined, value: { status: 'valid', token: 'one', readAt: NOW, refreshAfter: NOW + 1000, versions: [], native: { status: 'available', inputs: [], admissions: [], omitted: 0, omittedAdmissions: 0 }, backupIssues: [], data: new URL(address).searchParams.get('query')?.includes('learning-context') ? { termId: 'term-one', pendingFactCount: 57, pendingFacts } : body } as StudentQueryResult })
  const ask = vi.fn().mockResolvedValue({ requestId: 'organize-1', admission: 'accepted' })
  const saveManual = vi.fn()
  render(<StudyDesk {...{ useResource, ask }} {...createStudentManualActions({ inspectSubmission: vi.fn(), manualContext: vi.fn(), saveManual })} sessionId="current-native" visible running={false} t={t} />)
  expect(screen.queryByText(en.pendingFacts)).toBeNull()
  for (const name of [en.parentProgress, en.parentPractice]) {
    fireEvent.click(screen.getByRole('button', { name }))
    expect(screen.queryByText(en.pendingFacts)).toBeNull()
  }
  fireEvent.click(screen.getByRole('button', { name: en.parentProfile }))
  const summary = screen.getByText(en.pendingFacts)
  const fold = summary.closest('details')!
  expect(fold.open).toBe(false)
  expect(summary.textContent).not.toContain('57')
  expect(screen.getByText(`${en.evidence} · ${en.math}`).compareDocumentPosition(fold) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  fireEvent.click(summary)
  expect(screen.getByText(`${en.pendingFactsDetails} · 57`).closest('details')!.open).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: en.organizeSavedResponses }))
  await waitFor(() => expect(ask).toHaveBeenCalledOnce())
  const message = String(ask.mock.calls[0]![0])
  const intent = JSON.parse(message.split('Student panel v2\n')[1]!.split('\n')[0]!)
  expect(intent.request).toMatchSnapshot()
  expect(saveManual).not.toHaveBeenCalled()
})

it('saves a worksheet-wide answer day while retaining per-response overrides', async () => {
  const sheet = { format: 2, kind: 'worksheet', termId: 'term-one', id: 'sheet-one', subject: 'math', origin: 'prepared', createdAt: NOW, context: {}, answerDate: { kind: 'unknown' }, items: [{ id: 'q1', objectiveId: 'm2a-o-sub', source: { kind: 'authored', description: 'Original' }, topic: 'Subtraction', prompt: '52 - 28?', answer: '24', explanation: 'Subtract', answerEvidence: '24 + 28 = 52' }], responses: [{ id: 'r1', questionId: 'q1', rawResponse: '24', assistance: 'unknown', answerDate: { kind: 'unknown' }, source: { kind: 'paper', imagePaths: [], parentConfirmation: 'Confirmed answer' } }], assessments: [], drafts: [] }
  const useResource = () => ({ status: 'live' as const, failure: undefined, value: { versions: [], data: { worksheets: [sheet] } } as StudentQueryResult })
  const save = vi.fn().mockResolvedValue(undefined)
  render(<WorksheetCorrections subject="math" sessionId="native-paper" termId="term-one" draftScope="whole-sheet-day" {...{ useResource, save, t }} disabled={false} />)
  fireEvent.click(screen.getByText(en.manualWorksheet))
  fireEvent.change(screen.getByLabelText('Worksheet answer day'), { target: { value: '2026-11-11' } })
  fireEvent.submit(screen.getByLabelText('Worksheet answer day').closest('form')!)
  await waitFor(() => expect(save).toHaveBeenCalledOnce())
  expect(save.mock.calls[0]![0]).toMatchObject({ kind: 'worksheet-assessments', worksheetId: 'sheet-one', assessments: [], answerDate: { kind: 'day', day: '2026-11-11' } })
  expect(save.mock.calls[0]![1]).toEqual({ answerDate: { kind: 'unknown' } })
  expect((screen.getByLabelText(en.actualAnswerDay) as HTMLInputElement).value).toBe('')
})

function StudyDesk(props: Omit<import('react').ComponentProps<typeof RealStudyDesk>, keyof import('../src/client/drafts.tsx').DraftProps>) { return <RealStudyDesk {...props} {...useDraftFixture()} /> }

function WorksheetCorrections(props: Omit<import('react').ComponentProps<typeof RealWorksheetCorrections>, keyof import('../src/client/drafts.tsx').DraftProps>) { return <RealWorksheetCorrections {...props} {...useDraftFixture()} /> }

function SaveForm(props: Omit<import('react').ComponentProps<typeof RealSaveForm>, keyof import('../src/client/drafts.tsx').DraftProps>) {
  const draft = useDraftFixture()
  const identity = { useStore: draft.useStore, draftKey: `${props.draftScope ?? 'student:standalone'}:${props.entity ?? 'confirmation'}`, observation: props.observation ?? `${props.revision}:${props.baseline}` }
  const controls = (node: import('react').ReactNode): import('react').ReactNode => {
    if (!isValidElement<{ children?: import('react').ReactNode }>(node)) return node
    if (node.type === 'input') return <DraftInput {...identity} {...node.props} />
    if (node.props.children) return cloneElement(node, {}, Children.map(node.props.children, controls))
    return node
  }
  return <RealSaveForm {...props} {...draft}>{Children.map(props.children, controls)}</RealSaveForm>
}

it('shows saved worksheet corrections only for the selected subject', () => {
  const sheet = (subject: 'math' | 'chinese' | 'english') => ({ format: 2, kind: 'worksheet', termId: 'term-one', id: `${subject}-sheet`, subject, origin: 'prepared', createdAt: NOW, context: {}, items: [{ id: 'q1', objectiveId: 'goal', source: { kind: 'authored', description: 'Original' }, topic: subject, prompt: subject, answer: 'answer', explanation: 'explanation', answerEvidence: 'evidence' }], responses: [], assessments: [], drafts: [] })
  const useResource = () => ({ status: 'live' as const, failure: undefined, value: { versions: [], data: { worksheets: ['math', 'chinese', 'english'].map(subject => sheet(subject as 'math' | 'chinese' | 'english')) } } as StudentQueryResult })
  const props = { sessionId: 'native-paper', termId: 'term-one', draftScope: 'subjects', useResource, save: vi.fn(), t, disabled: false }
  const mounted = render(<WorksheetCorrections {...props} subject="math" />)
  fireEvent.click(screen.getByText(en.manualWorksheet))
  for (const subject of ['math', 'chinese', 'english'] as const) {
    mounted.rerender(<WorksheetCorrections {...props} subject={subject} />)
    expect(screen.getAllByLabelText(en.worksheetAnswerDay)).toHaveLength(1)
    expect(screen.getByText(`${en.worksheetAnswerDay} · ${subject}-sheet`)).toBeTruthy()
  }
})

it('distinguishes invalid records from a connection failure and retains the answer draft until recovery', async () => {
  const state = updateStudy(updateStudy(updateStudy(undefined, setup, NOW), start, NOW), { action: 'task', task: { id: 'q1', sessionId: start.id, subject: 'math', topic: 'Addition', prompt: '8 + 7?' } }, NOW)
  const body = dashboard(state, NOW)
  let failed = false
  const useResource = (address: string) => ({ status: failed ? 'failed' as const : 'live' as const, failure: failed ? { code: 'student/invalid-records', message: 'Invalid worksheet source', details: {} } : undefined, value: { status: 'valid', token: 'one', readAt: NOW, refreshAfter: NOW + 1000, versions: [], native: { status: 'available', inputs: [], admissions: [], omitted: 0, omittedAdmissions: 0 }, backupIssues: [], data: new URL(address).searchParams.get('query')?.includes('learning-context') ? { termId: 'term-one', pendingFacts: [] } : body } as StudentQueryResult })
  const props = { useResource, ...createStudentManualActions({ inspectSubmission: vi.fn(), manualContext: vi.fn(), saveManual: vi.fn() }), sessionId: 'invalid-records', visible: true, running: false, ask: vi.fn(), t }
  const mounted = render(<StudyDesk {...props} />)
  fireEvent.change(screen.getByLabelText(en.answer), { target: { value: '15' } })
  failed = true
  mounted.rerender(<StudyDesk {...props} />)
  expect(screen.getByRole('alert').textContent).toBe(en.recordsNeedCheck)
  expect(screen.queryByText(en.staleData)).toBeNull()
  expect((screen.getByLabelText(en.answer) as HTMLInputElement).value).toBe('15')
  expect(screen.getByRole('button', { name: en.submit }).matches(':disabled')).toBe(true)
  failed = false
  mounted.rerender(<StudyDesk {...props} />)
  expect(screen.queryByRole('alert')).toBeNull()
  expect((screen.getByLabelText(en.answer) as HTMLInputElement).value).toBe('15')
  expect(screen.getByRole('button', { name: en.submit }).matches(':disabled')).toBe(false)
})
