// @vitest-environment jsdom
import { useSyncExternalStore } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { KnowledgePrototype, SidebarPrototype } from '../src/client/sidebar-prototype.tsx'
import { createLearningPrototypeStore, learningMenu, suggestedMenu } from '../src/client/learning-prototype-store.ts'
import { interactiveLessonsView } from '../src/openmaic.ts'
import { en } from '../src/client/locales.ts'

afterEach(cleanup)
const t = (key: keyof typeof en) => en[key]
const sessionId = SessionId('menu')
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name, exact: true }))
const owner = { learnerId: 'child', termId: 'term' }
const scope = { id: 'arrays', description: 'Build arrays', modality: 'performed' as const }
const goalIds = ['m.mul-meaning']
const course = { ...owner, id: 'unit', revision: 1, subject: 'math' as const, unit: 'Multiplication', currentMaterialRevision: 'v1',
  materials: [{ revision: 'v1', edition: 'School edition', sourcePath: 'math.json', sourceRevision: '1', directory: ['Arrays'], position: 'entering' as const, confirmation: { quote: 'Current section', at: 1 } }],
  sections: [{ id: 'first', title: 'Arrays', materialRevision: 'v1', kind: 'lesson' as const, goalIds, scope, prerequisiteIds: [], lessonId: 'class' }] }
const school = { courses: [{ subject: course.subject, materialId: 'book', unit: course.unit, parentConfirmation: 'School book' }],
  materials: [{ id: 'book', subject: course.subject, title: 'Math', edition: 'School edition', publisher: 'Publisher', locator: 'math.json', evidence: 'School book', editionStatus: 'identified' as const, kind: 'official-textbook' as const,
    scope: { grade: 2, region: '上海市', term: 'first' as const, schoolYear: '2026', schoolSystem: 'five-four' as const } }] }
const mini = { id: 'dots', ...owner, subject: course.subject, revision: 'v1', goalIds, scope, purpose: 'explanation' as const, contentPath: 'dots.html', contentHash: 'a'.repeat(64), createdAt: 1 }
const lesson = { id: 'class', ...owner, subject: course.subject, status: 'ready' as const, blockId: 'block', learnerKey: 'key', classroomId: 'stage', title: 'Multiplication lesson', base: 'https://class.test', requirement: 'Teach arrays',
  course: { id: 'unit', sectionId: 'first', revision: 1, materialRevision: 'v1' }, feedback: { bindingId: 'binding', ...owner, blockId: 'block', goalId: goalIds[0]!, familyId: 'family', scope }, createdAt: '2026-01-01T01:00:00Z', updatedAt: '2026-01-01T01:00:00Z' }
const catalog = { ...interactiveLessonsView(undefined, [lesson]), courses: [course], miniLessons: [mini] }
const entries = learningMenu(catalog, school, 'child', 'term')

it('plans a classroom and its component in the adopted edition, within the confirmed school frontier', () => {
  expect(suggestedMenu(entries)).toEqual(entries.map(row => row.key))
  expect(entries.map(row => row.kind)).toEqual(['lesson', 'component'])
  expect(entries[0]?.source).toContain('School edition')
  expect(learningMenu(catalog, { ...school, materials: [{ ...school.materials[0]!, edition: 'Other edition' }] }, 'child', 'term')).toEqual([])
  const deferred = { ...course, sections: [{ ...course.sections[0]!, id: 'intro', scope: { ...scope, id: 'intro' }, lessonId: undefined }, ...course.sections] }
  expect(learningMenu({ ...catalog, courses: [deferred] }, school, 'child', 'term')).toEqual([])
  expect(learningMenu(catalog, school, 'other-child', 'term')).toEqual([])
  const reference = learningMenu(catalog, { ...school, materials: [] }, 'child', 'term', 'library')
  expect(reference.every(row => row.referenceOnly)).toBe(true)
  expect(reference).toHaveLength(2)
  expect(suggestedMenu(reference)).toEqual([])
})

it('separates an unplayable or unreviewed classroom from independently usable components', () => {
  for (const row of [{ ...lesson, status: 'generating' as const }, { ...lesson, purpose: 'full' as const }]) {
    expect(learningMenu({ ...catalog, lessons: [row], miniLessons: [{ ...mini, sourceLessonId: row.id }] }, school, 'child', 'term')).toEqual([])
  }
  const retained = learningMenu({ ...catalog, lessons: [], miniLessons: [{ ...mini, sourceLessonId: lesson.id }] }, school, 'child', 'term')
  expect(retained.map(row => row.id)).toEqual([mini.id])
  expect(learningMenu({ ...catalog, error: 'Unavailable' }, school, 'child', 'term')).toEqual([])
})

const workspace = '/books'
const serverNow = Date.parse('2026-12-01T17:00:00Z')
const planScope = JSON.stringify([workspace, owner.learnerId, owner.termId, '2026-12-02'])
function resources(content = catalog, now = serverNow) {
  return (address: string) => ({ status: 'live', value: { status: 'valid', versions: [], data:
    JSON.parse(new URL(address).searchParams.get('query')!).kind === 'dashboard'
      ? { serverNow: now, revision: 1, study: { ...school, profile: school.materials[0]!.scope }, interactiveLessons: content }
      : owner } })
}
function show(content = catalog) {
  const instance = createLearningPrototypeStore().create()
  const openLesson = vi.fn(async () => ({ status: 'opened' as const, browser: 'dedicated-chrome' as const, classroomUrl: '' }))
  const readMini = vi.fn(async (session: typeof sessionId, id: string) => ({ id, html: '<p>Build arrays</p>' }))
  function View({ now = serverNow }) {
    const useStore = <T,>(selector: (state: ReturnType<typeof instance.getSnapshot>) => T) => selector(useSyncExternalStore(instance.subscribe, instance.getSnapshot, instance.getSnapshot))
    return <SidebarPrototype sessionId={sessionId} visible t={t} useSessions={() => workspace} useResource={resources(content, now)} {...{ openLesson, readMini, useStore, actions: instance.actions }} />
  }
  const { rerender } = render(<View />)
  return { instance, openLesson, readMini, changeDay: (now: number) => rerender(<View now={now} />) }
}

it('starts the proposed classroom, then the actual component, and marks only menu completion', async () => {
  const { instance, openLesson, readMini, changeDay } = show()
  click(en.startToday)
  await screen.findByText(en.menuPlaying)
  expect(openLesson).toHaveBeenCalledWith(sessionId, lesson.id)
  click(en.menuFinish); click(en.menuContinue)
  const frame = await screen.findByTitle(mini.scope.description)
  expect(readMini).toHaveBeenCalledWith(sessionId, mini.id)
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(frame.getAttribute('srcdoc')).toContain('<p>Build arrays</p>')
  click(en.menuFinish)
  expect(screen.getByRole('status').textContent).toBe(en.menuAllDone)
  expect(instance.getSnapshot().plans[planScope]?.finished).toEqual(entries.map(row => row.key))
  changeDay(serverNow + 86_400_000)
  expect(screen.getByRole('button', { name: en.startToday })).toBeTruthy()
  changeDay(serverNow)
  expect(screen.getByRole('status').textContent).toBe(en.menuAllDone)
})

it('lets the learner rearrange, skip and add without regenerating skipped items', () => {
  show()
  click(en.menuAdjust); click(en.menuUp + ' · ' + mini.scope.description)
  expect(within(screen.getByRole('list', { name: en.prototypePlan })).getAllByRole('listitem')[0]?.textContent).toContain(mini.scope.description)
  click(en.menuRemove + ' · ' + mini.scope.description); click(en.menuRemove + ' · ' + lesson.title)
  expect(screen.getByRole('status').textContent).toBe(en.menuEmptyPlan)
  fireEvent.click(within(screen.getAllByRole('article')[1]!).getByRole('button', { name: en.menuAdd }))
  expect(within(screen.getByRole('list', { name: en.prototypePlan })).getAllByRole('listitem')).toHaveLength(1)
})

it('shows a playback failure without finishing or advancing', async () => {
  const { openLesson, instance } = show()
  openLesson.mockRejectedValueOnce(new Error('Connection unavailable'))
  click(en.startToday)
  expect((await screen.findByRole('alert')).textContent).toBe('Connection unavailable')
  expect(instance.getSnapshot().plans[planScope]).toBeUndefined()
  click(en.startToday); await screen.findByText(en.menuPlaying)
})

it('leaves an empty catalog empty', () => {
  show({ ...catalog, lessons: [], miniLessons: [] })
  expect(screen.getByRole('status').textContent).toBe(en.menuEmpty)
  expect(screen.queryByRole('button', { name: en.startToday })).toBeNull()
})

it('lists related resources in the primary library without playback or plan controls', () => {
  render(<KnowledgePrototype t={t} useSessions={() => [{ id: sessionId, cwd: workspace }]} useResource={resources()} renderSlot={() => null} />)
  expect(screen.queryByRole('tab', { name: en.menuSchoolBooks })).toBeNull()
  fireEvent.click(screen.getByText(en.menuSchoolBooks))
  expect(screen.getByRole('heading', { name: 'Math' })).toBeTruthy()
  const search = screen.getByRole('searchbox', { name: en.menuSearch })
  fireEvent.change(search, { target: { value: 'School edition' } })
  expect(screen.getByText(lesson.title, { exact: false })).toBeTruthy()
  fireEvent.change(search, { target: { value: 'Build arrays' } })
  expect(screen.getByText(mini.scope.description, { exact: false })).toBeTruthy()
  expect(screen.queryByText(lesson.title, { exact: false })).toBeNull()
  expect(screen.queryByRole('button', { name: en.menuEnter })).toBeNull()
  click(en.menuCompareSchool)
  expect(new URLSearchParams(window.location.search).get('variant')).toBe('B')
  click(en.menuShowShelfFirst)
  expect(new URLSearchParams(window.location.search).get('variant')).toBe('A')
  expect(screen.queryByText(en.prototypePlan)).toBeNull()
})

it('shows the source used for the arrangement and the count after an actual finish', async () => {
  show()
  fireEvent.click(screen.getByText(en.menuBasis))
  expect(screen.getAllByText(en.menuSchoolReason, { exact: false })[0]?.textContent).toContain('School edition')
  expect(screen.getByText('Completed today: 0 / 2')).toBeTruthy()
  click(en.startToday)
  await screen.findByText(en.menuPlaying)
  click(en.menuFinish)
  expect(screen.getByText('Completed today: 1 / 2')).toBeTruthy()
})
