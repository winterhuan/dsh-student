// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { SidebarDesignPrototype } from '../src/client/sidebar-design-prototype.tsx'
import { en } from '../src/client/locales.ts'

const t = (key: keyof typeof en) => en[key]
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name, exact: true }))
afterEach(() => { cleanup(); window.history.replaceState(null, '', '/') })

it('keeps progress across designs and separates activity completion from learning evidence', () => {
  window.history.replaceState(null, '', '/?variant=A')
  render(<SidebarDesignPrototype t={t} visible />)
  expect(screen.getByText(en.designParent).closest('details')?.open).toBe(false)
  click(en.designStart)
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('3 rows of 4 dots, 12 dots in total')
  click(en.designTurn)
  expect(screen.getByRole('img').getAttribute('aria-label')).toBe('4 rows of 3 dots, 12 dots in total')
  click(en.pauseLearning)
  click(en.designNext)
  expect(window.location.search).toBe('?variant=B')
  expect(screen.getByRole('status').textContent).toBe(en.designPauseHelp)
  click(en.resumeLearning)
  click(en.designFinish)
  expect(screen.getByText('Done 1 / 2')).toBeTruthy()
  click(en.designNext)
  click(en.designStart)
  click(en.designFinish)
  expect(screen.getByRole('status').textContent).toContain(en.designDone)
  expect(screen.queryByRole('button', { name: en.designStart })).toBeNull()
  expect(screen.getByText(en.designEvidence)).toBeTruthy()
})

it('opens parent help for blocked content without offering a start action', () => {
  render(<SidebarDesignPrototype t={t} visible />)
  fireEvent.change(screen.getByRole('combobox', { name: en.designState }), { target: { value: 'blocked' } })
  expect(screen.queryByRole('button', { name: en.designStart })).toBeNull()
  expect(screen.queryByText('Done 0 / 2')).toBeNull()
  click(en.designAskParent)
  expect(screen.getByText(en.designParent).closest('details')?.open).toBe(true)
  expect(screen.getByRole('alert').textContent).toBe(en.designParentBlocked)
})

it('cycles URL variants without consuming typing keys or hidden pane keys', () => {
  window.history.replaceState(null, '', '/?variant=C')
  const { rerender } = render(<SidebarDesignPrototype t={t} visible />)
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(window.location.search).toBe('?variant=A')
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowLeft' })
  expect(window.location.search).toBe('?variant=A')
  rerender(<SidebarDesignPrototype t={t} visible={false} />)
  fireEvent.keyDown(window, { key: 'ArrowRight' })
  expect(window.location.search).toBe('?variant=A')
})
