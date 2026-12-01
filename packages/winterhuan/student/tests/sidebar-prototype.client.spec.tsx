// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { SidebarPrototype } from '../src/client/sidebar-prototype.tsx'
import { en } from '../src/client/locales.ts'
import { dashboard } from '../src/dashboard.ts'
import { NOW, setup, start, updateStudy } from './fixtures.ts'

afterEach(() => { cleanup(); window.history.replaceState(null, '', '/') })

it('wraps layouts, preserves other URL parameters and leaves editing arrows alone', () => {
  window.history.replaceState({ selected: 'session' }, '', '/?variant=C&keep=yes#preview')
  const state = updateStudy(updateStudy(undefined, setup, NOW), start, NOW)
  const data = dashboard(updateStudy(state, { action: 'task', task: { id: 'q1', sessionId: start.id, subject: 'math', topic: 'Addition', prompt: '8 + 7?' } }, NOW), NOW)
  const before = JSON.stringify(data)
  render(<SidebarPrototype data={data} daily={undefined} visible failed={false} t={key => en[key]} />)
  fireEvent.click(screen.getByRole('button', { name: en.prototypeNext }))
  expect(new URLSearchParams(window.location.search).get('variant')).toBe('A')
  expect(window.location.search).toContain('keep=yes')
  expect(window.location.hash).toBe('#preview')
  expect(window.history.state).toEqual({ selected: 'session' })
  fireEvent.click(screen.getByRole('button', { name: en.resumeLearning }))
  const answer = screen.getByRole('textbox', { name: en.prototypeAnswer })
  fireEvent.change(answer, { target: { value: 'Demo answer' } })
  fireEvent.keyDown(answer, { key: 'ArrowRight' })
  expect(new URLSearchParams(window.location.search).get('variant')).toBe('A')
  fireEvent.click(screen.getByRole('button', { name: en.prototypeSubmit }))
  expect(screen.getByText(en.prototypeSubmitted)).toBeTruthy()
  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  expect(new URLSearchParams(window.location.search).get('variant')).toBe('C')
  expect((screen.getByRole('textbox', { name: en.prototypeAnswer }) as HTMLTextAreaElement).value).toBe('Demo answer')
  fireEvent.click(screen.getByRole('button', { name: en.prototypeFinishSubject }))
  expect(screen.getByText(en.prototypeFinishedHelp)).toBeTruthy()
  expect(JSON.stringify(data)).toBe(before)
})

it.each(['A', 'B', 'C'])('follows the three-subject plan and keeps separate drafts in layout %s', variant => {
  window.history.replaceState(null, '', `/?variant=${variant}`)
  render(<SidebarPrototype data={undefined} daily={undefined} visible failed={false} t={key => en[key]} />)
  for (const name of [en.chinese, en.math, en.english]) expect(screen.getByRole('button', { name })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.prototypeFollowPlan }))
  expect(screen.getByRole('heading', { name: en.prototypeChineseLearning })).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '青' } })
  fireEvent.click(screen.getByRole('button', { name: en.math }))
  expect(screen.getByRole('button', { name: en.chinese }).textContent).toContain(en.prototypePaused)
  expect(screen.getByText(en.prototypePlanProgress.replace('{done}', '0').replace('{total}', '3'))).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.resumeLearning }))
  expect(screen.getByText(en.prototypeMathPrompt)).toBeTruthy()
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('')
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '15' } })
  fireEvent.click(screen.getByRole('button', { name: en.prototypeFollowPlan }))
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('青')
  fireEvent.click(screen.getByRole('button', { name: en.prototypeFinishSubject }))
  fireEvent.click(screen.getByRole('button', { name: en.prototypeNextPlanned.replace('{subject}', en.math) }))
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('15')
  fireEvent.click(screen.getByRole('button', { name: en.prototypeFinishSubject }))
  fireEvent.click(screen.getByRole('button', { name: en.prototypeNextPlanned.replace('{subject}', en.english) }))
  expect(screen.getByText(en.prototypeEnglishPrompt)).toBeTruthy()
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('')
  fireEvent.click(screen.getByRole('button', { name: en.prototypeFinishSubject }))
  expect(screen.getByText(en.prototypePlanProgress.replace('{done}', '3').replace('{total}', '3'))).toBeTruthy()
  expect((screen.getByRole('button', { name: en.prototypePlanComplete }) as HTMLButtonElement).disabled).toBe(true)
  expect(screen.getByText(en.prototypeAllFinishedHelp)).toBeTruthy()
})

it('does not capture keyboard shortcuts while its sidebar tab is hidden', () => {
  window.history.replaceState(null, '', '/?variant=A')
  render(<SidebarPrototype data={undefined} daily={undefined} visible={false} failed={false} t={key => en[key]} />)
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(window.location.search).toBe('?variant=A')
  expect(screen.queryByRole('complementary', { name: en.prototypeSwitch })).toBeNull()
})
