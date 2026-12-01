/** Three throwaway workbench layouts on the existing session route, selected with ?variant=A|B|C. */
import { useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Dashboard } from '../dashboard.ts'
import type { DailyLearning } from '../learning/daily.ts'
import type { Translate } from './locales.ts'
import css from './sidebar-prototype.module.css'

type Variant = 'A' | 'B' | 'C'
type View = 'today' | 'practice' | 'lessons' | 'profile'
type Stage = 'ready' | 'learning' | 'paused' | 'finished'
const variants: Variant[] = ['A', 'B', 'C']
const names = { A: 'prototypeA', B: 'prototypeB', C: 'prototypeC' } as const
const views = { today: 'learningEntry', practice: 'parentPractice', lessons: 'lessonHistory', profile: 'parentProfile' } as const
const stages = { ready: 'prototypeReady', learning: 'learningNow', paused: 'prototypePaused', finished: 'prototypeFinished' } as const

interface Props { data: Dashboard | undefined; daily: DailyLearning | undefined; t: Translate; visible: boolean; failed: boolean }
interface LayoutProps extends Props {
  view: View; select: (view: View) => void; stage: Stage; setStage: (stage: Stage) => void
  answer: string; setAnswer: (answer: string) => void; submitted: boolean; submit: () => void
}

/** Render read-only data with in-memory learning actions; no mutation callback enters this prototype. */
export function SidebarPrototype(props: Props) {
  const [variant, setVariant] = useState<Variant>(() => {
    const value = new URLSearchParams(window.location.search).get('variant')
    return value === 'B' || value === 'C' ? value : 'A'
  })
  const [view, select] = useState<View>('today')
  const [stage, setStage] = useState<Stage>('ready')
  const [answer, setAnswer] = useState('')
  const [submitted, setSubmitted] = useState(false)
  function switchVariant(next: Variant) {
    const url = new URL(window.location.href)
    url.searchParams.set('variant', next)
    window.history.replaceState(window.history.state, '', url)
    setVariant(next)
  }
  function cycle(direction: number) { switchVariant(variants[(variants.indexOf(variant) + direction + variants.length) % variants.length]!) }
  useEffect(() => {
    if (!props.visible) return
    function keydown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="tablist"], [role="slider"], [role="menu"]')) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      cycle(event.key === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  }, [variant, props.visible])
  const shared = { ...props, view, select, stage, setStage, answer, setAnswer: (value: string) => { setAnswer(value); setSubmitted(false) }, submitted, submit: () => setSubmitted(true) }
  return <>
    <main className={css.prototype} data-prototype-variant={variant} aria-label={props.t('prototypeTitle')}>
      {variant === 'A' ? <VariantA {...shared} /> : variant === 'B' ? <VariantB {...shared} /> : <VariantC {...shared} />}
    </main>
    {props.visible && <aside className={css.switcher} aria-label={props.t('prototypeSwitch')}>
      <Button size="sm" onClick={() => cycle(-1)} aria-label={props.t('prototypePrevious')}>←</Button>
      <div aria-live="polite"><strong>{variant} · {props.t(names[variant])}</strong><small>{props.t(views[view])} · {props.t(stages[stage])} · {props.t('prototypeOnly')}</small></div>
      <Button size="sm" onClick={() => cycle(1)} aria-label={props.t('prototypeNext')}>→</Button>
    </aside>}
  </>
}

function Identity({ data, daily, t }: Props) {
  return <header className={css.identity}><div><p className={css.eyebrow}>{t('title')}</p><h2>{data?.study?.profile.nickname ?? t('prototypeLearner')}</h2></div><span className={css.muted}>{daily?.day}</span></header>
}

function Navigation({ view, select, t, includeToday = false }: Pick<LayoutProps, 'view' | 'select' | 't'> & { includeToday?: boolean }) {
  const items: View[] = includeToday ? ['today', 'practice', 'lessons', 'profile'] : ['practice', 'lessons', 'profile']
  return <nav className={css.navigation} aria-label={t('prototypeNavigation')}>{items.map(item => <Button key={item} size="sm" aria-current={view === item ? 'page' : undefined} onClick={() => select(item)}>{t(views[item])}</Button>)}</nav>
}

function VariantA(props: LayoutProps) {
  const { view, select, t } = props
  return <div className={css.roleLayout}>
    <Identity {...props} />
    <nav className={css.roles} aria-label={t('prototypeAudience')}>
      <Button aria-pressed={view === 'today'} onClick={() => select('today')}>{t('prototypeMyLearning')}</Button>
      <Button aria-pressed={view !== 'today'} onClick={() => select('profile')}>{t('prototypeParent')}</Button>
    </nav>
    {view === 'today' ? <><Task {...props} /><Plan {...props} /></> : <><Navigation {...props} /><Content {...props} /></>}
    <p className={css.footnote}>{t(view === 'today' ? 'prototypeLearnerHelp' : 'prototypeParentHelp')}</p>
  </div>
}

function VariantB(props: LayoutProps) {
  const { view, select, t } = props
  return <div className={css.focusLayout}>
    <header className={css.focusHeader}><p className={css.eyebrow}>{t('prototypeFocus')}</p><h2>{t('prototypeNextStep')}</h2><p className={css.muted}>{props.data?.study?.profile.nickname} · {props.daily?.day}</p></header>
    <Task {...props} />
    <Plan {...props} />
    <div className={css.disclosures}><h3>{t('prototypeAfterLearning')}</h3>{(['practice', 'lessons', 'profile'] as const).map(item => <div key={item} className={css.disclosure}>
      <Button className={css.disclosureButton} aria-expanded={view === item} onClick={() => select(view === item ? 'today' : item)}>{t(views[item])}<span aria-hidden="true">{view === item ? '−' : '+'}</span></Button>
      {view === item && <Content {...props} />}
    </div>)}</div>
  </div>
}

function VariantC(props: LayoutProps) {
  const { view, t } = props
  return <div className={css.directoryLayout}>
    <Identity {...props} />
    <div className={css.directoryBody}>
      <aside className={css.directory}><p className={css.eyebrow}>{t('prototypeDirectory')}</p><Navigation {...props} includeToday /><p className={css.footnote}>{t('prototypeDirectoryHelp')}</p></aside>
      <div className={css.directoryContent}><header className={css.pageHeading}><p className={css.eyebrow}>{t(view === 'today' ? 'prototypeMyLearning' : 'prototypeParent')}</p><h2>{t(views[view])}</h2></header>{view === 'today' ? <><Task {...props} /><Plan {...props} /></> : <Content {...props} />}</div>
    </div>
  </div>
}

function Task({ data, daily, t, stage, setStage, answer, setAnswer, submitted, submit, failed }: LayoutProps) {
  const task = data?.study?.task
  const current = daily?.tasks.find(item => item.task.id === daily.currentTaskId)
  const next = daily?.nextAction ?? daily?.recommended[0]?.nextAction
  const subject = data?.study?.active?.subject ?? current?.task.subject ?? next?.subject
  const title = task?.topic ?? current?.title ?? next?.title
  return <section className={css.task} aria-label={t('prototypeCurrent')}>
    <div className={css.taskMeta}><span>{subject ? t(subject) : t('learningEntry')}</span><span className={css.badge} role="status">{t(stages[stage])}</span></div>
    <h2>{title ?? t(failed ? 'staleData' : 'prototypeNoTask')}</h2>
    <p className={css.muted}>{t(stage === 'finished' ? 'prototypeFinishedHelp' : stage === 'paused' ? 'prototypePausedHelp' : 'prototypeTaskHelp')}</p>
    {stage === 'learning' && task ? <form className={css.answer} onSubmit={event => { event.preventDefault(); submit() }}>
      <p className={css.prompt}>{task.prompt}</p>
      <label>{t('prototypeAnswer')}<textarea value={answer} onChange={event => setAnswer(event.target.value)} rows={3} /></label>
      <Button variant="primary" type="submit" disabled={!answer.trim()}>{t('prototypeSubmit')}</Button>
      {submitted && <p role="status">{t('prototypeSubmitted')}</p>}
    </form> : stage === 'learning' ? <p role="status">{t('prototypeContinueHelp')}</p> : null}
    <div className={css.taskActions}>
      {stage !== 'learning' && <Button variant="primary" disabled={!title} onClick={() => setStage('learning')}>{t(stage === 'finished' ? 'learnMore' : 'resumeLearning')}</Button>}
      {stage === 'learning' && <Button variant="outline" onClick={() => setStage('paused')}>{t('pauseLearning')}</Button>}
      {stage !== 'finished' && <Button onClick={() => setStage('finished')}>{t('finishToday')}</Button>}
    </div>
  </section>
}

function Plan({ daily, t }: Props) {
  const currentBlock = daily?.tasks.find(item => item.task.id === daily.currentTaskId)?.task.activity?.blockId
  const items = (daily?.recommended ?? []).filter(item => !currentBlock || item.task.activity?.blockId !== currentBlock)
  return <section className={css.plan}><h3>{t('prototypePlan')}</h3>{items.length ? <ol>{items.slice(0, 3).map(item => <li key={item.task.id}><span className={css.muted}>{t(item.task.subject)}</span><span>{item.nextAction.title}</span></li>)}</ol> : <p className={css.muted}>{t('prototypePlanEmpty')}</p>}</section>
}

function Content({ data, daily, view, t }: LayoutProps) {
  const study = data?.study
  if (!study) return <p className={css.muted}>{t('prototypeNoRecords')}</p>
  if (view === 'practice') return <section className={css.content}>
    <h3>{t('prototypePracticeTitle')}</h3><p className={css.muted}>{t('prototypePracticeHelp')}</p>
    <div className={css.stats}><div><strong>{study.pendingCount}</strong><span>{t('prototypePending')}</span></div><div><strong>{study.dueCount}</strong><span>{t('prototypeDue')}</span></div></div>
    <h3>{t('prototypeRecent')}</h3>{study.recentAttempts.length ? study.recentAttempts.slice(0, 4).map(item => <article className={css.row} key={item.id}><h4>{item.topic}</h4><p>{item.response}</p><span className={css.muted}>{item.result === 'unassessed' ? t('assessmentPending') : t(item.result)}</span></article>) : <p className={css.muted}>{t('prototypeNoRecords')}</p>}
  </section>
  if (view === 'lessons') return <section className={css.content}><h3>{t('lessonHistory')}</h3><p className={css.muted}>{t('prototypeLessonsHelp')}</p>
    {data?.interactiveLessons.lessons.length ? data.interactiveLessons.lessons.slice(0, 5).map(item => <article className={css.row} key={item.id}><h4>{item.title}</h4>{item.subject && <p className={css.muted}>{t(item.subject)}</p>}</article>) : <p className={css.muted}>{t('prototypeNoLessons')}</p>}
  </section>
  return <section className={css.content}><h3>{t('prototypeProfileTitle')}</h3><dl className={css.facts}><div><dt>{t('prototypeLearner')}</dt><dd>{study.profile.nickname}</dd></div><div><dt>{t('grade')}</dt><dd>{study.profile.grade} · {t(study.profile.term)}</dd></div><div><dt>{t('prototypeSchoolYear')}</dt><dd>{study.profile.schoolYear}</dd></div></dl>
    <h3>{t('scopeSummaryTitle')}</h3>{daily?.confirmedScopes.length ? daily.confirmedScopes.map(item => <p key={`${item.subject}:${item.scope.id}`}><span className={css.muted}>{t(item.subject)} · </span>{item.scope.description}</p>) : <p className={css.muted}>{t('prototypeScopeEmpty')}</p>}
    <details className={css.details}><summary>{t('prototypeAdvanced')}</summary><p>{t('prototypeAdvancedHelp')}</p></details>
  </section>
}
