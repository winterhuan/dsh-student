/** One learner journey: choose content, learn, and return to the saved example. */
import { useState } from 'react'
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsStore, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots'
import type { Translate } from './locales.ts'
import { learningContent, recommendation, type createLearningPrototypeStore, type PrototypeState, type Selection, type Mother, type Method, type Artifact, type PrototypeTextbook } from './learning-prototype-store.ts'
import css from './sidebar-prototype.module.css'

type Props = PropsStore<ReturnType<typeof createLearningPrototypeStore>> & { t: Translate; openKnowledge: () => void; openWorkbench: () => void }
type ViewProps = Omit<Props, 'useStore'> & { state: PrototypeState }
const subjects = ['chinese', 'math', 'english'] as const
const methods = { lesson: 'prototypeLessonMethod', questions: 'prototypeQuestionMethod' } as const
const stages = { ready: 'prototypeReady', learning: 'learningNow', paused: 'prototypePaused', finished: 'prototypeFinished', skipped: 'prototypeSkipped' } as const
const kinds = { textbooks: 'prototypeTextbooks', knowledge: 'prototypeKnowledge', mother: 'prototypeMothers', mistake: 'prototypeMistakes', artifacts: 'prototypeArtifacts' } as const
const levels = { mastered: 'prototypeMastered', weak: 'prototypeWeak', new: 'prototypeNew' } as const
const motherFields = [['title', 'prototypeTaskTitle'], ['prompt', 'prototypeMotherPrompt'], ['method', 'prototypeCoreMethod'], ['constraints', 'prototypeConstraints'], ['criteria', 'prototypeCriteria'], ['source', 'prototypeMaterialSource']] as const
const date = () => new Date().toLocaleString()
function browse(props: ViewProps, library: PrototypeState['library'], selection?: Selection) { props.actions.browse(library, selection); props.openKnowledge() }
function prepare(props: ViewProps, selection: Selection) { props.actions.prepare(selection); props.openWorkbench() }

function SubjectChoice({ state, actions, t }: ViewProps) {
  return <nav className={css.subjectFilters} aria-label={t('subject')}>{(['all', ...subjects] as const).map(subject => <Button key={subject} aria-pressed={state.subject === subject} onClick={() => actions.filter(subject)}>{t(subject === 'all' ? 'prototypeAllSubjects' : subject)}</Button>)}</nav>
}
function LearningHistory(props: ViewProps) {
  return <nav className={css.historyLinks} aria-label={props.t('prototypeLookBack')}><Button onClick={() => browse(props, 'mistake')}>{props.t('prototypeMyMistakes')}</Button><Button onClick={() => browse(props, 'artifacts')}>{props.t('prototypeMyCourses')}</Button></nav>
}

/** Keep the next learner action prominent; plans and setup remain separate pages. */
export function SidebarPrototype(props: Props & { visible: boolean }) {
  const state = props.useStore(value => value), shared = { ...props, state }, { t, actions } = props
  const tasks = state.tasks.filter(task => task.planned), current = state.tasks.find(task => task.id === state.currentId)
  const next = tasks.find(task => !['finished', 'skipped'].includes(task.stage) && (state.subject === 'all' || task.subject === state.subject))
  const nextPending = next && !next.artifacts[next.method] && !learningContent(state, next.selection).reviewed
  return <main className={css.prototype} data-learner-prototype aria-label={t('prototypeTitle')}><div className={css.deskLayout}>
    <header className={css.identity}><h2>{t('prototypeLearner')}</h2><Button size="sm" onClick={() => actions.navigate('settings')}>{t('prototypeParentSettings')}</Button></header>
    <nav className={css.navigation} aria-label={t('prototypeNavigation')}><Button aria-current={state.desk === 'learn' ? 'page' : undefined} onClick={() => actions.navigate('learn')}>{t('prototypeLearn')}</Button><Button aria-current={state.desk === 'plan' ? 'page' : undefined} onClick={() => actions.navigate('plan')}>{t('prototypePlanEntry')} · {tasks.length}</Button></nav>
    {state.desk === 'settings' ? <TextbookSetup {...shared} /> : state.desk === 'plan' ? <LearningPlan {...shared} /> : state.preparing ? <Preparation {...shared} /> : <>
      {current ? <CurrentTask {...shared} /> : <>
        <SubjectChoice {...shared} />
        {next ? <section className={css.recommendation} aria-label={t('prototypeNextPlanned')}><p className={css.eyebrow}>{t('prototypeNextPlanned')}</p><h2>{next.title}</h2><p>{t(next.subject)} · {t(methods[next.method])}</p><Button variant="primary" disabled={nextPending} onClick={() => actions.startTask(next.id, crypto.randomUUID(), date())}>{t('prototypeFollowPlan')}</Button><Button onClick={() => actions.navigate('plan')}>{t('prototypeViewPlan')}</Button>{nextPending && <p role="status">{t('prototypePendingMaterial')}</p>}</section> : <Recommendation {...shared} />}
      </>}
      <section className={css.choices}><h3>{t('prototypeChooseStart')}</h3><Button variant="outline" onClick={() => browse(shared, 'textbooks')}>{t('prototypeChooseContent')} →</Button></section>
      <LearningHistory {...shared} />
    </>}
    <p className={css.footnote}>{t('prototypeDemoNotice')}</p>
  </div></main>
}

function Recommendation(props: ViewProps) {
  const { state, t } = props, selected = recommendation(state)
  if (!selected) return <p className={css.empty}>{t('prototypeRecommendationsDone')}</p>
  const content = learningContent(state, selected), node = state.knowledge.find(item => item.id === content.nodeId)!
  return <section className={css.recommendation} aria-label={t('prototypeRecommended')}>
    <div className={css.identity}><p className={css.eyebrow}>{t('prototypeRecommended')}</p><span className={css.badge}>{t(content.subject)}</span></div>
    <h2>{content.title}</h2><p>{t(selected.kind === 'mistake' ? 'prototypeRecommendMistake' : node.level === 'weak' ? 'prototypeRecommendWeak' : 'prototypeRecommendNew')}</p>
    <p className={css.muted}>{node.evidence}</p>
    <div className={css.taskActions}><Button variant="primary" onClick={() => prepare(props, selected)}>{t('prototypeUseRecommendation')}</Button><Button variant="outline" onClick={() => browse(props, selected.kind, selected)}>{t('prototypeViewBasis')}</Button></div>
  </section>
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
  return <section className={css.plan} aria-label={t('prototypePlan')}><header className={css.identity}><h2>{t('prototypePlan')}</h2><Button variant="outline" onClick={() => browse(props, 'textbooks')}>{t('prototypeAddFromLibrary')}</Button></header>
    <p className={css.muted}>{t('prototypeIndependentPlan')}</p><p role="status">{t('prototypePlanProgress').replace('{done}', String(tasks.filter(task => task.stage === 'finished').length)).replace('{total}', String(tasks.length))}</p>
    {!tasks.length && <div className={css.empty}><p>{t('prototypeNoPlanYet')}</p><Button onClick={() => actions.navigate('learn')}>{t('prototypeBackRecommendations')}</Button></div>}
    <ol className={css.planList}>{tasks.map((task, index) => <li className={css.planRow} key={task.id}><div className={css.identity}><h3>{index + 1} · {task.title}</h3><span className={css.badge}>{t(task.subject)}</span></div><p>{t(kinds[task.selection.kind])} · {t(stages[task.stage])}</p><p className={css.muted}>{task.textbook}</p>{task.textbookId !== state.activeTextbooks[task.subject] && <p>{t('prototypePreviousTextbook')}</p>}
      <label>{t('prototypeMethod')}<select aria-label={`${t('prototypeMethod')} · ${task.title}`} value={task.method} onChange={event => actions.changeTask(task.id, { method: event.target.value === 'lesson' ? 'lesson' : 'questions' })}><option value="lesson">{t('prototypeLessonMethod')}</option><option value="questions">{t('prototypeQuestionMethod')}</option></select></label>
      <details className={css.maintenance}><summary>{t('prototypeAdjustTask')}</summary><div className={css.rowActions}><Button size="sm" onClick={() => browse(props, task.selection.kind, task.selection)}>{t('prototypeViewSource')}</Button><Button size="sm" disabled={index === 0} onClick={() => actions.moveTask(task.id, -1)}>{t('prototypeMoveUp')}</Button><Button size="sm" disabled={index === tasks.length - 1} onClick={() => actions.moveTask(task.id, 1)}>{t('prototypeMoveDown')}</Button>
        {task.stage !== 'finished' && <Button size="sm" onClick={() => actions.changeTask(task.id, { stage: task.stage === 'skipped' ? 'ready' : 'skipped' })}>{t(task.stage === 'skipped' ? 'prototypeRestoreTask' : 'prototypeSkipTask')}</Button>}<Button size="sm" onClick={() => actions.changeTask(task.id, { planned: false })}>{t('prototypeRemoveTask')}</Button>
      </div></details></li>)}</ol>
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
    {task.stage === 'finished' && <><p>{t('prototypeCompletionHelp')}</p><Button variant="primary" onClick={actions.nextLearning}>{t('prototypeBackNext')}</Button></>}
    <div className={css.taskActions}>{task.stage === 'learning' ? <><Button onClick={() => actions.changeTask(task.id, { stage: 'paused' })}>{t('pauseLearning')}</Button><Button onClick={() => actions.changeTask(task.id, { stage: 'finished' })}>{t('prototypeFinishSubject')}</Button></> : task.stage !== 'finished' && <Button variant="primary" disabled={!artifact && !learningContent(state, task.selection).reviewed} onClick={() => actions.startTask(task.id, crypto.randomUUID(), date())}>{t('resumeLearning')}</Button>}
      {!task.planned && <Button onClick={() => actions.changeTask(task.id, { planned: true })}>{t('prototypeAddPlan')}</Button>}
      {artifact && <Button variant="outline" onClick={() => { actions.inspectArtifact(artifact.id); props.openKnowledge() }}>{t('prototypeViewGenerated')}</Button>}
    </div>
  </section>
}

function TextbookSetup({ state, actions, t, openKnowledge }: ViewProps) {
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
    <Button variant="outline" onClick={() => { actions.maintainLibrary(); openKnowledge() }}>{t('prototypeManageLibrary')}</Button>
    <p className={css.footnote}>{t('prototypeTextbookDemo')}</p>
  </section>
}

/** Find learning content by subject, then reveal practice and records within the selected topic. */
export function KnowledgePrototype(props: Props & PropsRenderSlots<'student.knowledge.textbooks'>) {
  const state = props.useStore(value => value), shared = { ...props, state }, { t, actions } = props
  const [query, setQuery] = useState('')
  const selections: Selection[] = state.library === 'knowledge' ? state.knowledge.map(item => ({ kind: 'knowledge', id: item.id })) : state.library === 'mother' ? state.mothers.map(item => ({ kind: 'mother', id: item.id })) : state.mistakes.map(item => ({ kind: 'mistake', id: item.id }))
  const items = selections.filter(selection => { const item = learningContent(state, selection); return (state.subject === 'all' || item.subject === state.subject) && item.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()) && (state.libraryScope === 'all' || item.textbookId === state.activeTextbooks[item.subject]) })
  const selected = state.selected?.kind === state.library ? state.selected : null
  const finding = state.library === 'textbooks' || state.library === 'knowledge'
  function open(library: PrototypeState['library']) { actions.browse(library); setQuery('') }
  return <main className={`${css.prototype} ${css.libraryRoot}`} data-learner-library aria-label={t('prototypeLibraryTitle')}>
    <header className={css.identity}><div><h1>{t(state.maintaining ? 'prototypeManageLibrary' : 'prototypeLibraryTitle')}</h1><p className={css.muted}>{t(state.maintaining ? 'prototypeMaintainHelp' : 'prototypeLearnerLibraryHelp')}</p></div><Button variant="outline" onClick={() => { actions.navigate('learn'); props.openWorkbench() }}>{t('prototypeBackLearning')}</Button></header>
    <SubjectChoice {...shared} />
    {finding && !selected ? <nav className={css.libraryNav} aria-label={t('prototypeFindContent')}><Button aria-current={state.library === 'textbooks' ? 'page' : undefined} onClick={() => open('textbooks')}>{t('prototypeFindTextbook')}</Button><Button aria-current={state.library === 'knowledge' ? 'page' : undefined} onClick={() => open('knowledge')}>{t('prototypeFindKnowledge')}</Button></nav> : <nav className={css.libraryCrumb} aria-label={t('prototypeLibraryNavigation')}><Button onClick={() => open(selected ? state.library : 'textbooks')}>← {t(selected ? 'prototypeBackList' : 'prototypeChooseContent')}</Button><span>{t(state.library === 'artifacts' ? 'prototypeMyCourses' : state.library === 'mistake' ? 'prototypeMyMistakes' : kinds[state.library])}</span></nav>}
    <div className={css.textbooks} hidden={state.library !== 'textbooks'}>{props.renderSlot('student.knowledge.textbooks', { subject: state.subject, maintenance: state.maintaining })}</div>
    {state.library === 'artifacts' ? <Artifacts {...shared} /> : state.library !== 'textbooks' && <>
      {selected ? <KnowledgeDetail key={`${selected.kind}:${selected.id}`} {...shared} selection={selected} /> : <>
        <div className={css.libraryTools}><label>{t('prototypeSearch')}<Input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label><label>{t('prototypeTextbookScope')}<select value={state.libraryScope} onChange={event => actions.filterTextbooks(event.target.value === 'all' ? 'all' : 'current')}><option value="current">{t('prototypeCurrentTextbooks')}</option><option value="all">{t('prototypeAllTextbooks')}</option></select></label></div>
        <div className={css.topicList}>{items.map(selection => { const content = learningContent(state, selection), node = state.knowledge.find(item => item.id === content.nodeId)!; return <Button key={selection.id} className={css.topicRow} aria-label={`${t(content.subject)} · ${content.title}`} onClick={() => { actions.browse(selection.kind, selection); setQuery('') }}><span className={css.badge}>{t(content.subject)}</span><span><strong>{content.title}</strong><small>{selection.kind === 'mistake' ? t('prototypeDue') : t(levels[node.level])}</small></span><span aria-hidden="true">→</span></Button> })}{!items.length && <p className={css.empty}>{t('prototypeNoLibraryItems')}</p>}</div>
      </>}
    </>}
    <footer className={css.libraryFooter}><LearningHistory {...shared} /><Button size="sm" onClick={() => { actions.navigate('settings'); props.openWorkbench() }}>{t('prototypeParentSettings')}</Button></footer>
    <p className={css.footnote}>{t('prototypeDemoNotice')}</p>
  </main>
}
function KnowledgeDetail(props: ViewProps & { selection: Selection }) {
  const { state, selection, actions, t } = props, content = learningContent(state, selection), node = state.knowledge.find(item => item.id === content.nodeId)!
  const mother = state.mothers.find(item => item.id === content.motherId), mistake = selection.kind === 'mistake' ? state.mistakes.find(item => item.id === selection.id) : undefined
  const relatedMothers = state.mothers.filter(item => item.nodeId === node.id), relatedMistakes = state.mistakes.filter(item => relatedMothers.some(m => m.id === item.motherId))
  const [editing, setEditing] = useState<'knowledge' | 'mother' | null>(null)
  const [notes, setNotes] = useState(node.notes), [source, setSource] = useState(node.source)
  const [draft, setDraft] = useState<Mother>(() => mother ?? { id: crypto.randomUUID(), nodeId: node.id, title: '', prompt: '', method: '', constraints: '', criteria: '', source: node.source, reviewed: false })
  return <article className={css.knowledgeDetail}>
    <p className={css.eyebrow}>{t(content.subject)} · {t(kinds[selection.kind])}</p><header className={css.identity}><h2>{content.title}</h2></header>
    <p className={css.muted}>{content.textbook}</p><div className={css.taskActions}><Button variant="primary" disabled={!content.reviewed} onClick={() => prepare(props, selection)}>{t(selection.kind === 'mother' ? 'prototypeStartMother' : selection.kind === 'mistake' ? 'prototypeReviewMistakes' : 'prototypeFromHere')}</Button><Button variant="outline" onClick={() => { actions.prepare(selection); props.openWorkbench() }}>{t('prototypeArrangeLearning')}</Button></div>
    {editing === 'knowledge' ? <form className={css.editor} onSubmit={event => { event.preventDefault(); actions.saveKnowledge(node.id, notes.trim(), source.trim()); setEditing(null) }}><h3>{t('prototypeImproveKnowledge')}</h3><label>{t('prototypeNotes')}<textarea required value={notes} onChange={event => setNotes(event.target.value)} /></label><label>{t('prototypeMaterialSource')}<Input required value={source} onChange={event => setSource(event.target.value)} /></label><p className={css.muted}>{t('prototypeDraftHelp')}</p><div className={css.taskActions}><Button type="submit" disabled={!notes.trim() || !source.trim()}>{t('prototypeSaveDraft')}</Button><Button onClick={() => setEditing(null)}>{t('prototypeCancel')}</Button></div></form> : editing === 'mother' ? <form className={css.editor} onSubmit={event => { event.preventDefault(); actions.saveMother(draft); actions.browse('mother', { kind: 'mother', id: draft.id }); setEditing(null) }}><h3>{t('prototypeImproveMother')}</h3>{motherFields.map(([field, label]) => <label key={field}>{t(label)}<textarea required value={draft[field]} onChange={event => setDraft({ ...draft, [field]: event.target.value })} /></label>)}<p className={css.muted}>{t('prototypeDraftHelp')}</p><div className={css.taskActions}><Button type="submit" disabled={motherFields.some(([field]) => !draft[field].trim())}>{t('prototypeSaveDraft')}</Button><Button onClick={() => setEditing(null)}>{t('prototypeCancel')}</Button></div></form> : <>
      {selection.kind === 'knowledge' ? <><section className={css.detailSection}><h3>{t('prototypeMaterialSource')}</h3><p>{node.source}</p><p>{node.notes}</p></section><section className={css.detailSection}><h3>{t('prototypePersonalProgress')}</h3><p>{t(levels[node.level])} · {node.evidence}</p>{node.prerequisite && <Button onClick={() => actions.browse('knowledge', { kind: 'knowledge', id: node.prerequisite! })}>{t('prototypePrerequisite')} · {state.knowledge.find(item => item.id === node.prerequisite)!.title}</Button>}</section></> : mother && <>
        <Button variant="outline" onClick={() => actions.browse('knowledge', { kind: 'knowledge', id: node.id })}>{t('prototypeLinkedKnowledge')} · {node.title}</Button>
        {mistake ? <section className={css.detailSection}><h3>{t('prototypeOriginalAttempt')}</h3><p>{mistake.date}</p><p>{mistake.prompt}</p><p>{t('prototypeOriginalAnswer')}：{mistake.answer}</p><p>{mistake.feedback}</p><Button onClick={() => actions.browse('mother', { kind: 'mother', id: mother.id })}>{t('prototypeLinkedMother')} · {mother.title}</Button></section> : <><section className={css.detailSection}><h3>{t('prototypeMotherPrompt')}</h3><p>{mother.prompt}</p><h3>{t('prototypeCoreMethod')}</h3><p>{mother.method}</p><details><summary>{t('prototypeMoreMethod')}</summary><p>{mother.constraints}</p><p>{mother.criteria}</p></details><p className={css.muted}>{mother.source}</p></section></>}
      </>}
      {!content.reviewed && <section className={css.detailSection}><p>{t('prototypePendingMaterial')}</p>{state.maintaining && <Button onClick={() => actions.review(selection)} disabled={selection.kind === 'mistake' || selection.kind === 'mother' && !node.reviewed}>{t('prototypeConfirmReview')}</Button>}</section>}
      {selection.kind === 'knowledge' && <section className={css.detailSection}><h3>{t('prototypeLearnMethod')}</h3>{relatedMothers.map(item => <Button key={item.id} variant="outline" onClick={() => actions.browse('mother', { kind: 'mother', id: item.id })}>{item.title} →</Button>)}{!relatedMothers.length && <p className={css.muted}>{t('prototypeMissingMother')}</p>}</section>}
      {!!relatedMistakes.length && selection.kind !== 'mistake' && <section className={css.detailSection}><h3>{t('prototypeMyMistakes')}</h3>{relatedMistakes.map(item => <Button key={item.id} onClick={() => actions.browse('mistake', { kind: 'mistake', id: item.id })}>{item.prompt} →</Button>)}</section>}
      {state.artifacts.some(item => item.nodeId === node.id) && <section className={css.detailSection}><h3>{t('prototypeLearnedHere')}</h3>{state.artifacts.filter(item => item.nodeId === node.id).map(item => <Button key={item.id} onClick={() => actions.inspectArtifact(item.id)}>{t(methods[item.method])} · {item.date} →</Button>)}</section>}
      {state.maintaining && <details className={css.maintenance}><summary>{t('prototypeMaintainMaterials')}</summary><div className={css.rowActions}>
        <Button onClick={() => { setNotes(node.notes); setSource(node.source); setEditing('knowledge') }}>{t('prototypeImproveKnowledge')}</Button>
        {mother && <Button onClick={() => { setDraft({ ...mother }); setEditing('mother') }}>{t('prototypeImproveMother')}</Button>}
        <Button onClick={() => { setDraft({ id: crypto.randomUUID(), nodeId: node.id, title: '', prompt: '', method: '', constraints: '', criteria: '', source: node.source, reviewed: false }); setEditing('mother') }}>{t('prototypeAddMother')}</Button>
      </div></details>}

    </>}
  </article>
}
function Artifacts(props: ViewProps) {
  const { state, actions, t } = props
  const [filter, setFilter] = useState<'all' | Method>('all')
  const items = state.artifacts.filter(item => (state.subject === 'all' || item.subject === state.subject) && (filter === 'all' || item.method === filter))
  const selected = items.find(item => item.id === state.artifactId)
  return <section className={css.content}>
    {selected ? <><Button className={css.backLink} onClick={() => actions.browse('artifacts')}>← {t('prototypeBackRecords')}</Button><ArtifactDetail {...props} artifact={selected} /></> : <>
      <p className={css.muted}>{t('prototypeArtifactsHelp')}</p><label>{t('prototypeArtifactType')}<select value={filter} onChange={event => setFilter(event.target.value === 'all' ? 'all' : event.target.value === 'lesson' ? 'lesson' : 'questions')}><option value="all">{t('prototypeAllArtifacts')}</option><option value="lesson">{t('prototypeLessonMethod')}</option><option value="questions">{t('prototypeQuestionMethod')}</option></select></label>
      {!items.length ? <p className={css.empty}>{t('prototypeNoArtifacts')}</p> : <div className={css.topicList}>{items.map(item => <Button key={item.id} className={css.topicRow} aria-label={`${t(item.subject)} · ${item.title} · ${t(methods[item.method])} · ${item.date}`} onClick={() => actions.inspectArtifact(item.id)}><span className={css.badge}>{t(item.subject)}</span><span><strong>{item.title}</strong><small>{t(methods[item.method])} · {item.date}</small></span><span aria-hidden="true">→</span></Button>)}</div>}
    </>}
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
