/** Three editable learning-plan layouts on the existing session route, selected with ?variant=A|B|C. */
import { useEffect, useState } from 'react'
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Dashboard } from '../dashboard.ts'
import type { DailyLearning } from '../learning/daily.ts'
import type { CurriculumSubject } from '../curriculum.ts'
import type { Translate } from './locales.ts'
import css from './sidebar-prototype.module.css'

type Variant = 'A' | 'B' | 'C'
type View = 'today' | 'practice' | 'lessons' | 'profile'
type Stage = 'ready' | 'learning' | 'paused' | 'finished' | 'skipped'
type Method = 'lesson' | 'questions'
const variants: Variant[] = ['A', 'B', 'C']
const names = { A: 'prototypeA', B: 'prototypeB', C: 'prototypeC' } as const
const views = { today: 'learningEntry', practice: 'parentPractice', lessons: 'lessonHistory', profile: 'parentProfile' } as const
const stages = { ready: 'prototypeReady', learning: 'learningNow', paused: 'prototypePaused', finished: 'prototypeFinished', skipped: 'prototypeSkipped' } as const
const methods = { lesson: 'prototypeLessonMethod', questions: 'prototypeQuestionMethod' } as const
const subjects: CurriculumSubject[] = ['chinese', 'math', 'english']
const lessons = {
  chinese: { name: 'prototypeChineseLearning', topic: 'prototypeChineseTopic', prompt: 'prototypeChinesePrompt', explanation: 'prototypeChineseExplanation' },
  math: { name: 'prototypeMathLearning', topic: 'prototypeMathTopic', prompt: 'prototypeMathPrompt', explanation: 'prototypeMathExplanation' },
  english: { name: 'prototypeEnglishLearning', topic: 'prototypeEnglishTopic', prompt: 'prototypeEnglishPrompt', explanation: 'prototypeEnglishExplanation' },
} as const
type PlanFields = { subject: CurriculumSubject; title: string; method: Method }
type PlanTask = PlanFields & { id: string; stage: Stage; step: number; answers: Record<Method, { text: string; submitted: boolean }> }
function freshLearning() { return { stage: 'ready' as const, step: 0, answers: { lesson: { text: '', submitted: false }, questions: { text: '', submitted: false } } } }
interface Props { data: Dashboard | undefined; daily: DailyLearning | undefined; t: Translate; visible: boolean; failed: boolean }
interface LayoutProps extends Props {
  tasks: PlanTask[]; active: PlanTask | undefined; next: PlanTask | undefined
  selectTask: (id: string, start?: boolean) => void; update: (id: string, change: Partial<PlanTask>) => void
  move: (id: string, direction: number) => void; remove: (id: string) => void; followPlan: () => void
  editor: { id?: string; fields: PlanFields } | undefined; edit: (task?: PlanTask) => void; closeEditor: () => void; changeFields: (fields: PlanFields) => void; save: (fields: PlanFields) => void
  view: View; select: (view: View) => void
}

/** Render read-only records with in-memory plan and learning actions; no business mutations enter this prototype. */
export function SidebarPrototype(props: Props) {
  const [variant, setVariant] = useState<Variant>(() => {
    const value = new URLSearchParams(window.location.search).get('variant')
    return value === 'B' || value === 'C' ? value : 'A'
  })
  const [view, select] = useState<View>('today')
  // shortcut: sample plans and teaching content stay in memory; connect validated plan actions after layout selection.
  const [tasks, setTasks] = useState<PlanTask[]>(() => subjects.map(subject => ({ id: subject, subject, title: props.t(lessons[subject].topic), method: subject === 'math' ? 'questions' : 'lesson', ...freshLearning() })))
  const [selectedId, setSelectedId] = useState('chinese')
  const [editor, setEditor] = useState<LayoutProps['editor']>()
  const active = tasks.find(task => task.id === selectedId) ?? tasks[0]
  const next = tasks.find(task => task.stage !== 'finished' && task.stage !== 'skipped')
  function update(id: string, change: Partial<PlanTask>) {
    setTasks(current => current.map(task => task.id === id ? { ...task, ...change,
      ...(!change.stage && change.method && change.method !== task.method && task.stage === 'learning' ? { stage: 'paused' as const } : {}),
    } : task))
  }
  function selectTask(id: string, start = false) {
    setTasks(current => current.map(task => task.id === id && start ? { ...task, stage: 'learning' } : task.id !== id && task.stage === 'learning' ? { ...task, stage: 'paused' } : task))
    setSelectedId(id)
    select('today')
  }
  function move(id: string, direction: number) {
    setTasks(current => {
      const index = current.findIndex(task => task.id === id), destination = index + direction
      if (index < 0 || destination < 0 || destination >= current.length) return current
      const reordered = [...current]
      const [task] = reordered.splice(index, 1)
      reordered.splice(destination, 0, task!)
      return reordered
    })
  }
  function save(fields: PlanFields) {
    if (editor?.id) {
      const original = tasks.find(task => task.id === editor.id)!
      update(original.id, { ...(original.title !== fields.title || original.subject !== fields.subject ? freshLearning() : {}), ...fields })
    } else {
      const id = crypto.randomUUID()
      setTasks(current => [...current.map(task => task.stage === 'learning' ? { ...task, stage: 'paused' as const } : task), { id, ...fields, ...freshLearning() }])
      setSelectedId(id)
    }
    setEditor(undefined)
  }
  function switchVariant(nextVariant: Variant) {
    const url = new URL(window.location.href)
    url.searchParams.set('variant', nextVariant)
    window.history.replaceState(window.history.state, '', url)
    setVariant(nextVariant)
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
  const shared: LayoutProps = { ...props, tasks, active, next, selectTask, update, move,
    remove: id => { setTasks(current => current.filter(task => task.id !== id)); setEditor(current => current?.id === id ? undefined : current) },
    followPlan: () => { if (next) selectTask(next.id, true) }, editor,
    edit: task => setEditor(task ? { id: task.id, fields: { subject: task.subject, title: task.title, method: task.method } } : { fields: { subject: active?.subject ?? 'chinese', title: '', method: active?.method ?? 'lesson' } }),
    closeEditor: () => setEditor(undefined), changeFields: fields => setEditor(current => current ? { ...current, fields } : current), save, view, select,
  }
  return <>
    <main className={css.prototype} data-prototype-variant={variant} aria-label={props.t('prototypeTitle')}>
      {variant === 'A' ? <VariantA {...shared} /> : variant === 'B' ? <VariantB {...shared} /> : <VariantC {...shared} />}
    </main>
    {props.visible && <aside className={css.switcher} aria-label={props.t('prototypeSwitch')}>
      <Button size="sm" onClick={() => cycle(-1)} aria-label={props.t('prototypePrevious')}>←</Button>
      <div aria-live="polite"><strong>{variant} · {props.t(names[variant])}</strong><small>{active && `${props.t(active.subject)} · ${props.t(methods[active.method])} · ${props.t(stages[active.stage])} · `}{props.t('prototypeOnly')}</small></div>
      <Button size="sm" onClick={() => cycle(1)} aria-label={props.t('prototypeNext')}>→</Button>
    </aside>}
  </>
}

function Identity({ data, daily, t }: Props) {
  return <header className={css.identity}><p>{data?.study?.profile.nickname ?? t('prototypeLearner')}</p><span className={css.muted}>{daily?.day}</span></header>
}

function Navigation({ view, select, t }: Pick<LayoutProps, 'view' | 'select' | 't'>) {
  const items: View[] = ['practice', 'lessons', 'profile']
  return <nav className={css.navigation} aria-label={t('prototypeNavigation')}>{items.map(item => <Button key={item} size="sm" aria-current={view === item ? 'page' : undefined} onClick={() => select(view === item ? 'today' : item)}>{t(views[item])}</Button>)}</nav>
}

function MethodChoice({ value, onChange, t }: { value: Method; onChange: (method: Method) => void; t: Translate }) {
  return <fieldset className={css.methodChoice}><legend>{t('prototypeMethod')}</legend>{(['lesson', 'questions'] as const).map(method => <label key={method} data-selected={value === method}>
    <input type="radio" name="prototype-method" value={method} checked={value === method} onChange={() => onChange(method)} /><span><strong>{t(methods[method])}</strong><small>{t(method === 'lesson' ? 'prototypeLessonHelp' : 'prototypeQuestionHelp')}</small></span>
  </label>)}</fieldset>
}

function PlanEditor({ editor, save, closeEditor, changeFields: setFields, t }: LayoutProps) {
  const fields = editor!.fields
  return <form className={css.editor} aria-label={t(editor?.id ? 'prototypeEditTask' : 'prototypeAddTask')} onSubmit={event => { event.preventDefault(); if (fields.title.trim()) save({ ...fields, title: fields.title.trim() }) }}>
    <h3>{t(editor?.id ? 'prototypeEditTask' : 'prototypeAddTask')}</h3>
    <label>{t('subject')}<select value={fields.subject} onChange={event => setFields({ ...fields, subject: subjects.find(subject => subject === event.target.value)! })}>{subjects.map(subject => <option key={subject} value={subject}>{t(subject)}</option>)}</select></label>
    <label>{t('prototypeTaskTitle')}<Input autoFocus required value={fields.title} placeholder={t('prototypeTitlePlaceholder')} onChange={event => setFields({ ...fields, title: event.target.value })} /></label>
    <MethodChoice t={t} value={fields.method} onChange={method => setFields({ ...fields, method })} />
    {editor?.id && <p className={css.muted}>{t('prototypeEditHelp')}</p>}
    <div className={css.taskActions}><Button variant="primary" type="submit" disabled={!fields.title.trim()}>{t('prototypeSaveTask')}</Button><Button onClick={closeEditor}>{t('prototypeCancel')}</Button></div>
  </form>
}

function LearningPlan(props: LayoutProps & { grouped?: boolean }) {
  const { tasks, active, next, selectTask, update, move, remove, followPlan, editor, edit, t, grouped } = props
  const completed = tasks.filter(task => task.stage === 'finished').length
  const groups = grouped ? subjects.map(subject => ({ subject, tasks: tasks.filter(task => task.subject === subject) })) : [{ subject: undefined, tasks }]
  return <section className={css.plan} aria-label={t('prototypePlan')}>
    <header className={css.planHeading}><div><h2>{t('prototypePlan')}</h2><p className={css.muted} role="status">{t('prototypePlanProgress').replace('{done}', String(completed)).replace('{total}', String(tasks.length))}</p></div><Button variant="outline" size="sm" onClick={() => edit()}>{t('prototypeAddTask')}</Button></header>
    <p className={css.muted}>{t('prototypePlanHelp')}</p>
    {editor && <PlanEditor key={editor.id ?? 'new'} {...props} />}
    <div className={css.planGroups}>{groups.map(group => <div key={group.subject ?? 'all'} className={css.planGroup}>
      {group.subject && <h3>{t(group.subject)} <span className={css.muted}>{group.tasks.length}</span></h3>}
      <ol className={css.planList}>{group.tasks.map(task => {
        const index = tasks.indexOf(task)
        return <li key={task.id} className={css.planRow} data-selected={active?.id === task.id}>
          <div className={css.planRowHeading}><span className={css.order}>{index + 1}</span><Button className={css.taskTitle} aria-pressed={active?.id === task.id} onClick={() => selectTask(task.id)}>{task.title}</Button><span className={css.badge}>{t(task.subject)}</span></div>
          <div className={css.planRowMeta}><label>{t('prototypeMethod')}<select aria-label={`${t('prototypeMethod')} · ${task.title}`} value={task.method} onChange={event => update(task.id, { method: event.target.value === 'questions' ? 'questions' : 'lesson' })}><option value="lesson">{t('prototypeLessonMethod')}</option><option value="questions">{t('prototypeQuestionMethod')}</option></select></label><span className={css.muted}>{t(stages[task.stage])}</span></div>
          <div className={css.rowActions}>
            <Button size="sm" onClick={() => edit(task)}>{t('prototypeEditTask')}</Button>
            <Button size="sm" disabled={index === 0} onClick={() => move(task.id, -1)}>{t('prototypeMoveUp')}</Button>
            <Button size="sm" disabled={index === tasks.length - 1} onClick={() => move(task.id, 1)}>{t('prototypeMoveDown')}</Button>
            {task.stage !== 'finished' && <Button size="sm" onClick={() => update(task.id, { stage: task.stage === 'skipped' ? 'ready' : 'skipped' })}>{t(task.stage === 'skipped' ? 'prototypeRestoreTask' : 'prototypeSkipTask')}</Button>}
            <Button size="sm" onClick={() => remove(task.id)}>{t('prototypeRemoveTask')}</Button>
          </div>
        </li>
      })}</ol>
    </div>)}</div>
    {!tasks.length && <p className={css.empty}>{t('prototypeEmptyPlan')}</p>}
    <Button variant="primary" disabled={!next} onClick={followPlan}>{t(next ? 'prototypeFollowPlan' : tasks.length && completed === tasks.length ? 'prototypePlanComplete' : 'prototypeNoNext')}</Button>
    {next && <p className={css.muted}>{t('prototypeNextPlanned').replace('{task}', `${t(next.subject)} · ${next.title}`)}</p>}
  </section>
}

function VariantA(props: LayoutProps) {
  return <div className={css.roleLayout}><Identity {...props} /><LearningPlan {...props} /><Task {...props} /><Navigation {...props} />{props.view !== 'today' && <Content {...props} />}</div>
}

function VariantB(props: LayoutProps) {
  return <div className={css.focusLayout}><Identity {...props} /><LearningPlan {...props} grouped /><Task {...props} /><details className={css.details}><summary>{props.t('prototypeParent')}</summary><Navigation {...props} />{props.view !== 'today' && <Content {...props} />}</details></div>
}

function VariantC(props: LayoutProps) {
  return <div className={css.directoryLayout}><Identity {...props} /><div className={css.directoryBody}><LearningPlan {...props} /><div className={css.directoryContent}><Task {...props} /><Navigation {...props} />{props.view !== 'today' && <Content {...props} />}</div></div></div>
}

function Task({ active: task, next, selectTask, update, followPlan, t }: LayoutProps) {
  if (!task) return null
  const response = task.answers[task.method]
  const lesson = lessons[task.subject]
  const isLesson = task.method === 'lesson'
  return <section className={css.task} aria-label={t('prototypeCurrent')}>
    <div className={css.taskMeta}><h2>{t(lesson.name)}</h2><span className={css.badge}>{t(stages[task.stage])}</span></div>
    <h3>{task.title}</h3><p>{t(methods[task.method])}</p>
    <p className={css.muted}>{t(isLesson ? 'prototypeLessonHelp' : 'prototypeQuestionHelp')}</p>
    <p className={css.footnote}>{t('prototypeDemoLesson')}</p>
    {task.stage === 'learning' && <>
      {isLesson && <><ol className={css.lessonSteps}>{(['prototypeExplain', 'prototypeTry', 'prototypeReview'] as const).map((key, index) => <li key={key} aria-current={task.step === index ? 'step' : undefined}>{t(key)}</li>)}</ol>
        {task.step === 0 && <div className={css.lessonContent}><h3>{t('prototypeExplain')}</h3><p>{t(lesson.explanation)}</p><Button variant="outline" onClick={() => update(task.id, { step: 1 })}>{t('prototypeTry')}</Button></div>}
        {task.step === 2 && <div className={css.lessonContent}><h3>{t('prototypeReview')}</h3><p>{t(lesson.explanation)}</p><Button onClick={() => update(task.id, { step: 1 })}>{t('prototypeBackToQuestion')}</Button></div>}
      </>}
      {(!isLesson || task.step === 1) && <form className={css.answer} onSubmit={event => { event.preventDefault(); update(task.id, { answers: { ...task.answers, [task.method]: { ...response, submitted: true } } }) }}>
        <h3>{t(isLesson ? 'prototypeTry' : 'prototypeQuestionPreview')}</h3><p className={css.prompt}>{t(lesson.prompt)}</p>
        <label>{t('prototypeAnswer')}<textarea value={response.text} onChange={event => update(task.id, { answers: { ...task.answers, [task.method]: { text: event.target.value, submitted: false } } })} rows={3} /></label>
        <Button variant="primary" type="submit" disabled={!response.text.trim()}>{t('prototypeSubmit')}</Button>
        {response.submitted && <p role="status">{t('prototypeSubmitted')}</p>}
        {isLesson && <Button variant="outline" onClick={() => update(task.id, { step: 2 })}>{t('prototypeReview')}</Button>}
      </form>}
    </>}
    <div className={css.taskActions}>
      {task.stage === 'finished' ? next && <Button variant="primary" onClick={followPlan}>{t('prototypeContinuePlan')}</Button> : <>
        {task.stage !== 'learning' ? <Button variant="primary" onClick={() => selectTask(task.id, true)}>{t(task.stage === 'paused' ? 'resumeLearning' : isLesson ? 'prototypeStartLesson' : 'prototypeGenerateQuestions')}</Button> : <Button variant="outline" onClick={() => update(task.id, { stage: 'paused' })}>{t('pauseLearning')}</Button>}
        {task.stage === 'learning' && <Button onClick={() => update(task.id, { stage: 'finished' })}>{t('prototypeFinishSubject')}</Button>}
      </>}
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
