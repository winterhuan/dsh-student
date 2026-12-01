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
  fireEvent.click(screen.getByRole('button', { name: en.finishToday }))
  expect(screen.getByText(en.prototypeFinishedHelp)).toBeTruthy()
  expect(JSON.stringify(data)).toBe(before)
})

it('does not capture keyboard shortcuts while its sidebar tab is hidden', () => {
  window.history.replaceState(null, '', '/?variant=A')
  render(<SidebarPrototype data={undefined} daily={undefined} visible={false} failed={false} t={key => en[key]} />)
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(window.location.search).toBe('?variant=A')
  expect(screen.queryByRole('complementary', { name: en.prototypeSwitch })).toBeNull()
})
