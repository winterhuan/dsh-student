// @vitest-environment jsdom
import { useState, useSyncExternalStore } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { SidebarPrototype, KnowledgePrototype } from '../src/client/sidebar-prototype.tsx'
import { createLearningPrototypeStore, recommendation } from '../src/client/learning-prototype-store.ts'
import { en } from '../src/client/locales.ts'

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/') })
const t = (key: keyof typeof en) => en[key]
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name, exact: true }))
const answer = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: en.prototypeAnswer })
function renderPrototype(visible = true) {
  const instance = createLearningPrototypeStore(t).create()
  function Shell() {
    const [library, setLibrary] = useState(false)
    // Tests emulate the framework's two registrations sharing one root store.
    const props = { actions: instance.actions, useStore: <T,>(selector: (state: ReturnType<typeof instance.getSnapshot>) => T) => selector(useSyncExternalStore(instance.subscribe, instance.getSnapshot, instance.getSnapshot)), t, openKnowledge: () => setLibrary(true), openWorkbench: () => setLibrary(false) }
    return library ? <KnowledgePrototype {...props} renderSlot={() => null} /> : <SidebarPrototype {...props} visible={visible} />
  }
  render(<Shell />)
  return instance
}

it.each(['A', 'B', 'C'])('connects recommendation, independent plan and generated library in %s', variant => {
  window.history.replaceState(null, '', `/?variant=${variant}`)
  const instance = renderPrototype()
  expect(recommendation(instance.getSnapshot())).toEqual({ kind: 'mistake', id: 'addition-error' })
  expect(screen.getByRole('region', { name: en.prototypeRecommended }).textContent).toContain(en.prototypeMathEvidence)
  expect(screen.queryByRole('region', { name: en.prototypePlan })).toBeNull()
  click(en.prototypeUseRecommendation)
  expect(screen.getByRole('radio', { name: new RegExp(en.prototypeQuestionMethod) }).getAttribute('checked')).not.toBeNull()
  click(en.prototypeAddPlan)
  expect(screen.getByRole('region', { name: en.prototypePlan })).toBeTruthy()
  expect(instance.getSnapshot().artifacts).toHaveLength(0)
  click(en.prototypeFollowPlan)
  expect(screen.getByText(en.prototypeMistakePrompt)).toBeTruthy()
  fireEvent.change(answer(), { target: { value: '15' } })
  click(en.prototypeSubmit)
  click(en.prototypeFinishSubject)
  click(en.prototypeViewGenerated)
  expect(screen.getByRole('main', { name: en.prototypeLibraryTitle })).toBeTruthy()
  expect(screen.getByText('15')).toBeTruthy()
  expect(screen.getByText(en.prototypeMistakePrompt)).toBeTruthy()
  expect(screen.getByText(en.prototypeSubmitted)).toBeTruthy()
  click(`${en.prototypeLinkedMother} · ${en.prototypeMathMother}`)
  expect(screen.getByText(en.prototypeMathConstraints)).toBeTruthy()
  click(en.prototypeBackLearning)
  expect(instance.getSnapshot().mistakes).toHaveLength(1)
  expect(instance.getSnapshot().knowledge.find(node => node.id === 'math')?.level).toBe('weak')
  expect(instance.getSnapshot().tasks[0]?.stage).toBe('finished')
})

it('starts from chosen knowledge and keeps generated snapshots after library edits', () => {
  const instance = renderPrototype()
  click(en.prototypeChooseKnowledge)
  click(`${en.english} · ${en.prototypeEnglishTopic}`)
  click(en.prototypeFromHere)
  fireEvent.click(screen.getByRole('radio', { name: new RegExp(en.prototypeQuestionMethod) }))
  click(en.prototypeStartNow)
  fireEvent.change(answer(), { target: { value: 'apple' } })
  expect(instance.getSnapshot().tasks[0]?.planned).toBe(false)
  click(en.prototypeViewGenerated)
  click(`${en.prototypeLinkedKnowledge} · ${en.prototypeEnglishTopic}`)
  expect(screen.getByText(en.prototypeMissingMother)).toBeTruthy()
  click(en.prototypeImproveKnowledge)
  fireEvent.change(screen.getByRole('textbox', { name: en.prototypeNotes }), { target: { value: 'Updated reviewed material' } })
  click(en.prototypeSaveDraft)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: en.prototypeFromHere }).disabled).toBe(true)
  expect(instance.getSnapshot().artifacts[0]?.answer).toBe('apple')
  expect(instance.getSnapshot().artifacts[0]?.explanation).toBe(en.prototypeEnglishExplanation)
  click(en.prototypeConfirmReview)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: en.prototypeFromHere }).disabled).toBe(false)
  expect(instance.getSnapshot().knowledge.find(node => node.id === 'english')?.level).toBe('new')
})

it('adds a mother question under its knowledge and requires review before practice', () => {
  const instance = renderPrototype()
  click(en.prototypeChooseKnowledge)
  click(`${en.english} · ${en.prototypeEnglishTopic}`)
  click(en.prototypeAddMother)
  for (const [name, value] of [[en.prototypeTaskTitle, 'Fruit naming'], [en.prototypeMotherPrompt, 'Name an apple'], [en.prototypeCoreMethod, 'Recognize and name'], [en.prototypeConstraints, 'Only familiar fruits'], [en.prototypeCriteria, 'Correct English name']]) fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } })
  click(en.prototypeSaveDraft)
  expect(instance.getSnapshot().mothers).toHaveLength(3)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: en.prototypeStartMother }).disabled).toBe(true)
  click(en.prototypeConfirmReview)
  click(en.prototypeStartMother)
  click(en.prototypeStartNow)
  expect(screen.getByText('Name an apple')).toBeTruthy()
  expect(instance.getSnapshot().artifacts[0]?.motherId).toBe(instance.getSnapshot().mothers[2]?.id)
})

it('keeps an interactive course and its embedded question in the generated-content library', () => {
  const instance = renderPrototype()
  click(en.prototypeUseRecommendation)
  fireEvent.click(screen.getByRole('radio', { name: new RegExp(en.prototypeLessonMethod) }))
  click(en.prototypeStartNow)
  expect(screen.getByText(en.prototypeMathExplanation)).toBeTruthy()
  click(en.prototypeTry)
  fireEvent.change(answer(), { target: { value: '15, make ten first' } })
  click(en.prototypeSubmit)
  click(en.prototypeReview)
  click(en.prototypeViewGenerated)
  fireEvent.change(screen.getByRole('combobox', { name: en.prototypeArtifactType }), { target: { value: 'lesson' } })
  expect(screen.getByText(en.prototypeMathExplanation)).toBeTruthy()
  expect(screen.getByText(en.prototypeMistakePrompt)).toBeTruthy()
  expect(screen.getByText('15, make ten first')).toBeTruthy()
  expect(instance.getSnapshot().artifacts).toHaveLength(1)
  click(en.prototypeBackLearning)
  click(en.prototypeTry)
  expect(answer().value).toBe('15, make ten first')
})

it('keeps order, drafts and course records distinct from plan completion', () => {
  const instance = createLearningPrototypeStore(t).create(), { actions } = instance
  actions.prepare({ kind: 'mother', id: 'make-ten' }); actions.arrange(true, false, 'math-task', 'demo')
  actions.prepare({ kind: 'knowledge', id: 'chinese' }); actions.arrange(true, false, 'chinese-task', 'demo')
  actions.moveTask('chinese-task', -1)
  expect(instance.getSnapshot().tasks.map(task => task.id)).toEqual(['chinese-task', 'math-task'])
  actions.startTask('math-task', 'questions-1', 'demo'); actions.answer('questions-1', '15')
  actions.changeTask('math-task', { method: 'lesson' }); actions.startTask('math-task', 'lesson-1', 'demo'); actions.answer('lesson-1', 'I made ten')
  actions.changeTask('math-task', { method: 'questions' }); actions.startTask('math-task', 'unused-id', 'demo')
  expect(instance.getSnapshot().artifacts).toHaveLength(2)
  expect(instance.getSnapshot().artifacts.find(item => item.id === 'questions-1')?.answer).toBe('15')
  actions.changeTask('chinese-task', { stage: 'skipped' })
  expect(instance.getSnapshot().tasks.filter(task => task.stage === 'finished')).toHaveLength(0)
  actions.changeTask('math-task', { planned: false })
  expect(instance.getSnapshot().artifacts).toHaveLength(2)
  expect(instance.getSnapshot().currentId).toBe('math-task')
  actions.saveMother({ ...instance.getSnapshot().mothers[0]!, method: 'Changed method' })
  actions.prepare({ kind: 'mother', id: 'make-ten' }); actions.arrange(true, true, 'blocked', 'demo')
  expect(instance.getSnapshot().artifacts).toHaveLength(2)
  expect(instance.getSnapshot().artifacts.find(item => item.id === 'lesson-1')?.explanation).toBe(en.prototypeMathExplanation)
})

it('preserves URL state and answer drafts while arrows change variants only outside inputs', () => {
  window.history.replaceState({ selected: 'session' }, '', '/?variant=C&keep=yes#preview')
  renderPrototype()
  click(en.prototypeNext)
  expect(window.location.search).toBe('?variant=A&keep=yes')
  expect(window.location.hash).toBe('#preview')
  expect(window.history.state).toEqual({ selected: 'session' })
  click(en.prototypeUseRecommendation); click(en.prototypeStartNow)
  fireEvent.change(answer(), { target: { value: '15' } })
  fireEvent.keyDown(answer(), { key: 'ArrowRight' })
  expect(window.location.search).toContain('variant=A')
  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  expect(window.location.search).toContain('variant=C')
  expect(answer().value).toBe('15')
})

it('does not capture arrows while the sidebar is hidden', () => {
  window.history.replaceState(null, '', '/?variant=A')
  renderPrototype(false)
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(window.location.search).toBe('?variant=A')
  expect(screen.queryByRole('complementary', { name: en.prototypeSwitch })).toBeNull()
})
