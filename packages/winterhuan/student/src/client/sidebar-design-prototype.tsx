/** Three development-only sidebar layouts via ?variant=A/B/C; synthetic progress stays in memory. */
import { useEffect, useState } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { Translate } from './locales.ts'
import css from './sidebar-design-prototype.module.css'

const variants = ['A', 'B', 'C'] as const
type Variant = typeof variants[number]
type Stage = 'ready' | 'learning' | 'paused' | 'done' | 'blocked' | 'empty'
const tasks = [
  { titleKey: 'designArrays', detailKey: 'designArraysDetail' },
  { titleKey: 'designRotate', detailKey: 'designRotateDetail' },
] as const
type LearningProps = { t: Translate; stage: Stage; current: number; setStage: (stage: Stage) => void; complete: () => void }

/** Compare child-first layouts in DSH without opening classrooms or writing learning records. */
export function SidebarDesignPrototype({ t, visible }: { t: Translate } & Pick<PropsRuntime<'student.desk'>, 'visible'>) {
  const [variant, setVariant] = useState<Variant>(() => {
    const value = new URLSearchParams(window.location.search).get('variant')
    return variants.find(item => item === value) ?? 'A'
  })
  const [stage, setStage] = useState<Stage>('ready')
  const [current, setCurrent] = useState(0)
  const [parent, setParent] = useState(false)
  const [tab, setTab] = useState<'learn' | 'plan'>('learn')
  const title = t(variant === 'A' ? 'designFocus' : variant === 'B' ? 'designRoute' : 'designSeparate')
  function choose(next: Variant) {
    const url = new URL(window.location.href)
    url.searchParams.set('variant', next)
    window.history.replaceState(window.history.state, '', url)
    setVariant(next)
  }
  function cycle(delta: number) { choose(variants[(variants.indexOf(variant) + delta + variants.length) % variants.length]!) }
  useEffect(() => {
    if (!visible) return
    function key(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="tablist"]'))) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      cycle(event.key === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [variant, visible])
  const learning = { t, stage, current, setStage, complete: () => {
    if (current + 1 === tasks.length) setStage('done')
    else { setCurrent(current + 1); setStage('ready') }
  } }
  return <section className={css.root} aria-label={t('designTitle')} hidden={!visible}>
    <header className={css.header}><div><p>{t('designSubject')}</p><h2>{t('designTitle')}</h2></div>{stage !== 'empty' && stage !== 'blocked' && <span className={css.count}>{t('designCount').replace('{done}', String(stage === 'done' ? tasks.length : current)).replace('{total}', String(tasks.length))}</span>}</header>
    {stage === 'blocked' || stage === 'empty' ? <section className={css.empty} role="status">
      <h3>{t(stage === 'blocked' ? 'designBlocked' : 'designEmpty')}</h3><p>{t(stage === 'blocked' ? 'designBlockedHelp' : 'designEmptyHelp')}</p>
      <Button variant="outline" onClick={() => setParent(true)}>{t('designAskParent')}</Button>
    </section> : stage === 'done' ? <section className={css.done} role="status">
      <span className={css.completeMark} aria-hidden="true">✓</span><h3>{t('designDone')}</h3><p>{t('designDoneHelp')}</p>
      <ul>{tasks.map(task => <li key={task.titleKey}>{t(task.titleKey)}</li>)}</ul>
    </section> : variant === 'A' ? <VariantA {...learning} /> : variant === 'B' ? <VariantB {...learning} /> : <>
      <SegmentedControl id="sidebar-design-sections" label={t('designTitle')} value={tab} onChange={setTab} options={[{ value: 'learn', label: t('designLearnTab') }, { value: 'plan', label: t('designPlanTab') }]} />
      <div role="tabpanel" id={`sidebar-design-sections-${tab}-panel`} aria-labelledby={`sidebar-design-sections-${tab}`}>
        {tab === 'learn' ? <VariantC {...learning} /> : <section className={css.overview}><p>{t('designEnding')}</p><TaskList t={t} current={current} /><Button variant="outline" onClick={() => setTab('learn')}>{t('designBackLearning')}</Button></section>}
      </div>
    </>}
    <details className={css.parent} open={parent} onToggle={event => setParent(event.currentTarget.open)}>
      <summary>{t('designParent')}</summary>
      <div className={css.parentBody}>
        <h3>{t('designScope')}</h3><p>{t('designSource')}</p>
        {stage === 'blocked' && <p role="alert">{t('designParentBlocked')}</p>}
        <details><summary>{t('menuBasis')}</summary><p>{t('menuSchoolReason')}</p></details>
        <details><summary>{t('menuAdjust')}</summary><p>{t('designAdjustment')}</p>{stage !== 'empty' && <TaskList t={t} current={stage === 'done' ? tasks.length : current} />}</details>
        <details><summary>{t('menuLearningProgress')}</summary><p>{t('designEvidence')}</p></details>
      </div>
    </details>
    <div className={css.switcher} role="group" aria-label={t('designSwitcher')}>
      <div className={css.switcherRow}><Button aria-label={t('designPrevious')} onClick={() => cycle(-1)}>←</Button><strong aria-live="polite">{variant} · {title}</strong><Button aria-label={t('designNext')} onClick={() => cycle(1)}>→</Button></div>
      <label>{t('designState')}<select value={stage} onChange={event => { setStage(event.target.value as Stage); setCurrent(0) }}>
        {([['ready', 'designReady'], ['learning', 'learningNow'], ['paused', 'roundPaused'], ['done', 'menuFinished'], ['blocked', 'designNeedsParent'], ['empty', 'designNoPlan']] as const).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
      </select></label><small>{t('designPreview')}</small>
    </div>
  </section>
}

function VariantA(props: LearningProps) {
  const { t, current, stage } = props
  return <>
    <section className={css.focus}>
      <p className={css.eyebrow}>{t(stage === 'paused' ? 'designSaved' : 'designNow')}</p>
      <h3>{t(tasks[current]!.titleKey)}</h3><p>{t(tasks[current]!.detailKey)}</p>
      <Activity {...props} /><LearningActions {...props} />
    </section>
    <details className={css.upNext}><summary>{t('designTodayOverview')}</summary><TaskList t={t} current={current} /></details>
    <p className={css.ending}>{t('designEnding')}</p>
  </>
}

function VariantB(props: LearningProps) {
  const { t, current } = props
  return <section className={css.route}><p>{t('designRouteHelp')}</p><ol aria-label={t('designPlanTab')}>
    {tasks.map((task, index) => <li key={task.titleKey} aria-current={index === current ? 'step' : undefined} data-complete={index < current}>
      <span className={css.step} aria-hidden="true">{index < current ? '✓' : index + 1}</span>
      <div><p className={css.eyebrow}>{t(index < current ? 'menuFinished' : index === current ? 'designNow' : 'designLater')}</p><h3>{t(task.titleKey)}</h3>
        {index === current && <><p>{t(task.detailKey)}</p><Activity {...props} /><LearningActions {...props} /></>}
      </div>
    </li>)}
    <li><span className={css.step} aria-hidden="true">✓</span><p>{t('designEnding')}</p></li>
  </ol></section>
}

function VariantC(props: LearningProps) {
  const { t, current } = props
  return <section className={css.study}>
    <div className={css.studyHeading}><p className={css.eyebrow}>{t('designGoal')}</p><h3>{t(tasks[current]!.titleKey)}</h3><p>{t(tasks[current]!.detailKey)}</p></div>
    <Activity {...props} /><LearningActions {...props} />
  </section>
}

function TaskList({ t, current }: Pick<LearningProps, 't' | 'current'>) {
  return <ol className={css.taskList}>{tasks.map((task, index) => <li key={task.titleKey}><span>{t(task.titleKey)}</span><small>{t(index < current ? 'menuFinished' : index === current ? 'designNow' : 'designLater')}</small></li>)}</ol>
}

function LearningActions({ t, stage, setStage, complete }: LearningProps) {
  return <div className={css.actions}>
    <Button variant="primary" onClick={stage === 'learning' ? complete : () => setStage('learning')}>{t(stage === 'learning' ? 'designFinish' : stage === 'paused' ? 'resumeLearning' : 'designStart')}</Button>
    {stage === 'learning' && <Button variant="outline" onClick={() => setStage('paused')}>{t('pauseLearning')}</Button>}
    {stage === 'paused' && <p role="status">{t('designPauseHelp')}</p>}
  </div>
}

function Activity({ t, stage, current }: LearningProps) {
  const [columns, setColumns] = useState(4)
  return <div className={css.activity}>
    <div className={css.dots} style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }} role="img" aria-label={t('designDots').replace('{rows}', String(12 / columns)).replace('{columns}', String(columns))}>
      {Array.from({ length: 12 }, (_, index) => <span key={index} />)}
    </div>
    {stage === 'learning' && <><Button variant="outline" onClick={() => setColumns(columns === 4 ? 3 : 4)}>{t('designTurn')}</Button><p>{t(current === 0 ? 'designTryArrays' : 'designTryRotate')}</p></>}
  </div>
}
