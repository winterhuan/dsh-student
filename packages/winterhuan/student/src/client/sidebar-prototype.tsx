/** Three library hierarchies and learning workbenches, compared on existing DSH routes via ?variant=. */
import { useEffect, useState } from 'react'
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsStore, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots'
import type { Translate } from './locales.ts'
import { learningContent, recommendation, type createLearningPrototypeStore, type PrototypeState, type Selection, type Mother, type Method, type Artifact, type PrototypeTextbook, type PrototypeVariant } from './learning-prototype-store.ts'
import css from './sidebar-prototype.module.css'

type Props = PropsStore<ReturnType<typeof createLearningPrototypeStore>> & { t: Translate; openKnowledge: () => void; openWorkbench: () => void }
type ViewProps = Omit<Props, 'useStore'> & { state: PrototypeState }
type Variant = PrototypeVariant
const variants: Variant[] = ['A', 'B', 'C']
const names = { A: 'prototypeA', B: 'prototypeB', C: 'prototypeC' } as const
const libraryNames = { A: 'prototypeLibraryA', B: 'prototypeLibraryB', C: 'prototypeLibraryC' } as const
const libraryHelp = { A: 'prototypeLibraryAHelp', B: 'prototypeLibraryBHelp', C: 'prototypeLibraryCHelp' } as const
const sections = ['textbooks', 'knowledge', 'mother', 'mistake', 'artifacts'] as const
const sectionHelp = { textbooks: 'prototypeBooksHelp', knowledge: 'prototypeConceptsHelp', mother: 'prototypeMothersHelp', mistake: 'prototypeMistakesHelp', artifacts: 'prototypeRecordsHelp' } as const
const subjects = ['chinese', 'math', 'english'] as const
const methods = { lesson: 'prototypeLessonMethod', questions: 'prototypeQuestionMethod' } as const
const stages = { ready: 'prototypeReady', learning: 'learningNow', paused: 'prototypePaused', finished: 'prototypeFinished', skipped: 'prototypeSkipped' } as const
const kinds = { textbooks: 'prototypeTextbooks', knowledge: 'prototypeKnowledge', mother: 'prototypeMothers', mistake: 'prototypeMistakes', artifacts: 'prototypeArtifacts' } as const
const levels = { mastered: 'prototypeMastered', weak: 'prototypeWeak', new: 'prototypeNew' } as const
const motherFields = [['title', 'prototypeTaskTitle'], ['prompt', 'prototypeMotherPrompt'], ['method', 'prototypeCoreMethod'], ['constraints', 'prototypeConstraints'], ['criteria', 'prototypeCriteria'], ['source', 'prototypeMaterialSource']] as const
const date = () => new Date().toLocaleString()
function browse(props: ViewProps, library: PrototypeState['library'], selection?: Selection) { props.actions.browse(library, selection); props.openKnowledge() }
function prepare(props: ViewProps, selection: Selection) { props.actions.prepare(selection); props.openWorkbench() }

function PrototypeSwitcher({ state, actions, t, library = false }: ViewProps & { library?: boolean }) {
  const variant = state.variant
  function cycle(direction: number) {
    const next = variants[(variants.indexOf(variant) + direction + 3) % 3]!, url = new URL(location.href)
    url.searchParams.set('variant', next); history.replaceState(history.state, '', url); actions.changeVariant(next)
  }
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="tablist"], [role="slider"], [role="menu"]')) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault(); cycle(event.key === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', keydown); return () => window.removeEventListener('keydown', keydown)
  }, [variant])
  return <aside className={css.switcher} aria-label={t('prototypeSwitch')}><Button size="sm" onClick={() => cycle(-1)} aria-label={t('prototypePrevious')}>←</Button><div><strong>{variant} · {t((library ? libraryNames : names)[variant])}</strong><small>{t('prototypeOnly')} · {t('prototypePlanEntry')} {state.tasks.filter(task => task.planned).length} · {t('prototypeArtifacts')} {state.artifacts.length}</small></div><Button size="sm" onClick={() => cycle(1)} aria-label={t('prototypeNext')}>→</Button></aside>
}

/** Render the session learning entry using the shared, nonpersistent demo store. */
export function SidebarPrototype(props: Props & { visible: boolean }) {
  const state = props.useStore(value => value), variant = state.variant
  const shared = { ...props, state }, { t, actions } = props
  const tasks = state.tasks.filter(task => task.planned)
  const unmapped = subjects.filter(subject => !state.knowledge.some(node => node.textbookId === state.activeTextbooks[subject]))
  return <>
    <main className={css.prototype} data-prototype-variant={variant} aria-label={t('prototypeTitle')}>
      <div className={css.deskLayout}>
        <header className={css.identity}><h2>{t('prototypeLearner')}</h2><Button size="sm" variant="outline" aria-current={state.desk === 'settings' ? 'page' : undefined} onClick={() => actions.navigate('settings')}>{t('prototypeLearningSettings')}</Button></header>
        <nav className={css.navigation} aria-label={t('prototypeNavigation')}>
          <Button aria-current={state.desk === 'learn' ? 'page' : undefined} onClick={() => actions.navigate('learn')}>{t('prototypeLearn')}</Button>
          <Button aria-current={state.desk === 'plan' ? 'page' : undefined} onClick={() => actions.navigate('plan')}>{t('prototypePlanEntry')} · {tasks.length}</Button>
        </nav>
        {!!unmapped.length && state.desk !== 'settings' && <p role="status">{t('prototypeUnmappedSubjects').replace('{subjects}', unmapped.map(subject => t(subject)).join(' / '))}</p>}
        {state.desk === 'settings' ? <TextbookSetup {...shared} /> : state.desk === 'plan' ? <LearningPlan {...shared} /> : state.preparing ? <Preparation {...shared} /> : <>
          {state.currentId && <CurrentTask {...shared} />}
          {state.tasks.some(task => task.id === state.currentId && ['learning', 'paused'].includes(task.stage)) ? <><Choices {...shared} /><PlanSummary {...shared} /></> : variant === 'A' ? <VariantA {...shared} /> : variant === 'B' ? <VariantB {...shared} /> : <VariantC {...shared} />}
        </>}
        <p className={css.footnote}>{t('prototypeDemoNotice')}</p>
      </div>
    </main>
    {props.visible && <PrototypeSwitcher {...shared} />}
  </>
}

function Recommendation(props: ViewProps) {
  const { state, t } = props, selected = recommendation(state)
  if (!selected) return <p className={css.empty}>{t('prototypeRecommendationsDone')}</p>
  const content = learningContent(state, selected), node = state.knowledge.find(item => item.id === content.nodeId)!
  return <section className={css.recommendation} aria-label={t('prototypeRecommended')}>
    <div className={css.identity}><p className={css.eyebrow}>{t('prototypeRecommended')}</p><span className={css.badge}>{t(content.subject)}</span></div>
    <h2>{content.title}</h2><p>{t(selected.kind === 'mistake' ? 'prototypeRecommendMistake' : node.level === 'weak' ? 'prototypeRecommendWeak' : 'prototypeRecommendNew')}</p>
    <p className={css.muted}>{node.evidence}</p><p className={css.muted}>{content.textbook}</p>
    <div className={css.taskActions}><Button variant="primary" onClick={() => prepare(props, selected)}>{t('prototypeUseRecommendation')}</Button><Button variant="outline" onClick={() => browse(props, selected.kind, selected)}>{t('prototypeViewBasis')}</Button></div>
  </section>
}
function Choices(props: ViewProps) {
  return <section className={css.choices}><h3>{props.t('prototypeChooseStart')}</h3><div className={css.taskActions}>
    <Button variant="outline" onClick={() => browse(props, 'knowledge')}>{props.t('prototypeChooseKnowledge')}</Button><Button variant="outline" onClick={() => browse(props, 'mother')}>{props.t('prototypeStartMother')}</Button><Button variant="outline" onClick={() => browse(props, 'mistake')}>{props.t('prototypeReviewMistakes')}</Button>
  </div></section>
}
function PlanSummary(props: ViewProps) {
  const planned = props.state.tasks.filter(task => task.planned), done = planned.filter(task => task.stage === 'finished').length
  return <section className={css.summary}><div><h3>{props.t('prototypePlanEntry')}</h3><p className={css.muted}>{planned.length ? props.t('prototypePlanProgress').replace('{done}', String(done)).replace('{total}', String(planned.length)) : props.t('prototypeNoPlanYet')}</p></div><Button onClick={() => props.actions.navigate('plan')}>{props.t('prototypeViewPlan')}</Button></section>
}
function VariantA(props: ViewProps) { return <><Recommendation {...props} /><Choices {...props} /><PlanSummary {...props} /></> }
function VariantB(props: ViewProps) {
  return <><section className={css.subjectColumns} aria-label={props.t('prototypeSubjectProgress')}>{subjects.map(subject => <article key={subject} className={css.subjectColumn}><h2>{props.t(subject)}</h2>{props.state.knowledge.filter(node => node.subject === subject && node.textbookId === props.state.activeTextbooks[subject] && node.level !== 'mastered').map(node => <div key={node.id}><h3>{node.title}</h3><p className={css.muted}>{node.evidence}</p><Button variant="outline" onClick={() => prepare(props, { kind: 'knowledge', id: node.id })}>{props.t('prototypeFromHere')}</Button></div>)}</article>)}</section><Recommendation {...props} /><Choices {...props} /><PlanSummary {...props} /></>
}
function VariantC(props: ViewProps) {
  return <div className={css.pathLayout}><aside className={css.pathNav}><h3>{props.t('prototypeChooseStart')}</h3><Button onClick={() => browse(props, 'knowledge')}>{props.t('prototypeChooseKnowledge')}</Button><Button onClick={() => browse(props, 'mother')}>{props.t('prototypeStartMother')}</Button><Button onClick={() => browse(props, 'mistake')}>{props.t('prototypeReviewMistakes')}</Button><Button onClick={() => props.actions.navigate('plan')}>{props.t('prototypeViewPlan')}</Button><Button onClick={() => browse(props, 'artifacts')}>{props.t('prototypeArtifacts')}</Button></aside><div className={css.content}><Recommendation {...props} /><PlanSummary {...props} /></div></div>
}

function MethodChoice({ value, onChange, t }: { value: Method; onChange: (method: Method) => void; t: Translate }) {
  return <fieldset className={css.methodChoice}><legend>{t('prototypeMethod')}</legend>{(['lesson', 'questions'] as const).map(method => <label key={method} data-selected={value === method}><input type="radio" name="prototype-method" checked={value === method} onChange={() => onChange(method)} /><span><strong>{t(methods[method])}</strong><small>{t(method === 'lesson' ? 'prototypeLessonHelp' : 'prototypeQuestionHelp')}</small></span></label>)}</fieldset>
}
function Preparation(props: ViewProps) {
  const { state, actions, t } = props, selection = state.preparing!, content = learningContent(state, selection)
  const node = state.knowledge.find(item => item.id === content.nodeId)!, prerequisite = state.knowledge.find(item => item.id === node.prerequisite)
  return <section className={css.task} aria-label={t('prototypePreparation')}><p className={css.eyebrow}>{t(content.subject)} · {t(kinds[selection.kind])}</p><h2>{content.title}</h2>
    <p className={css.muted}>{content.textbook}</p><p className={css.muted}>{content.source}</p>{prerequisite && <p>{t('prototypePrerequisite')}：{prerequisite.title} · {t(levels[prerequisite.level])}</p>}
    <MethodChoice t={t} value={state.method} onChange={actions.setMethod} />
    {!content.reviewed && <p role="status">{t('prototypePendingMaterial')}</p>}
    <div className={css.taskActions}><Button variant="primary" disabled={!content.reviewed} onClick={() => actions.arrange(false, true, crypto.randomUUID(), date())}>{t('prototypeStartNow')}</Button><Button variant="outline" disabled={!content.reviewed} onClick={() => actions.arrange(true, false, crypto.randomUUID(), date())}>{t('prototypeAddPlan')}</Button><Button onClick={actions.cancelPrepare}>{t('prototypeCancel')}</Button></div>
  </section>
}
function LearningPlan(props: ViewProps) {
  const { state, actions, t } = props, tasks = state.tasks.filter(task => task.planned), next = tasks.find(task => !['finished', 'skipped'].includes(task.stage))
  return <section className={css.plan} aria-label={t('prototypePlan')}><header className={css.identity}><h2>{t('prototypePlan')}</h2><Button variant="outline" onClick={() => browse(props, 'knowledge')}>{t('prototypeAddFromLibrary')}</Button></header>
    <p className={css.muted}>{t('prototypeIndependentPlan')}</p><p role="status">{t('prototypePlanProgress').replace('{done}', String(tasks.filter(task => task.stage === 'finished').length)).replace('{total}', String(tasks.length))}</p>
    {!tasks.length && <div className={css.empty}><p>{t('prototypeNoPlanYet')}</p><Button onClick={() => actions.navigate('learn')}>{t('prototypeBackRecommendations')}</Button></div>}
    <ol className={css.planList}>{tasks.map((task, index) => <li className={css.planRow} key={task.id}><div className={css.identity}><h3>{index + 1} · {task.title}</h3><span className={css.badge}>{t(task.subject)}</span></div><p>{t(kinds[task.selection.kind])} · {t(stages[task.stage])}</p><p className={css.muted}>{task.textbook}</p>{task.textbookId !== state.activeTextbooks[task.subject] && <p>{t('prototypePreviousTextbook')}</p>}
      <label>{t('prototypeMethod')}<select aria-label={`${t('prototypeMethod')} · ${task.title}`} value={task.method} onChange={event => actions.changeTask(task.id, { method: event.target.value === 'lesson' ? 'lesson' : 'questions' })}><option value="lesson">{t('prototypeLessonMethod')}</option><option value="questions">{t('prototypeQuestionMethod')}</option></select></label>
      <div className={css.rowActions}><Button size="sm" onClick={() => browse(props, task.selection.kind, task.selection)}>{t('prototypeViewSource')}</Button><Button size="sm" disabled={index === 0} onClick={() => actions.moveTask(task.id, -1)}>{t('prototypeMoveUp')}</Button><Button size="sm" disabled={index === tasks.length - 1} onClick={() => actions.moveTask(task.id, 1)}>{t('prototypeMoveDown')}</Button>
        {task.stage !== 'finished' && <Button size="sm" onClick={() => actions.changeTask(task.id, { stage: task.stage === 'skipped' ? 'ready' : 'skipped' })}>{t(task.stage === 'skipped' ? 'prototypeRestoreTask' : 'prototypeSkipTask')}</Button>}<Button size="sm" onClick={() => actions.changeTask(task.id, { planned: false })}>{t('prototypeRemoveTask')}</Button>
      </div></li>)}</ol>
    <Button variant="primary" disabled={!next || !next.artifacts[next.method] && !learningContent(state, next.selection).reviewed} onClick={() => { if (next) actions.startTask(next.id, crypto.randomUUID(), date()) }}>{t(next ? 'prototypeFollowPlan' : tasks.length && tasks.every(task => task.stage === 'finished') ? 'prototypePlanComplete' : 'prototypeNoNext')}</Button>
    {next && !next.artifacts[next.method] && !learningContent(state, next.selection).reviewed && <p role="status">{t('prototypePendingMaterial')}</p>}
  </section>
}
function CurrentTask(props: ViewProps) {
  const { state, actions, t } = props, task = state.tasks.find(item => item.id === state.currentId)!, artifact = state.artifacts.find(item => item.id === task.artifacts[task.method])
  return <section className={css.task} aria-label={t('prototypeCurrent')}><div className={css.identity}><h2>{task.title}</h2><span className={css.badge}>{t(stages[task.stage])}</span></div><p>{t(task.subject)} · {t(methods[task.method])}</p><p className={css.muted}>{task.textbook}</p>{task.textbookId !== state.activeTextbooks[task.subject] && <p>{t('prototypePreviousTextbook')}</p>}
    {artifact && task.stage === 'learning' && <>
      {task.method === 'lesson' && <><ol className={css.lessonSteps}>{(['prototypeExplain', 'prototypeTry', 'prototypeReview'] as const).map((key, index) => <li key={key} aria-current={artifact.step === index ? 'step' : undefined}>{t(key)}</li>)}</ol>{artifact.step !== 1 && <><p>{artifact.explanation}</p><Button variant="outline" onClick={() => actions.step(artifact.id, 1)}>{t('prototypeTry')}</Button></>}</>}
      {(task.method === 'questions' || artifact.step === 1) && <form className={css.answer} onSubmit={event => { event.preventDefault(); actions.submit(artifact.id) }}><h3>{t(task.method === 'questions' ? 'prototypeQuestionPreview' : 'prototypeTry')}</h3><p className={css.prompt}>{artifact.prompt}</p><label>{t('prototypeAnswer')}<textarea rows={3} value={artifact.answer} onChange={event => actions.answer(artifact.id, event.target.value)} /></label><Button variant="primary" type="submit" disabled={!artifact.answer.trim()}>{t('prototypeSubmit')}</Button>{artifact.submitted && <p role="status">{t('prototypeSubmitted')}</p>}{task.method === 'lesson' && <Button onClick={() => actions.step(artifact.id, 2)}>{t('prototypeReview')}</Button>}</form>}
    </>}
    {task.stage === 'finished' && <p>{t('prototypeCompletionHelp')}</p>}
    <div className={css.taskActions}>{task.stage === 'learning' ? <><Button onClick={() => actions.changeTask(task.id, { stage: 'paused' })}>{t('pauseLearning')}</Button><Button onClick={() => actions.changeTask(task.id, { stage: 'finished' })}>{t('prototypeFinishSubject')}</Button></> : task.stage !== 'finished' && <Button variant="primary" disabled={!artifact && !learningContent(state, task.selection).reviewed} onClick={() => actions.startTask(task.id, crypto.randomUUID(), date())}>{t('resumeLearning')}</Button>}
      {!task.planned && <Button onClick={() => actions.changeTask(task.id, { planned: true })}>{t('prototypeAddPlan')}</Button>}
      {artifact && <Button variant="outline" onClick={() => { actions.inspectArtifact(artifact.id); props.openKnowledge() }}>{t('prototypeViewGenerated')}</Button>}
    </div>
  </section>
}

function TextbookSetup({ state, actions, t }: ViewProps) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState<PrototypeTextbook>({ id: '', subject: 'math', title: '', publisher: '', edition: '', grade: '', volume: '' })
  const fields = [['title', 'tbBookName'], ['publisher', 'publisher'], ['edition', 'edition'], ['grade', 'grade'], ['volume', 'prototypeVolume']] as const
  return <section className={css.textbookSetup} aria-label={t('prototypeMyTextbooks')}>
    <header className={css.identity}><h2>{t('prototypeMyTextbooks')}</h2><label className={css.regionField}>{t('prototypeSchoolRegion')}<Input value={state.region} placeholder={t('prototypeRegionPlaceholder')} onChange={event => actions.setRegion(event.target.value)} /></label><Button variant="outline" onClick={() => setAdding(true)}>{t('prototypeAddTextbook')}</Button></header>
    <p className={css.muted}>{t('prototypeRegionalHelp')}</p>
    <div className={css.textbookChoices}>{subjects.map(subject => {
      const book = state.textbooks.find(item => item.id === state.activeTextbooks[subject])!
      return <article className={css.planRow} key={subject}>
        <label>{t(subject)}<select aria-label={`${t('prototypeCurrentTextbook')} · ${t(subject)}`} value={book.id} onChange={event => actions.chooseTextbook(subject, event.target.value)}>{state.textbooks.filter(item => item.subject === subject).map(item => <option key={item.id} value={item.id}>{[item.title, item.publisher, item.edition, item.grade, item.volume].join(' · ')}</option>)}</select></label>
        <p className={css.muted}>{book.publisher} · {book.edition} · {book.grade} · {book.volume}</p>
        {!state.knowledge.some(node => node.textbookId === book.id) && <p role="status">{t('prototypeTextbookNeedsContent')}</p>}
      </article>
    })}</div>
    {adding && <form className={css.editor} onSubmit={event => { event.preventDefault(); actions.addTextbook({ ...draft, id: crypto.randomUUID(), ...Object.fromEntries(fields.map(([key]) => [key, draft[key].trim()])) }); setAdding(false) }}>
      <h3>{t('prototypeAddTextbook')}</h3><label>{t('subject')}<select value={draft.subject} onChange={event => setDraft({ ...draft, subject: event.target.value === 'chinese' ? 'chinese' : event.target.value === 'english' ? 'english' : 'math' })}>{subjects.map(subject => <option key={subject} value={subject}>{t(subject)}</option>)}</select></label>
      {fields.map(([key, label]) => <label key={key}>{t(label)}<Input required value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} /></label>)}
      <p className={css.muted}>{t('prototypeNewTextbookHelp')}</p><div className={css.taskActions}><Button type="submit" variant="primary" disabled={fields.some(([key]) => !draft[key].trim())}>{t('prototypeUseTextbook')}</Button><Button onClick={() => setAdding(false)}>{t('prototypeCancel')}</Button></div>
    </form>}
    <p className={css.footnote}>{t('prototypeTextbookDemo')}</p>
  </section>
}

function LibraryOverview(props: ViewProps) {
  const { state, actions, t } = props
  const groups = [
    ['prototypeReferenceMaterials', ['textbooks', 'knowledge']],
    ['prototypePracticeMaterials', ['mother', 'mistake']],
    ['prototypeLearningOutputs', ['artifacts']],
  ] as const
  return <div className={css.overview}>
    {groups.map(([title, tabs]) => <section key={title} className={css.overviewGroup}><h2>{t(title)}</h2><div className={css.overviewCards}>{tabs.map(tab => <Button key={tab} className={css.overviewCard} aria-label={t(kinds[tab])} onClick={() => actions.browse(tab)}><strong>{t(kinds[tab])} →</strong><span>{t(sectionHelp[tab])}</span></Button>)}</div></section>)}
    <section className={css.detailSection}><h3>{t('prototypeRecentRecords')}</h3>{state.artifacts.length ? state.artifacts.slice(0, 3).map(item => <Button key={item.id} onClick={() => actions.inspectArtifact(item.id)}>{item.title} · {t(methods[item.method])}</Button>) : <p className={css.muted}>{t('prototypeNoArtifacts')}</p>}</section>
  </div>
}

/** Compare textbook shelves, a concept explorer and a grouped resource overview on the existing library route. */
export function KnowledgePrototype(props: Props & PropsRenderSlots<'student.knowledge.textbooks'>) {
  const state = props.useStore(value => value), shared = { ...props, state }, { t, actions } = props
  const [query, setQuery] = useState('')
  useEffect(() => { setQuery('') }, [state.variant, state.library])
  const matches = (title: string, subject: string) => (state.subject === 'all' || state.subject === subject) && title.toLocaleLowerCase().includes(query.toLocaleLowerCase())
  const selections: Selection[] = state.library === 'knowledge' ? state.knowledge.map(item => ({ kind: 'knowledge', id: item.id })) : state.library === 'mother' ? state.mothers.map(item => ({ kind: 'mother', id: item.id })) : state.mistakes.map(item => ({ kind: 'mistake', id: item.id }))
  const items = selections.filter(selection => { const item = learningContent(state, selection); return matches(item.title, item.subject) && (state.libraryScope === 'all' || item.textbookId === state.activeTextbooks[item.subject]) })
  const selected = items.find(item => item.id === state.selected.id && item.kind === state.selected.kind) ?? items[0]
  const orderedSections = state.variant === 'B' ? ['knowledge', 'mother', 'mistake', 'textbooks', 'artifacts'] as const : sections
  return <>
  <main className={`${css.prototype} ${css.libraryRoot}`} data-library-variant={state.variant} aria-label={t('prototypeLibraryTitle')}>
    <header className={css.identity}><div><h1>{t('prototypeLibraryTitle')}</h1><p className={css.muted}>{t(libraryHelp[state.variant])}</p></div><div className={css.rowActions}><Button onClick={() => { actions.navigate('settings'); props.openWorkbench() }}>{t('prototypeLearningSettings')}</Button><Button variant="outline" onClick={props.openWorkbench}>{t('prototypeBackLearning')}</Button></div></header>
    <div className={css.libraryFrame}>
      {state.variant !== 'C' && <nav className={css.libraryNav} aria-label={t('prototypeLibraryNavigation')}>{orderedSections.map(tab => <Button key={tab} aria-current={state.library === tab ? 'page' : undefined} onClick={() => actions.browse(tab)}>{t(kinds[tab])}</Button>)}</nav>}
      <div className={css.libraryContent}>
        {state.variant === 'C' && state.library !== 'home' && <nav className={css.libraryCrumb} aria-label={t('prototypeLibraryNavigation')}><Button onClick={() => actions.browse('home')}>← {t('prototypeLibraryOverview')}</Button><span>/</span><h2>{t(kinds[state.library])}</h2></nav>}
        <div className={css.textbooks} hidden={state.library !== 'textbooks'}>{props.renderSlot('student.knowledge.textbooks', {})}</div>
        {state.library === 'home' && <LibraryOverview {...shared} />}
        {state.library !== 'textbooks' && state.library !== 'home' && <>
          <div className={css.libraryTools}>{state.library !== 'artifacts' && <label>{t('prototypeTextbookScope')}<select value={state.libraryScope} onChange={event => actions.filterTextbooks(event.target.value === 'all' ? 'all' : 'current')}><option value="current">{t('prototypeCurrentTextbooks')}</option><option value="all">{t('prototypeAllTextbooks')}</option></select></label>}<label>{t('prototypeSearch')}<Input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label><nav className={css.subjectFilters} aria-label={t('subject')}>{(['all', ...subjects] as const).map(subject => <Button key={subject} size="sm" aria-pressed={state.subject === subject} onClick={() => actions.filter(subject)}>{t(subject === 'all' ? 'prototypeAllSubjects' : subject)}</Button>)}</nav></div>
          {state.library === 'artifacts' ? <Artifacts {...shared} query={query} /> : <div className={css.libraryBody}><nav className={css.catalog} aria-label={t(kinds[state.library])}>
            {subjects.map(subject => { const group = items.filter(selection => learningContent(state, selection).subject === subject); return !!group.length && <section className={css.catalogGroup} key={subject}>{state.variant === 'B' && <h2>{t(subject)}</h2>}{group.map(selection => { const content = learningContent(state, selection), node = state.knowledge.find(item => item.id === content.nodeId)!; return <Button key={selection.id} aria-label={`${t(content.subject)} · ${content.title}`} aria-pressed={selected?.id === selection.id && selected.kind === selection.kind} onClick={() => actions.browse(selection.kind, selection)}><span>{state.variant !== 'B' && `${t(content.subject)} · `}{content.title}</span><small>{selection.kind === 'knowledge' ? t(levels[node.level]) : selection.kind === 'mistake' ? t('prototypeDue') : t(content.reviewed ? 'prototypeReviewed' : 'prototypePendingReview')}</small></Button> })}</section> })}
            {!items.length && <p className={css.empty}>{t('prototypeNoLibraryItems')}</p>}
          </nav><div className={css.content}>{selected ? <KnowledgeDetail key={`${selected.kind}:${selected.id}`} {...shared} selection={selected} /> : <Button onClick={() => { actions.browse('knowledge'); setQuery('') }}>{t('prototypeChooseKnowledge')}</Button>}</div></div>}
          <p className={css.footnote}>{t('prototypeDemoNotice')}</p>
        </>}
      </div>
    </div>
  </main>
  <PrototypeSwitcher {...shared} library />
  </>
}
function KnowledgeDetail(props: ViewProps & { selection: Selection }) {
  const { state, selection, actions, t } = props, content = learningContent(state, selection), node = state.knowledge.find(item => item.id === content.nodeId)!
  const mother = state.mothers.find(item => item.id === content.motherId), mistake = selection.kind === 'mistake' ? state.mistakes.find(item => item.id === selection.id) : undefined
  const relatedMothers = state.mothers.filter(item => item.nodeId === node.id), relatedMistakes = state.mistakes.filter(item => relatedMothers.some(m => m.id === item.motherId))
  const [editing, setEditing] = useState<'knowledge' | 'mother' | null>(null)
  const [notes, setNotes] = useState(node.notes), [source, setSource] = useState(node.source)
  const [draft, setDraft] = useState<Mother>(() => mother ?? { id: crypto.randomUUID(), nodeId: node.id, title: '', prompt: '', method: '', constraints: '', criteria: '', source: node.source, reviewed: false })
  return <article className={css.knowledgeDetail}>
    <p className={css.eyebrow}>{t(content.subject)} · {t(kinds[selection.kind])}</p><header className={css.identity}><h2>{content.title}</h2><span className={css.badge}>{t(content.reviewed ? 'prototypeReviewed' : 'prototypePendingReview')}</span></header>
    <p className={css.muted}>{content.textbook}</p><div className={css.taskActions}><Button variant="primary" disabled={!content.reviewed} onClick={() => prepare(props, selection)}>{t(selection.kind === 'mother' ? 'prototypeStartMother' : selection.kind === 'mistake' ? 'prototypeReviewMistakes' : 'prototypeFromHere')}</Button><Button variant="outline" onClick={() => { actions.prepare(selection); props.openWorkbench() }}>{t('prototypeArrangeLearning')}</Button></div>
    {editing === 'knowledge' ? <form className={css.editor} onSubmit={event => { event.preventDefault(); actions.saveKnowledge(node.id, notes.trim(), source.trim()); setEditing(null) }}><h3>{t('prototypeImproveKnowledge')}</h3><label>{t('prototypeNotes')}<textarea required value={notes} onChange={event => setNotes(event.target.value)} /></label><label>{t('prototypeMaterialSource')}<Input required value={source} onChange={event => setSource(event.target.value)} /></label><p className={css.muted}>{t('prototypeDraftHelp')}</p><div className={css.taskActions}><Button type="submit" disabled={!notes.trim() || !source.trim()}>{t('prototypeSaveDraft')}</Button><Button onClick={() => setEditing(null)}>{t('prototypeCancel')}</Button></div></form> : editing === 'mother' ? <form className={css.editor} onSubmit={event => { event.preventDefault(); actions.saveMother(draft); actions.browse('mother', { kind: 'mother', id: draft.id }); setEditing(null) }}><h3>{t('prototypeImproveMother')}</h3>{motherFields.map(([field, label]) => <label key={field}>{t(label)}<textarea required value={draft[field]} onChange={event => setDraft({ ...draft, [field]: event.target.value })} /></label>)}<p className={css.muted}>{t('prototypeDraftHelp')}</p><div className={css.taskActions}><Button type="submit" disabled={motherFields.some(([field]) => !draft[field].trim())}>{t('prototypeSaveDraft')}</Button><Button onClick={() => setEditing(null)}>{t('prototypeCancel')}</Button></div></form> : <>
      {selection.kind === 'knowledge' ? <><section className={css.detailSection}><h3>{t('prototypeMaterialSource')}</h3><p>{node.source}</p><p>{node.notes}</p><Button variant="outline" onClick={() => { setNotes(node.notes); setSource(node.source); setEditing('knowledge') }}>{t('prototypeImproveKnowledge')}</Button></section><section className={css.detailSection}><h3>{t('prototypePersonalProgress')}</h3><p>{t(levels[node.level])} · {node.evidence}</p>{node.prerequisite && <Button onClick={() => actions.browse('knowledge', { kind: 'knowledge', id: node.prerequisite! })}>{t('prototypePrerequisite')} · {state.knowledge.find(item => item.id === node.prerequisite)!.title}</Button>}</section></> : mother && <>
        <Button variant="outline" onClick={() => actions.browse('knowledge', { kind: 'knowledge', id: node.id })}>{t('prototypeLinkedKnowledge')} · {node.title}</Button>
        {mistake ? <section className={css.detailSection}><h3>{t('prototypeOriginalAttempt')}</h3><p>{mistake.date}</p><p>{mistake.prompt}</p><p>{t('prototypeOriginalAnswer')}：{mistake.answer}</p><p>{mistake.feedback}</p><Button onClick={() => actions.browse('mother', { kind: 'mother', id: mother.id })}>{t('prototypeLinkedMother')} · {mother.title}</Button></section> : <><section className={css.detailSection}><h3>{t('prototypeMotherPrompt')}</h3><p>{mother.prompt}</p><h3>{t('prototypeCoreMethod')}</h3><p>{mother.method}</p><h3>{t('prototypeConstraints')}</h3><p>{mother.constraints}</p><h3>{t('prototypeCriteria')}</h3><p>{mother.criteria}</p><p className={css.muted}>{mother.source}</p><Button variant="outline" onClick={() => { setDraft({ ...mother }); setEditing('mother') }}>{t('prototypeImproveMother')}</Button></section></>}
      </>}
      {!content.reviewed && <section className={css.detailSection}><p>{t('prototypePendingMaterial')}</p><Button onClick={() => actions.review(selection)} disabled={selection.kind === 'mistake' || selection.kind === 'mother' && !node.reviewed}>{t('prototypeConfirmReview')}</Button></section>}
      <section className={css.detailSection}><h3>{t('prototypeLinkedMother')}</h3>{relatedMothers.map(item => <Button key={item.id} onClick={() => actions.browse('mother', { kind: 'mother', id: item.id })}>{item.title} · {t(item.reviewed ? 'prototypeReviewed' : 'prototypePendingReview')}</Button>)}{!relatedMothers.length && <p className={css.muted}>{t('prototypeMissingMother')}</p>}<Button variant="outline" onClick={() => { setDraft({ id: crypto.randomUUID(), nodeId: node.id, title: '', prompt: '', method: '', constraints: '', criteria: '', source: node.source, reviewed: false }); setEditing('mother') }}>{t('prototypeAddMother')}</Button></section>
      <section className={css.detailSection}><h3>{t('prototypeMistakes')}</h3>{relatedMistakes.length ? relatedMistakes.map(item => <Button key={item.id} onClick={() => actions.browse('mistake', { kind: 'mistake', id: item.id })}>{item.prompt}</Button>) : <p className={css.muted}>{t('prototypeNoMistakes')}</p>}</section>
      <section className={css.detailSection}><h3>{t('prototypeArtifacts')}</h3>{state.artifacts.filter(item => item.nodeId === node.id).map(item => <Button key={item.id} onClick={() => actions.inspectArtifact(item.id)}>{t(methods[item.method])} · {item.title} · {item.date}</Button>)}{!state.artifacts.some(item => item.nodeId === node.id) && <p className={css.muted}>{t('prototypeNoArtifacts')}</p>}</section>
    </>}
  </article>
}
function Artifacts(props: ViewProps & { query: string }) {
  const { state, actions, t } = props
  const [filter, setFilter] = useState<'all' | Method>('all')
  const items = state.artifacts.filter(item => (state.subject === 'all' || item.subject === state.subject) && (filter === 'all' || item.method === filter) && item.title.toLocaleLowerCase().includes(props.query.toLocaleLowerCase()))
  const selected = items.find(item => item.id === state.artifactId) ?? items[0]
  return <section className={css.content}><p>{t('prototypeArtifactsHelp')}</p><label>{t('prototypeArtifactType')}<select value={filter} onChange={event => setFilter(event.target.value === 'all' ? 'all' : event.target.value === 'lesson' ? 'lesson' : 'questions')}><option value="all">{t('prototypeAllArtifacts')}</option><option value="lesson">{t('prototypeLessonMethod')}</option><option value="questions">{t('prototypeQuestionMethod')}</option></select></label>
    {!items.length ? <p className={css.empty}>{t('prototypeNoArtifacts')}</p> : <div className={css.libraryBody}><nav className={css.catalog} aria-label={t('prototypeArtifacts')}>{items.map(item => <Button key={item.id} aria-pressed={selected?.id === item.id} onClick={() => actions.inspectArtifact(item.id)}><span>{item.title}</span><small>{t(item.subject)} · {t(methods[item.method])} · {item.date}</small></Button>)}</nav>{selected && <ArtifactDetail {...props} artifact={selected} />}</div>}
  </section>
}
function ArtifactDetail({ state, actions, t, artifact }: ViewProps & { artifact: Artifact }) {
  return <article className={css.knowledgeDetail}><h2>{artifact.title}</h2><p>{t(methods[artifact.method])} · {artifact.date}</p><p className={css.muted}>{t('prototypeSavedSnapshot')}</p>
    {artifact.method === 'lesson' && <section className={css.detailSection}><h3>{t('prototypeExplain')}</h3><p>{artifact.explanation}</p></section>}
    <section className={css.detailSection}><h3>{t('prototypeGeneratedQuestion')}</h3><p>{artifact.prompt}</p><h3>{t('prototypeAnswer')}</h3><p>{artifact.answer || t('prototypeNotAnswered')}</p><p className={css.muted}>{t(artifact.submitted ? 'prototypeSubmitted' : 'prototypeDraftAnswer')}</p></section>
    <p>{artifact.textbook}</p><p>{artifact.source}</p><Button variant="outline" onClick={() => actions.browse('knowledge', { kind: 'knowledge', id: artifact.nodeId })}>{t('prototypeLinkedKnowledge')} · {state.knowledge.find(item => item.id === artifact.nodeId)!.title}</Button>
    {artifact.motherId && <Button variant="outline" onClick={() => actions.browse('mother', { kind: 'mother', id: artifact.motherId! })}>{t('prototypeLinkedMother')} · {state.mothers.find(item => item.id === artifact.motherId)!.title}</Button>}
  </article>
}
