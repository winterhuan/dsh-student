// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { StudyDesk } from '../src/client/desk.tsx'
import { en } from '../src/client/locales.ts'
import { createStudentManualActions } from '../src/client/manual-actions.ts'
import { useDraftFixture } from './draft-fixture.tsx'
import { studentClientFixture } from './student-client-fixture.tsx'
import { updateStudy, NOW, setup, start } from './fixtures.ts'
import type { DailyLearning } from '../src/learning/daily.ts'

afterEach(() => { cleanup(); window.localStorage.clear(); window.sessionStorage.clear() })

function mount(options: { invalidScope?: boolean; running?: boolean; pending?: boolean; due?: boolean; goal?: boolean; chinese?: boolean; review?: boolean } = {}) {
  const subject = options.chinese ? 'chinese' : 'math'
  const state = updateStudy(updateStudy(updateStudy(undefined, setup, NOW), { ...start, subject }, NOW), { action: 'task', task: { id: 'old-question', sessionId: start.id, subject, topic: 'Original task', prompt: 'Original question' } }, NOW)
  const nextAction = { kind: 'answer' as const, reason: 'unfinished-question' as const, subject, title: 'Original task', blockId: start.id, questionId: 'old-question' }
  const daily: DailyLearning = { day: '2026-11-29', phase: 'learning', saved: null, preview: null, currentTaskId: 'current-task', tasks: [{ task: { id: 'current-task', subject, purpose: 'resume', familyIds: [], reason: 'unfinished-question', basis: [], ending: 'original-activity', state: 'active', outcomes: [], activity: { blockId: start.id, questionId: 'old-question' } }, title: 'Original task', attempted: 0, independent: 0, helped: 0, pending: 0, consolidate: 0, invalidScope: options.invalidScope ?? false, preparationIncomplete: false }], suggestions: [], recommended: [], summary: [], completionPending: false, missingSubjects: [], confirmedScopes: [], scopeSuggestions: [], nextAction }
  if (options.review) daily.suggestions.push({ task: { id: 'math-review', subject: 'math', purpose: 'review', goalId: 'm.count', familyIds: ['math.count'], reason: 'due-review', basis: [], ending: 'review-attempts', state: 'ready', outcomes: [] }, nextAction: { kind: 'review', reason: 'due-review', subject: 'math', goalId: 'm.count', title: 'Math review' } })
  const fixture = studentClientFixture(state, undefined, JSON.parse(JSON.stringify({ termId: 'term-one', learnerId: 'learner-one', nextAction, daily })))
  const ask = vi.fn().mockResolvedValue(undefined), cancel = vi.fn().mockResolvedValue(undefined)
  const actions = createStudentManualActions(fixture.remote)
  const saveDaily = vi.fn<typeof actions.saveDaily>().mockResolvedValue({ status: 'saved', current: {}, termId: 'term-one', versions: [], issues: [], readStatus: 'valid' })
  const useResource: import('../src/client/workspace.ts').UseStudentResource = address => {
    const result = fixture.useResource(address)
    const data = result.value.data
    if (data && typeof data === 'object' && 'study' in data && data.study && typeof data.study === 'object') {
      if (options.due) Object.assign(data.study, { dueSubjects: ['math'] })
      if (options.goal) Object.assign(data.study, { objectives: ['first', 'second'].map(id => ({ id: `${id}-goal`, subject: 'math', title: `${id} chosen goal`, goal: 'Selected new goal', conceptIds: [] })) })
    }
    return result
  }
  function Desk() { return <StudyDesk {...useDraftFixture()} {...actions} {...{ useResource, ask, cancel, saveDaily }} sessionId="audit" visible running={options.running ?? false} pending={options.pending ?? false} t={key => en[key]} /> }
  render(<Desk />)
  return { ask, cancel, saveDaily }
}

it('pause stops work without starting another model task', async () => {
  const { ask, cancel, saveDaily } = mount()
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: en.pauseLearning })) })
  expect(cancel).toHaveBeenCalledOnce()
  expect(ask).not.toHaveBeenCalled()
  expect(saveDaily.mock.calls[0]![1]).toEqual({ kind: 'daily-control', action: 'pause', owner: { kind: 'block', id: start.id } })
})

it('finish remains available when the current question is outside the changed learning scope', async () => {
  const { saveDaily, ask } = mount({ invalidScope: true })
  expect((screen.getByRole('button', { name: en.finishToday }) as HTMLButtonElement).disabled).toBe(false)
  expect(screen.getByLabelText(en.answer).closest('fieldset')!.disabled).toBe(true)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: en.finishToday })) })
  expect(saveDaily.mock.calls[0]![1]).toMatchObject({ action: 'stop' })
  expect(ask).not.toHaveBeenCalled()
})

it('choosing a second learning goal puts that exact goal in the structured selection', async () => {
  const { ask } = mount({ goal: true })
  fireEvent.click(screen.getByRole('button', { name: en.parentProgress }))
  fireEvent.click(screen.getByRole('button', { name: `${en.chooseGoal} · first chosen goal` }))
  await waitFor(() => expect(ask).toHaveBeenCalledOnce())
  fireEvent.click(screen.getByRole('button', { name: en.parentProgress }))
  fireEvent.click(screen.getByRole('button', { name: `${en.chooseGoal} · second chosen goal` }))
  await waitFor(() => expect(ask).toHaveBeenCalledTimes(2))
  const intent = JSON.parse(String(ask.mock.calls[1]![0]).split('Student panel v2\n')[1]!.split('\n')[0]!)
  expect(intent.selection.goalId).toBe('second-goal')
})

it.each([false, true])('Review math selects math without retaining the Chinese question identity (suggestion=%s)', review => {
  const { ask } = mount({ due: true, chinese: true, review })
  fireEvent.click(screen.getByRole('button', { name: en.parentPractice }))
  fireEvent.click(screen.getByRole('button', { name: `${en.review} · ${en.math}` }))
  expect({ oldQuestionVisible: screen.queryByText('Original question') !== null, requestedReview: ask.mock.calls.length }).toEqual({ oldQuestionVisible: false, requestedReview: 1 })
  const intent = JSON.parse(String(ask.mock.calls[0]![0]).split('Student panel v2\n')[1]!.split('\n')[0]!)
  expect(intent.selection.subject).toBe('math')
  expect(intent.blockId).toBeUndefined()
  expect(intent.questionId).toBeUndefined()
  if (review) expect(intent.dailyAction.suggestion.task.id).toBe('math-review')
})

it.each(['running', 'pending'] as const)('goal selection cannot queue more teaching while %s', status => {
  const { ask } = mount({ goal: true, [status]: true })
  fireEvent.click(screen.getByRole('button', { name: en.parentProgress }))
  fireEvent.click(screen.getByRole('button', { name: `${en.chooseGoal} · first chosen goal` }))
  fireEvent.click(screen.getByRole('button', { name: en.parentProgress }))
  fireEvent.click(screen.getByRole('button', { name: `${en.chooseGoal} · first chosen goal` }))
  expect(ask.mock.calls.length).toBe(0)
})

it('does not submit another goal before the first request is admitted', async () => {
  const { ask } = mount({ goal: true })
  const admission = Promise.withResolvers<void>()
  ask.mockReturnValueOnce(admission.promise)
  try {
    fireEvent.click(screen.getByRole('button', { name: en.parentProgress }))
    fireEvent.click(screen.getByRole('button', { name: `${en.chooseGoal} · first chosen goal` }))
    fireEvent.click(screen.getByRole('button', { name: en.parentProgress }))
    fireEvent.click(screen.getByRole('button', { name: `${en.chooseGoal} · second chosen goal` }))
    expect(ask).toHaveBeenCalledOnce()
  } finally { await act(async () => { admission.resolve(); await admission.promise }) }
})
