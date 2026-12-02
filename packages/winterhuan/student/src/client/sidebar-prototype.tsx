/** Development preview of a daily menu built from the workspace’s OpenMAIC resources. */
import { useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRenderSlots, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots'
import type { StudentSessionId } from '../types.ts'
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts'
import type { Translate } from './locales.ts'
import { useStudy, type UseStudentResource } from './workspace.ts'
import { createLearningPrototypeStore, learningMenu, suggestedMenu, type MenuEntry } from './learning-prototype-store.ts'
import { MiniLessonPlayer } from './lessons-view.tsx'
import css from './sidebar-prototype.module.css'

type Store = PropsStore<ReturnType<typeof createLearningPrototypeStore>>
type Playback = { openLesson: (sessionId: StudentSessionId, id: string) => Promise<OpenmaicPlaybackResult>; readMini: (sessionId: StudentSessionId, id: string) => Promise<{ id: string; html: string }> }
type Base = Store & { t: Translate }

/** Open the same workspace menu from the session sidebar. */
export function SidebarPrototype({ t, sessionId, actions, openKnowledge }: Base & { sessionId: StudentSessionId; openKnowledge: () => void }) {
  return <section className={css.launch}><h2>{t('prototypePlan')}</h2><Button variant="primary" onClick={() => { actions.session(sessionId); openKnowledge() }}>{t('menuOpen')}</Button></section>
}

/** Use the native session’s catalog and protected playback callbacks for both entry kinds. */
export function KnowledgePrototype(props: Base & Playback & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks'>) {
  const { useSessions, useStore, useResource, t, actions } = props
  const sessions = useSessions(state => state.ids.map(id => state.byId[id]!).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && item.projectionValues?.agentPreset === 'student'), (a, b) => a.length === b.length && a.every((item, i) => item === b[i]))
  const preferred = useStore(value => value.sessionId)
  const session = sessions.find(item => item.id === preferred) ?? sessions[0]
  const [reading, setReading] = useState(false)
  return <main className={css.root} data-learner-library aria-label={t('menuTitle')}><div className={css.page}>
    <header><h1>{t('menuTitle')}</h1><div className={css.actions}>{sessions.length > 1 && <select aria-label={t('menuWorkspace')} value={session?.id} onChange={event => { const selected = sessions.find(item => item.id === event.target.value); if (selected) actions.session(selected.id) }}>{sessions.map(item => <option key={item.id} value={item.id}>{item.cwd}</option>)}</select>}
      <Button variant="outline" onClick={() => setReading(!reading)}>{t(reading ? 'menuBack' : 'menuBooks')}</Button></div></header>
    {session && <div hidden={!reading}>{props.renderSlot('student.knowledge.textbooks', { subject: 'all', maintenance: false, workspaceSessionId: session.id })}</div>}
    <div hidden={reading}>{session
      ? <WorkspaceMenu key={session.id} {...props} sessionId={session.id} workspace={session.cwd!} useResource={useResource<'student'>} />
      : <p>{t('menuNoSession')}</p>}</div>
  </div></main>
}

function WorkspaceMenu(props: Base & Playback & { sessionId: StudentSessionId; workspace: string; useResource: UseStudentResource }) {
  const { sessionId, workspace, useResource, t } = props
  const view = useStudy(sessionId, true, t('menuUnavailable'), { tab: 'today', subject: 'math', offset: 0, status: 'all' }, useResource)
  const { data, learnerId, termId } = view
  if (!view.contextReady || !data?.study || !learnerId || !termId || data.interactiveLessons.error) {
    const loading = !view.value && !view.stale
    return <p role="status">{data?.interactiveLessons.error || t(loading ? 'menuLoading' : 'menuUnavailable')}</p>
  }
  const scope = JSON.stringify([workspace, learnerId, termId, new Date(data.serverNow).toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' })])
  const entries = learningMenu(data.interactiveLessons, data.study, learnerId, termId)
  const profile = data.study.profile
  const grade = profile.grade === 2 ? t('gradeTwo') : profile.grade === 1 ? t('gradeOne') : t('menuGrade').replace('{n}', String(profile.grade))
  return <><p className={css.profile}>{[profile.region, t(profile.schoolSystem), t('menuVolume').replace('{grade}', grade).replace('{term}', t(profile.term))].join(' · ')}</p>
    <LearningMenu key={scope} {...props} scope={scope} rows={entries} /></>
}

/** Open a retained classroom or component without writing academic evidence. */
export function LearningMenu({ scope, sessionId, rows, useStore, actions, openLesson, readMini, t }: Base & Playback & { scope: string; sessionId: StudentSessionId; rows: MenuEntry[] }) {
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
  return <div className={css.menu}><section className={css.plan}><header><div><h2>{t('prototypePlan')}</h2></div>
    {!!rows.length && <Button disabled={pending} aria-expanded={adjust} onClick={() => setAdjust(!adjust)}>{t(adjust ? 'menuDone' : 'menuAdjust')}</Button>}</header>
    {sharedSource && <p>{sharedSource}</p>}
    {order.length > 0 && <ol>{order.map((key, index) => { const item = rows.find(row => row.key === key)!; return <li key={key}><div className={css.row}><div><strong>{item.title}</strong><p>{kind(item)}{!sharedSource && item.source && ' · ' + item.source}{finished.includes(key) && ' · ' + t('menuFinished')}</p></div>
      {adjust && <div className={css.actions}>{index > 0 && <Button size="sm" disabled={pending} aria-label={t('menuUp') + ' · ' + item.title} onClick={() => move(index)}>{t('menuUp')}</Button>}<Button size="sm" disabled={pending} aria-label={t('menuRemove') + ' · ' + item.title} onClick={() => actions.order(scope, order.filter(id => id !== key))}>{t('menuRemove')}</Button></div>}</div></li> })}</ol>}
    {next ? <Button variant="primary" disabled={pending} onClick={() => void start(rows.find(row => row.key === next)!)}>{t(pending ? 'menuOpening' : finished.length ? 'menuContinue' : 'startToday')}</Button> : <p role="status">{t(!rows.length ? 'menuEmpty' : !order.length ? plan ? 'menuEmptyPlan' : 'menuNoMatch' : 'menuAllDone')}</p>}
  </section>
  {error && <p role="alert">{error}</p>}
  {adjust && !!rows.length && <section><h2>{t('menuAvailable')}</h2><div className={css.catalog}>{rows.map(item => <article key={item.key}>
    <p>{kind(item)}</p><h3>{item.title}</h3>{item.source && <p>{item.source}</p>}
    <div className={css.actions}><Button variant="outline" disabled={pending} aria-label={t('menuEnter') + ' · ' + item.title} onClick={() => void start(item)}>{t('menuEnter')}</Button>{!order.includes(item.key) && <Button disabled={pending} onClick={() => actions.order(scope, [...order, item.key])}>{t('menuAdd')}</Button>}</div>
  </article>)}</div></section>}
  <small>{t('menuPreview')}</small></div>
}
