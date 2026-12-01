/** Three throwaway workbench layouts on the existing session route, selected with ?variant=A|B|C. */
import { useEffect, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Dashboard } from '../dashboard.ts'
import type { DailyLearning } from '../learning/daily.ts'
import type { CurriculumSubject } from '../curriculum.ts'
import type { Translate } from './locales.ts'
import css from './sidebar-prototype.module.css'

type Variant = 'A' | 'B' | 'C'
type View = 'today' | 'practice' | 'lessons' | 'profile'
type Stage = 'ready' | 'learning' | 'paused' | 'finished'
const variants: Variant[] = ['A', 'B', 'C']
const names = { A: 'prototypeA', B: 'prototypeB', C: 'prototypeC' } as const
const views = { today: 'learningEntry', practice: 'parentPractice', lessons: 'lessonHistory', profile: 'parentProfile' } as const
const stages = { ready: 'prototypeReady', learning: 'learningNow', paused: 'prototypePaused', finished: 'prototypeFinished' } as const
const subjects: CurriculumSubject[] = ['chinese', 'math', 'english']
const lessons = {
  chinese: { name: 'prototypeChineseLearning', topic: 'prototypeChineseTopic', prompt: 'prototypeChinesePrompt' },
  math: { name: 'prototypeMathLearning', topic: 'prototypeMathTopic', prompt: 'prototypeMathPrompt' },
  english: { name: 'prototypeEnglishLearning', topic: 'prototypeEnglishTopic', prompt: 'prototypeEnglishPrompt' },
} as const
type Learning = { stage: Stage; answer: string; submitted: boolean }

interface Props { data: Dashboard | undefined; daily: DailyLearning | undefined; t: Translate; visible: boolean; failed: boolean }
interface LayoutProps extends Props {
  subject: CurriculumSubject; selectSubject: (subject: CurriculumSubject) => void; learning: Record<CurriculumSubject, Learning>
  nextSubject: CurriculumSubject | undefined; followPlan: () => void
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
  const [subject, setSubject] = useState<CurriculumSubject>(props.data?.study?.task?.subject ?? 'chinese')
  const [learning, setLearning] = useState<Record<CurriculumSubject, Learning>>({
    chinese: { stage: 'ready', answer: '', submitted: false },
    math: { stage: 'ready', answer: '', submitted: false },
    english: { stage: 'ready', answer: '', submitted: false },
  })
  const { stage, answer, submitted } = learning[subject]
  const nextSubject = subjects.find(item => learning[item].stage !== 'finished')
  function updateLearning(change: Partial<Learning>) { setLearning(current => ({ ...current, [subject]: { ...current[subject], ...change } })) }
  function selectSubject(next: CurriculumSubject, start = false) {
    setLearning(current => ({ ...current,
      [subject]: { ...current[subject], stage: current[subject].stage === 'learning' && next !== subject ? 'paused' : current[subject].stage },
      ...(start ? { [next]: { ...current[next], stage: 'learning' as const } } : {}),
    }))
    setSubject(next)
    select('today')
  }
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
  const shared: LayoutProps = { ...props, view, select, subject, learning, selectSubject, nextSubject, followPlan: () => { if (nextSubject) selectSubject(nextSubject, true) }, stage, setStage: value => updateLearning({ stage: value }), answer, setAnswer: value => updateLearning({ answer: value, submitted: false }), submitted, submit: () => updateLearning({ submitted: true }) }
  return <>
    <main className={css.prototype} data-prototype-variant={variant} aria-label={props.t('prototypeTitle')}>
      {variant === 'A' ? <VariantA {...shared} /> : variant === 'B' ? <VariantB {...shared} /> : <VariantC {...shared} />}
    </main>
    {props.visible && <aside className={css.switcher} aria-label={props.t('prototypeSwitch')}>
      <Button size="sm" onClick={() => cycle(-1)} aria-label={props.t('prototypePrevious')}>←</Button>
      <div aria-live="polite"><strong>{variant} · {props.t(names[variant])}</strong><small>{props.t(subject)} · {props.t(views[view])} · {props.t(stages[stage])} · {props.t('prototypeOnly')}</small></div>
      <Button size="sm" onClick={() => cycle(1)} aria-label={props.t('prototypeNext')}>→</Button>
    </aside>}
  </>
}

function Identity({ data, daily, t }: Props) {
  return <header className={css.identity}><div><p className={css.eyebrow}>{t('title')}</p><h2>{data?.study?.profile.nickname ?? t('prototypeLearner')}</h2></div><span className={css.muted}>{daily?.day}</span></header>
}

function Navigation({ view, select, t }: Pick<LayoutProps, 'view' | 'select' | 't'>) {
  const items: View[] = ['practice', 'lessons', 'profile']
  return <nav className={css.navigation} aria-label={t('prototypeNavigation')}>{items.map(item => <Button key={item} size="sm" aria-current={view === item ? 'page' : undefined} onClick={() => select(item)}>{t(views[item])}</Button>)}</nav>
}

// Subjects without a current question use clearly labelled, in-memory demo lessons.
function subjectLesson({ data, t }: Props, subject: CurriculumSubject) {
  const task = data?.study?.task
  return task?.subject === subject ? task : { topic: t(lessons[subject].topic), prompt: t(lessons[subject].prompt) }
}

// shortcut: the demo plan has one lesson per subject; use DailyLearning tasks for the chosen production layout.
function LearningPlan(props: LayoutProps) {
  const { subject, selectSubject, learning, nextSubject, followPlan, t } = props
  const completed = subjects.filter(item => learning[item].stage === 'finished').length
  return <section className={css.subjects} aria-label={t('prototypePlan')}><div className={css.planHeading}><h3>{t('prototypePlan')}</h3><span className={css.muted} role="status">{t('prototypePlanProgress').replace('{done}', String(completed)).replace('{total}', String(subjects.length))}</span></div>
    <p className={css.muted}>{t('prototypePlanHelp')}</p>
    <nav className={css.subjectNav} aria-label={t('prototypeChooseSubject')}>{subjects.map((item, index) => <Button key={item} className={css.subjectButton} aria-label={t(item)} aria-describedby={`prototype-status-${item}`} aria-pressed={subject === item} onClick={() => selectSubject(item)}>
      <strong><span className={css.subjectNumber}>{index + 1}</span>{t(item)}</strong><span className={css.subjectTopic}>{subjectLesson(props, item).topic}</span><small id={`prototype-status-${item}`}>{t(stages[learning[item].stage])}</small>
    </Button>)}</nav>
    <Button variant="primary" disabled={!nextSubject} onClick={followPlan}>{t(nextSubject ? 'prototypeFollowPlan' : 'prototypePlanComplete')}</Button>
  </section>
}

function VariantA(props: LayoutProps) {
  const { view, select, t } = props
  return <div className={css.roleLayout}>
    <Identity {...props} />
    <nav className={css.roles} aria-label={t('prototypeAudience')}>
      <Button aria-pressed={view === 'today'} onClick={() => select('today')}>{t('prototypeMyLearning')}</Button>
      <Button aria-pressed={view !== 'today'} onClick={() => select('profile')}>{t('prototypeParent')}</Button>
    </nav>
    {view === 'today' ? <><LearningPlan {...props} /><Task {...props} /></> : <><Navigation {...props} /><Content {...props} /></>}
    <p className={css.footnote}>{t(view === 'today' ? 'prototypeLearnerHelp' : 'prototypeParentHelp')}</p>
  </div>
}

function VariantB(props: LayoutProps) {
  const { view, select, t } = props
  return <div className={css.focusLayout}>
    <header className={css.focusHeader}><p className={css.eyebrow}>{t('prototypeFocus')}</p><h2>{t('prototypeNextStep')}</h2><p className={css.muted}>{props.data?.study?.profile.nickname} · {props.daily?.day}</p></header>
    <LearningPlan {...props} />
    <Task {...props} />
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
      <aside className={css.directory}><LearningPlan {...props} /><p className={css.eyebrow}>{t('prototypeParent')}</p><Navigation {...props} /></aside>
      <div className={css.directoryContent}>{view === 'today' ? <Task {...props} /> : <><header className={css.pageHeading}><h2>{t(views[view])}</h2></header><Content {...props} /></>}</div>
    </div>
  </div>
}

function Task(props: LayoutProps) {
  const { subject, t, stage, setStage, answer, setAnswer, submitted, submit, nextSubject, followPlan } = props
  const task = subjectLesson(props, subject)
  return <section className={css.task} aria-label={t('prototypeCurrent')}>
    <div className={css.taskMeta}><h2>{t(lessons[subject].name)}</h2><span className={css.badge} role="status">{t(stages[stage])}</span></div>
    <h3>{task.topic}</h3>
    <p className={css.eyebrow}>{t('prototypeDemoLesson')}</p>
    <p className={css.muted}>{t(stage === 'finished' ? nextSubject ? 'prototypeFinishedHelp' : 'prototypeAllFinishedHelp' : stage === 'paused' ? 'prototypePausedHelp' : 'prototypeTaskHelp')}</p>
    {stage === 'learning' && <form className={css.answer} onSubmit={event => { event.preventDefault(); submit() }}>
      <p className={css.prompt}>{task.prompt}</p>
      <label>{t('prototypeAnswer')}<textarea value={answer} onChange={event => setAnswer(event.target.value)} rows={3} /></label>
      <Button variant="primary" type="submit" disabled={!answer.trim()}>{t('prototypeSubmit')}</Button>
      {submitted && <p role="status">{t('prototypeSubmitted')}</p>}
    </form>}
    <div className={css.taskActions}>
      {stage === 'finished' ? nextSubject && <Button variant="primary" onClick={followPlan}>{t('prototypeNextPlanned').replace('{subject}', t(nextSubject))}</Button> : stage !== 'learning' && <Button variant="outline" onClick={() => setStage('learning')}>{t('resumeLearning')}</Button>}
      {stage === 'learning' && <Button variant="outline" onClick={() => setStage('paused')}>{t('pauseLearning')}</Button>}
      {stage !== 'finished' && <Button onClick={() => setStage('finished')}>{t('prototypeFinishSubject')}</Button>}
    </div>
  </section>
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
