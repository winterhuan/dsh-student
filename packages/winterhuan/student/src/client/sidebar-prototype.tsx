/** Development preview of a daily menu built from the workspace’s OpenMAIC resources. */
import { useRef, useState } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRenderSlots, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots'
import type { CapabilityProgress } from '../learning/mastery.ts'
import type { StudentSessionId } from '../types.ts'
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts'
import type { Translate } from './locales.ts'
import { useStudy, type UseStudentResource } from './workspace.ts'
import { createLearningPrototypeStore, learningMenu, suggestedMenu, type MenuEntry } from './learning-prototype-store.ts'
import { CapabilityProgressView } from './capability-progress.tsx'
import { MiniLessonPlayer } from './lessons-view.tsx'
import css from './sidebar-prototype.module.css'

type Store = PropsStore<ReturnType<typeof createLearningPrototypeStore>>
type Playback = { openLesson: (sessionId: StudentSessionId, id: string) => Promise<OpenmaicPlaybackResult>; readMini: (sessionId: StudentSessionId, id: string) => Promise<{ id: string; html: string }> }
type Base = Store & { t: Translate }

function useMenuStudy(sessionId: StudentSessionId, visible: boolean, t: Translate, useResource: UseStudentResource) {
  return useStudy(sessionId, visible, t('menuUnavailable'), { tab: 'today', subject: 'math', offset: 0, status: 'all' }, useResource)
}

function catalogStatus(view: ReturnType<typeof useMenuStudy>, t: Translate) {
  return <p role="status">{view.data?.interactiveLessons.error || t(!view.value && !view.stale ? 'menuLoading' : 'menuUnavailable')}</p>
}

/** Display the daily plan in the current learning session’s right pane. */
export function SidebarPrototype({ sessionId, visible, useResource, useSessions, ...props }: Base & Playback & PropsRuntime<'student.desk'>) {
  const { t } = props
  const workspace = useSessions(state => state.byId[sessionId]?.cwd)
  const view = useMenuStudy(sessionId, visible, t, useResource<'student'>)
  const { data, learnerId, termId } = view
  if (!workspace || !view.contextReady || !data?.study || !learnerId || !termId || data.interactiveLessons.error) return catalogStatus(view, t)
  const scope = JSON.stringify([workspace, learnerId, termId, new Date(data.serverNow).toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' })])
  const rows = learningMenu(data.interactiveLessons, data.study, learnerId, termId)
  const goals: CapabilityProgress[] = view.goalProgress
  const observed = goals.filter(goal => goal.feedback.length || goal.independentDays.length)
  return <section className={css.sidebar} aria-label={t('prototypePlan')}>
    <LearningMenu key={JSON.stringify([sessionId, scope])} {...props} {...{ scope, sessionId, rows }} />
    <details className={css.resources}><summary>{t('menuLearningProgress')}</summary>
      {observed.length ? <CapabilityProgressView goals={observed} t={t} /> : <p>{t('menuNoEvidence')}</p>}
    </details>
  </section>
}

/** Browse school books and their related resources in the primary knowledge library. */
export function KnowledgePrototype({ t, useSessions, useResource, renderSlot }: { t: Translate } & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks'>) {
  const sessions = useSessions(state => state.ids.map(id => state.byId[id]!).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && item.projectionValues?.agentPreset === 'student'), (a, b) => a.length === b.length && a.every((item, i) => item === b[i]))
  const workspaces = sessions.filter((item, index) => sessions.findIndex(other => other.cwd === item.cwd) === index)
  const [workspace, setWorkspace] = useState('')
  const session = workspaces.find(item => item.cwd === workspace) ?? workspaces[0]
  return <main className={css.root} data-learner-library aria-label={t('menuLibrary')}><div className={css.page}>
    <header><h1>{t('menuLibrary')}</h1>{workspaces.length > 1 && <select aria-label={t('menuWorkspace')} value={session?.cwd} onChange={event => setWorkspace(event.target.value)}>{workspaces.map(item => <option key={item.cwd} value={item.cwd}>{item.cwd}</option>)}</select>}</header>
    {session
      ? <LibrarySections key={session.id} sessionId={session.id} t={t} useResource={useResource<'student'>} renderSlot={renderSlot} />
      : <p>{t('menuNoSession')}</p>}
  </div></main>
}

function LibrarySections({ sessionId, t, useResource, renderSlot }: { sessionId: StudentSessionId; t: Translate; useResource: UseStudentResource } & PropsRenderSlots<'student.knowledge.textbooks'>) {
  const [section, setSection] = useState<'shelf' | 'manage'>('shelf')
  const [variant, setVariant] = useState(() => new URLSearchParams(window.location.search).get('variant') ?? 'A')
  const compare = section === 'shelf' && variant === 'B'
  function switchLayout() {
    const url = new URL(window.location.href)
    const next = variant === 'B' ? 'A' : 'B'
    url.searchParams.set('variant', next)
    window.history.replaceState(window.history.state, '', url)
    setVariant(next)
  }
  const view = useMenuStudy(sessionId, true, t, useResource)
  const profile = view.data?.study?.profile
  const grade = profile && (profile.grade === 2 ? t('gradeTwo') : profile.grade === 1 ? t('gradeOne') : t('menuGrade').replace('{n}', String(profile.grade)))
  return <>
    {profile && grade && <p className={css.profile}>{[profile.region, t(profile.schoolSystem), t('menuVolume').replace('{grade}', grade).replace('{term}', t(profile.term))].join(' · ')}</p>}
    <SegmentedControl id="knowledge-sections" className={css.libraryMenu} label={t('menuLibrary')} value={section} onChange={setSection}
      options={[{ value: 'shelf', label: t('menuShelf') }, { value: 'manage', label: t('menuManageBooks') }]} />
    <div className={compare ? css.compare : undefined} role="tabpanel" id={`knowledge-sections-${section}-panel`} aria-labelledby={`knowledge-sections-${section}`}>
      {renderSlot('student.knowledge.textbooks', { subject: 'all', maintenance: section === 'manage', workspaceSessionId: sessionId })}
      {section === 'shelf' && <SchoolResources key={String(compare)} view={view} t={t} expanded={compare} />}
    </div>
    {section === 'shelf' && <div className={css.layoutSwitch}>
      <Button size="sm" onClick={switchLayout}>{t(compare ? 'menuShowShelfFirst' : 'menuCompareSchool')}</Button>
    </div>}
  </>
}

function SchoolResources({ view, t, expanded }: { view: ReturnType<typeof useMenuStudy>; t: Translate; expanded: boolean }) {
  const { data, learnerId, termId } = view
  const [search, setSearch] = useState('')
  if (!view.contextReady || !data?.study || !learnerId || !termId) return catalogStatus(view, t)
  const { courses, materials } = data.study
  const rows = learningMenu(data.interactiveLessons, data.study, learnerId, termId, 'library')
  const term = search.trim().toLocaleLowerCase()
  const matches = (item: MenuEntry) => [item.source, item.title, t(item.kind === 'lesson' ? 'menuLesson' : 'menuComponent')].some(text => text.toLocaleLowerCase().includes(term))
  const visible = rows.filter(matches)
  const others = visible.filter(item => !item.schoolMaterialId)
  function list(items: MenuEntry[]) {
    return <ul>{items.map(item => <li key={item.key}><span>{item.title}</span><small>{t(item.kind === 'lesson' ? 'menuLesson' : 'menuComponent')}</small></li>)}</ul>
  }
  return <details className={css.school} open={expanded}>
    <summary>{t('menuSchoolBooks')}{courses.length === 1 && courses[0]!.unit && <span>{t(courses[0]!.subject)} · {courses[0]!.unit}</span>}</summary>
    {rows.length > 0 && <label className={css.search}><input type="search" aria-label={t('menuSearch')} placeholder={t('menuSearch')} value={search} onChange={event => setSearch(event.target.value)} /></label>}
    {courses.map(course => {
      const book = materials.find(item => item.id === course.materialId)
      const items = visible.filter(item => item.schoolMaterialId && item.schoolMaterialId === course.materialId)
      if (term && !items.length) return null
      return <section key={course.subject}><h3>{book?.title || t(course.subject)}</h3>
        <p>{[book?.edition, course.unit && t('menuCurrentUnit').replace('{unit}', course.unit)].filter(Boolean).join(' · ')}</p>
        {items.length > 0 && list(items)}
      </section>
    })}
    {!courses.length && !term && <p>{t('menuSchoolEmpty')}</p>}
    {others.length > 0 && <section><h3>{t('menuOtherResources')}</h3>{list(others)}</section>}
    {data.interactiveLessons.error ? catalogStatus(view, t) : term && !visible.length && <p role="status">{t('menuNoResults')}</p>}
  </details>
}

/** Open a retained classroom or component without writing academic evidence. */
function LearningMenu({ scope, sessionId, rows, useStore, actions, openLesson, readMini, t }: Base & Playback & { scope: string; sessionId: StudentSessionId; rows: MenuEntry[] }) {
  const plan = useStore(state => state.plans[scope])
  const order = (plan?.order ?? suggestedMenu(rows)).filter(key => rows.some(item => item.key === key))
  const finished = plan?.finished ?? []
  const next = order.find(key => !finished.includes(key))
  const [adjust, setAdjust] = useState(false)
  const [active, setActive] = useState<{ key: string; html?: string }>()
  const [pending, setPending] = useState(false), [error, setError] = useState('')
  const busy = useRef(false)
  const entry = rows.find(item => item.key === active?.key)
  const commonSource = order.length ? rows.find(row => row.key === order[0])?.source : undefined
  const sharedSource = commonSource && order.every(key => rows.some(row => row.key === key && row.source === commonSource)) ? commonSource : undefined
  const kind = (item: MenuEntry) => t(item.kind === 'lesson' ? 'menuLesson' : 'menuComponent')
  async function start(item: MenuEntry) {
    if (busy.current) return
    busy.current = true; setPending(true); setError('')
    try {
      if (item.kind === 'component') {
        const mini = await readMini(sessionId, item.id)
        setActive({ key: item.key, html: mini.html })
      } else {
        const result = await openLesson(sessionId, item.id)
        if (result.status !== 'opened') throw new Error(t(result.status === 'login-required' ? 'classroomLoginRequired' : result.status === 'identity-mismatch' ? 'classroomIdentityMismatch' : 'classroomUnavailable'))
        setActive({ key: item.key })
      }
      if (!order.includes(item.key)) actions.order(scope, [...order, item.key])
      else if (!plan) actions.order(scope, order)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('menuUnavailable')) }
    finally { busy.current = false; setPending(false) }
  }
  function move(index: number) {
    const revised = [...order]
    revised.splice(index - 1, 0, revised.splice(index, 1)[0]!)
    actions.order(scope, revised)
  }
  if (entry && active) return <section className={css.lesson}><header><div><p>{kind(entry)}</p><h2>{entry.title}</h2></div><Button onClick={() => setActive(undefined)}>{t('menuBack')}</Button></header>
    {active.html !== undefined ? <MiniLessonPlayer html={active.html} title={entry.title} /> : <p>{t('menuPlaying')}</p>}
    <Button variant="primary" onClick={() => { actions.finish(scope, entry.key); setActive(undefined) }}>{t('menuFinish')}</Button>
  </section>
  function resourceCard(item: MenuEntry) {
    const openLabel = t('menuEnter')
    return <article key={item.key}>
      <p>{kind(item)}</p><h3>{item.title}</h3>{item.source && <p>{item.source}</p>}
      <div className={css.actions}>
        <Button variant="outline" disabled={pending} aria-label={openLabel + ' · ' + item.title} onClick={() => void start(item)}>{openLabel}</Button>
        {!order.includes(item.key) && <Button disabled={pending} onClick={() => actions.order(scope, [...order, item.key])}>{t('menuAdd')}</Button>}
      </div>
    </article>
  }
  return <div className={css.menu}><section className={css.plan}><header><div><h2>{t('prototypePlan')}</h2></div>
    {!!rows.length && <Button disabled={pending} aria-expanded={adjust} onClick={() => setAdjust(!adjust)}>{t(adjust ? 'menuDone' : 'menuAdjust')}</Button>}</header>
    {order.length > 0 && <p>{t('menuCount').replace('{done}', String(order.filter(key => finished.includes(key)).length)).replace('{total}', String(order.length))}</p>}
    {sharedSource && <p>{sharedSource}</p>}
    {order.length > 0 && <ol aria-label={t('prototypePlan')}>{order.map((key, index) => { const item = rows.find(row => row.key === key)!; return <li key={key}><div className={css.row}><div><strong>{item.title}</strong><p>{kind(item)}{!sharedSource && item.source && ' · ' + item.source}{finished.includes(key) && ' · ' + t('menuFinished')}</p></div>
      {adjust && <div className={css.actions}>{index > 0 && <Button size="sm" disabled={pending} aria-label={t('menuUp') + ' · ' + item.title} onClick={() => move(index)}>{t('menuUp')}</Button>}<Button size="sm" disabled={pending} aria-label={t('menuRemove') + ' · ' + item.title} onClick={() => actions.order(scope, order.filter(id => id !== key))}>{t('menuRemove')}</Button></div>}</div></li> })}</ol>}
    {next ? <Button variant="primary" disabled={pending} onClick={() => void start(rows.find(row => row.key === next)!)}>{t(pending ? 'menuOpening' : finished.length ? 'menuContinue' : 'startToday')}</Button> : <p role="status">{t(!rows.length ? 'menuEmpty' : !order.length ? plan ? 'menuEmptyPlan' : 'menuNoMatch' : 'menuAllDone')}</p>}
  </section>
  {order.length > 0 && <details><summary>{t('menuBasis')}</summary><ul>{order.map(key => {
    const item = rows.find(row => row.key === key)!
    const reason = item.continuing ? 'menuResumeReason' : item.sourceLessonId && order.includes('lesson:' + item.sourceLessonId) ? 'menuCompanionReason' : item.suggested ? 'menuSchoolReason' : 'menuChosenReason'
    return <li key={key}><strong>{item.title}</strong><p>{t(reason)}{item.source && ' · ' + item.source}</p></li>
  })}</ul></details>}
  {error && <p role="alert">{error}</p>}
  {adjust && rows.length > 0 && <section><h2>{t('menuAvailable')}</h2><div className={css.catalog}>{rows.map(resourceCard)}</div></section>}
  <small>{t('menuPreview')}</small></div>
}
