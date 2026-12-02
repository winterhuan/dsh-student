/** One selection connects the shelf, whole-lesson reader and source-backed concept map. */
import { useRef, useState } from 'react'
import type { PropsLocale, PropsRuntime, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import { Button, MarkdownText, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import type { KnowledgeBook, KnowledgeConcept, KnowledgeLesson, KnowledgePage, KnowledgeLessonSelection } from '../../knowledge/schema.ts'
import type { StudentSessionId } from '../../types.ts'
import { knowledgeAddress, type KnowledgeResource } from '../resource.ts'
import { NS, type Translate } from './copy.ts'
import css from './library.module.css'

type View = 'library' | 'reading' | 'map'
type Mode = 'read' | 'original'
type UseKnowledge = (address: string) => ResourceSnapshot<KnowledgeResource>
interface ReadProps { embedded?: boolean; sessionId: StudentSessionId; useResource: UseKnowledge; t: Translate; refresh: number; retry: () => void; startLesson?: ((sessionId: StudentSessionId, selection: KnowledgeLessonSelection, requestId: string) => Promise<void>) | undefined }
interface Selection { bookId: string; lessonId: string; conceptId?: string | undefined; pageId: string; mode: Mode; view: View }
const viewLabels = { library: 'overview', reading: 'guidedReading', map: 'knowledgeMap' } as const
const reviewed = (book: KnowledgeBook) => book.indexState === 'current' ? book.index : null
const conceptsFor = (book: KnowledgeBook, lessonId: string) => reviewed(book)?.concepts.filter(concept => concept.sources.some(source => source.lessonId === lessonId)) ?? []
const pageLabel = (page: KnowledgePage) => page.printedPage || String(page.position)

function Loading({ t }: { t: Translate }) { return <div className={css.loading} aria-busy="true" aria-label={t('loading')}><span className={css.spinner} /></div> }
function Failure({ t, retry, message }: { t: Translate; retry: () => void; message?: string | undefined }) { return <div className={css.notice} role="alert"><span>{message ?? t('failed')}</span><Button variant="outline" size="sm" onClick={retry}>{t('retry')}</Button></div> }

function SourceImage({ bookId, page, cover = false, ...props }: ReadProps & { bookId: string; page: KnowledgePage; cover?: boolean }) {
  const image = props.useResource(knowledgeAddress(props.sessionId, { kind: 'image', bookId, pageId: page.id, revision: page.revision, image: 'original', index: 0 }, props.refresh))
  if (image.status === 'failed') return cover ? <span>{props.t('original')}</span> : <Failure {...props} message={image.failure?.message} />
  return image.value?.kind === 'image' ? <img className={cover ? undefined : css.original} src={`data:${image.value.mediaType};base64,${image.value.data}`} alt={`${props.t('original')} · ${pageLabel(page)}`} /> : <Loading t={props.t} />
}

/** Remove only importer metadata; retain later subheadings and all source text. */
export function readingText(markdown: string, first: boolean) {
  let text = markdown.replace(/\n---\s*\n+印刷页码：[^\n]*\s*$/u, '')
  const heading = /^# ([^\n]*)\n+/u.exec(text)
  if (heading && (first || heading[1]!.includes('（续）'))) text = text.slice(heading[0].length)
  else if (heading) text = text.replace(/^# /u, '## ')
  const at = text.indexOf('\n## 原页注音\n')
  return { text: at === -1 ? text : text.slice(0, at), annotation: at === -1 ? '' : text.slice(at) }
}

function ReadingPage({ bookId, page, first, ...props }: ReadProps & { bookId: string; page: KnowledgePage; first: boolean }) {
  const resource = props.useResource(knowledgeAddress(props.sessionId, { kind: 'page', bookId, pageId: page.id, revision: page.revision }, props.refresh))
  const value = resource.value?.kind === 'page' ? resource.value : undefined
  const labels = { code: { copyLabel: props.t('copy'), copiedLabel: props.t('copied') }, footnotes: props.t('source') }
  const body = readingText(value?.markdown ?? '', first)
  const images = { resolve: (path: string) => value?.images?.[path] }
  return <section aria-label={`${props.t('page')} ${pageLabel(page)}`}>
    {resource.status === 'failed' && <Failure {...props} message={resource.failure?.message} />}
    {!value ? resource.status !== 'failed' && <Loading t={props.t} /> : !value.markdown ? <p className={css.notice}>{props.t('noText')}</p> : <>
      <MarkdownText text={body.text} omitHtml labels={labels} pathImages={images} />
      {body.annotation && <details className={css.annotations}><summary>{props.t('pronunciation')} · {pageLabel(page)}</summary><MarkdownText text={body.annotation} omitHtml labels={labels} pathImages={images} /></details>}
    </>}
  </section>
}

interface BookProps extends ReadProps { books: KnowledgeBook[]; book: KnowledgeBook; lesson?: KnowledgeLesson | undefined; concept?: KnowledgeConcept | undefined; selection: Selection; select: (next: Selection) => void }

function chooseLesson(props: BookProps, lesson: KnowledgeLesson, view = props.selection.view) {
  props.select({ bookId: props.book.book.id, lessonId: lesson.id, conceptId: conceptsFor(props.book, lesson.id)[0]?.id, pageId: lesson.pageIds[0]!, mode: 'read', view })
}
function chooseConcept(props: BookProps, concept: KnowledgeConcept, view = props.selection.view) {
  const source = concept.sources.find(source => source.lessonId === props.lesson?.id) ?? concept.sources[0]!
  props.select({ bookId: props.book.book.id, lessonId: source.lessonId, conceptId: concept.id, pageId: source.pageId, mode: 'read', view })
}
function sourceSelection(props: BookProps, source: KnowledgeConcept['sources'][number], mode: Mode) {
  props.select({ ...props.selection, lessonId: source.lessonId, pageId: source.pageId, mode, view: 'reading' })
}

function Outline(props: BookProps) {
  const { book, lesson, books, t } = props
  const lessons = reviewed(book)?.lessons ?? []
  return <aside className={css.outline}>
    <nav className={css.bookTabs} aria-label={t('library')}>{books.map(item => <Button key={item.book.id} variant={item.book.id === book.book.id ? 'primary' : 'outline'} aria-pressed={item.book.id === book.book.id} onClick={() => props.select(initialSelection(item, props.selection.view))}>{item.book.title}</Button>)}</nav>
    <nav className={css.tree} aria-label={t('catalog')}>
      <p className={css.eyebrow}>{t('catalog')}</p>
      {[...new Set(lessons.filter(item => !item.supplemental).map(item => item.unit))].map(unit => <details key={unit} className={css.unit} open={unit === lesson?.unit}>
        <summary>{unit}</summary>{lessons.filter(item => item.unit === unit && !item.supplemental).map(item => <button key={item.id} className={css.treeItem} aria-current={lesson?.id === item.id ? 'true' : undefined} onClick={() => chooseLesson(props, item)}>{item.title}</button>)}
      </details>)}
      {lessons.some(item => item.supplemental) && <details className={css.unit} open={lesson?.supplemental}><summary>{t('supplements')}</summary>{lessons.filter(item => item.supplemental).map(item => <button key={item.id} className={css.treeItem} aria-current={lesson?.id === item.id ? 'true' : undefined} onClick={() => chooseLesson(props, item)}>{item.title}</button>)}</details>}
    </nav>
  </aside>
}

function Reader(props: BookProps) {
  const { book, lesson, selection, select, t } = props
  const pages = lesson ? lesson.pageIds.flatMap(id => book.pages.filter(page => page.id === id)) : book.pages
  const source = pages.find(page => page.id === selection.pageId) ?? pages[0]
  const lessons = reviewed(book)?.lessons.filter(item => item.supplemental === lesson?.supplemental) ?? []
  const index = lessons.findIndex(item => item.id === lesson?.id)
  const mode = lesson ? selection.mode : 'original'
  return <article className={css.reader} aria-label={lesson?.title ?? t('sourceArchive')}>
    <header className={css.readerHead}><div><p className={css.eyebrow}>{book.book.title} / {lesson?.unit}</p><h2>{lesson?.title ?? t('sourceArchive')}</h2><p className={css.note}>{lesson && t('continuous')}</p></div>
      {lesson && <SegmentedControl id="knowledge-reader" label={t('mode')} value={mode} options={[{ value: 'read', label: t('read') }, { value: 'original', label: t('original') }]} onChange={mode => select({ ...selection, mode })} />}
    </header>
    {lesson && <div className={css.lessonNav}><Button variant="outline" size="sm" disabled={index <= 0} onClick={() => chooseLesson(props, lessons[index - 1]!)}>{t('previousLesson')}</Button><span className={css.note}>{index + 1} / {lessons.length} {t('lessons')}</span><Button variant="outline" size="sm" disabled={index >= lessons.length - 1} onClick={() => chooseLesson(props, lessons[index + 1]!)}>{t('nextLesson')}</Button></div>}
    <div className={css.pageBody} {...(lesson ? { role: 'tabpanel', id: `knowledge-reader-${mode}-panel`, 'aria-labelledby': `knowledge-reader-${mode}` } : {})}>
      {mode === 'original' ? source && <><label className={css.sourceSelect}>{t('sourcePages')}<select value={source.id} onChange={event => select({ ...selection, pageId: event.target.value })}>{pages.map(page => <option key={page.id} value={page.id}>{t('page')} {pageLabel(page)}</option>)}</select></label><SourceImage key={`${book.book.id}:${source.id}:${source.revision}`} {...props} bookId={book.book.id} page={source} /></> : <>
        <div className={css.markdown}>{pages.map((page, index) => <ReadingPage key={`${book.book.id}:${page.id}:${page.revision}`} {...props} bookId={book.book.id} page={page} first={index === 0} />)}</div>
        <div className={css.sourceFooter}><span>{t('sourcePages')}</span>{pages.map(page => <button key={page.id} onClick={() => select({ ...selection, pageId: page.id, mode: 'original' })}>{pageLabel(page)}</button>)}</div>
      </>}
    </div>
  </article>
}

function Inspector(props: BookProps) {
  const { book, lesson, concept, t, selection, select } = props
  const concepts = reviewed(book)?.concepts ?? []
  return <aside className={css.inspector}>
    {!props.embedded && lesson && !lesson.supplemental && <StartLesson key={`${props.sessionId}:${book.book.id}:${lesson.id}:${book.index?.review.candidateSha256}`} {...props} lesson={lesson} />}
    <div className={css.pageConcepts}><p className={css.eyebrow}>{t('associated')}</p>{conceptsFor(book, lesson?.id ?? '').map(item => <Button key={item.id} size="sm" variant={concept?.id === item.id ? 'primary' : 'outline'} onClick={() => chooseConcept(props, item)}>{item.name}</Button>)}</div>
    {concept && selection.view === 'reading' && <Button variant="outline" className={css.mapAction} onClick={() => select({ ...selection, view: 'map' })}>{t('exploreMap')} →</Button>}
    {!concept ? <p className={css.note}>{t('noAssociation')}</p> : <div className={css.knowledgeDetail}>
      <p className={css.eyebrow}>{t('selected')}</p><h2>{concept.name}</h2>
      <div className={css.detailGroup}><h3>{t('definition')}</h3><p>{concept.definition}</p></div>
      <div className={css.example}><h3>{t('example')}</h3><p>{concept.example}</p></div>
      <div className={css.detailGroup}><h3>{t('relations')}</h3><p className={css.note}>{t('basis')} · {concept.foundation}</p>{concept.related.map(id => concepts.find(item => item.id === id)!).map(item => <button key={item.id} className={css.relation} onClick={() => chooseConcept(props, item)}>{item.name}<span aria-hidden="true">↗</span></button>)}</div>
      {concept.sources.map(source => <div className={css.sourceCard} key={`${source.lessonId}:${source.pageId}`}><strong>{reviewed(book)?.lessons.find(item => item.id === source.lessonId)?.title}</strong><Button variant="outline" size="sm" onClick={() => sourceSelection(props, source, 'read')}>{t('viewSource')}</Button><button className={css.relation} onClick={() => sourceSelection(props, source, 'original')}>{t('original')} · {pageLabel(book.pages.find(item => item.id === source.pageId)!)}</button></div>)}
      <p className={css.note}>{t('associationNote')}</p>
    </div>}
  </aside>
}

function StartLesson({ book, lesson, sessionId, startLesson, t }: BookProps & { lesson: KnowledgeLesson }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef<string | null>(null)
  const busy = useRef(false)
  const available = !!startLesson && book.indexState === 'current' && lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent))
  async function start() {
    if (!available || busy.current) return
    busy.current = true; setPending(true); setError('')
    requestId.current ??= crypto.randomUUID()
    try { await startLesson!(sessionId, { bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index!.review.candidateSha256 }, requestId.current) }
    catch (reason) { setError(reason instanceof Error ? reason.message : t('startFailed')) }
    finally { busy.current = false; setPending(false) }
  }
  return <div className={css.detailGroup}><Button disabled={!available || pending} onClick={() => { void start() }}>{t(pending ? 'starting' : 'startLesson')}</Button>
    {!available && <p className={css.note}>{t(startLesson ? 'proofreadFirst' : 'learningSessionRequired')}</p>}
    {error && <p role="alert">{error}</p>}
  </div>
}

function ConceptMap(props: BookProps) {
  const { book, lesson, concept, t } = props
  return <section className={css.lessonMap} aria-label={t('knowledgeMap')}><header><p className={css.eyebrow}>{lesson?.unit}</p><h2>{lesson?.title}</h2><p className={css.note}>{t('lessonMapHelp')}</p></header>
    {!concept ? <div className={css.emptyMap}><p>{t('noAssociation')}</p><Button variant="outline" onClick={() => props.select({ ...props.selection, view: 'reading' })}>{t('viewLesson')}</Button></div> : <div className={css.graphArea}><div className={css.graph}>
      <div className={css.graphFoundation}><span>{t('basis')}</span><h3>{concept.foundation}</h3></div><div className={css.connector} aria-hidden="true" />
      <div className={css.graphCenter}><p>{t('knowledge')}</p><h2>{concept.name}</h2><p>{concept.definition}</p></div>
      {concept.related.length > 0 && <><div className={css.connector} aria-hidden="true" /><div className={css.graphBranches}>{concept.related.map(id => reviewed(book)!.concepts.find(item => item.id === id)!).map(item => <button key={item.id} onClick={() => chooseConcept(props, item)}><span>{t('related')}</span><h3>{item.name}</h3><span aria-hidden="true">↗</span></button>)}</div></>}
      {concept.sources.map(source => <button key={`${source.lessonId}:${source.pageId}`} className={css.graphSource} onClick={() => sourceSelection(props, source, 'read')}><span>{t('linkedLessons')}</span><strong>{reviewed(book)?.lessons.find(item => item.id === source.lessonId)?.title}</strong><span>{t('viewLesson')} →</span></button>)}
    </div><p className={css.note}>{t('associationNote')}</p></div>}
  </section>
}

function Shelf(props: BookProps) {
  const { books, book, t } = props
  const Concepts = props.embedded ? 'details' : 'section'
  const own = reviewed(book)?.lessons.filter(item => !item.supplemental) ?? []
  return <div><header className={css.libraryToolbar}><div><h2>{t('books')}</h2><p className={css.note}>{t('shelfHelp')}</p></div></header>
    <div className={css.shelf}>{books.map(item => { const chapters = reviewed(item)?.lessons.filter(lesson => !lesson.supplemental) ?? []; return <button key={item.book.id} className={css.bookCard} aria-pressed={book.book.id === item.book.id} onClick={() => props.select(initialSelection(item))}>
      {item.pages[0] && <SourceImage {...props} bookId={item.book.id} page={item.pages[0]} cover />}<div><p className={css.eyebrow}>{item.book.subject === 'other' ? '' : t(item.book.subject)}</p><h2>{item.book.title}</h2><p className={css.note}>{new Set(chapters.map(item => item.unit)).size} {t('unitCount')} · {chapters.length} {t('lessons')}</p><span>{t('selectBook')} ↓</span></div>
    </button> })}</div>
    <Concepts className={props.embedded ? css.foldedConcepts : css.libraryConcepts} aria-label={t('bookConcepts')}>{props.embedded ? <summary>{t('bookConcepts')} · {reviewed(book)?.concepts.length ?? 0}</summary> : <div><h3>{t('bookConcepts')}</h3><p className={css.note}>{t('conceptEntryHelp')}</p></div>}<div className={css.topicStrip}>{reviewed(book)?.concepts.map(item => <Button key={item.id} variant="outline" onClick={() => chooseConcept(props, item, 'map')}>{item.name} ↗</Button>)}</div></Concepts>
    <div className={css.libraryToolbar}><h2>{book.book.title}</h2><span className={css.note}>{t('catalog')}</span></div>
    <div className={css.unitShelves}>{[...new Set(own.map(item => item.unit))].map((unit, index) => <section className={css.unitShelf} key={unit}><header><span className={css.unitNumber}>{String(index + 1).padStart(2, '0')}</span><h3>{unit}</h3></header><div>{own.filter(item => item.unit === unit).map(item => <button key={item.id} className={css.lessonRow} onClick={() => chooseLesson(props, item, 'reading')}><span>{item.title}</span><span className={css.note}>{conceptsFor(book, item.id).map(item => item.name).join(' · ')}</span><span aria-hidden="true">→</span></button>)}</div></section>)}</div>
    {reviewed(book)?.lessons.some(item => item.supplemental) && <details className={css.supplements}><summary>{t('supplements')}</summary>{reviewed(book)?.lessons.filter(item => item.supplemental).map(item => <button key={item.id} className={css.relation} onClick={() => chooseLesson(props, item, 'reading')}>{item.title} →</button>)}</details>}
    {!reviewed(book) && <Button variant="outline" onClick={() => props.select({ ...props.selection, view: 'reading', mode: 'original' })}>{t('sourceArchive')}</Button>}
  </div>
}

function initialSelection(book: KnowledgeBook, view: View = 'library'): Selection {
  const index = reviewed(book), lesson = index?.lessons.find(item => !item.supplemental) ?? index?.lessons[0]
  return { bookId: book.book.id, lessonId: lesson?.id ?? '', conceptId: lesson && conceptsFor(book, lesson.id)[0]?.id, pageId: lesson?.pageIds[0] ?? book.pages[0]?.id ?? '', mode: 'read', view }
}

/** Tested independently of DSH's shell; all reads still use the native resource seat. */
export function KnowledgeContent(props: ReadProps & { books: KnowledgeBook[] }) {
  const { books, t } = props
  const [stored, setSelection] = useState<Selection>(() => initialSelection(books[0]!))
  const top = useRef<HTMLDivElement>(null)
  const select = (next: Selection) => { setSelection(next); top.current?.parentElement?.scrollTo?.({ top: 0 }) }
  const [query, setQuery] = useState('')
  const book = books.find(item => item.book.id === stored.bookId) ?? books[0]!
  const selection = book.book.id === stored.bookId ? stored : initialSelection(book)
  const lesson = reviewed(book)?.lessons.find(item => item.id === selection.lessonId) ?? reviewed(book)?.lessons.find(item => !item.supplemental)
  const concept = conceptsFor(book, lesson?.id ?? '').find(item => item.id === selection.conceptId) ?? conceptsFor(book, lesson?.id ?? '')[0]
  const context: BookProps = { ...props, book, lesson, concept, selection, select }
  const text = query.trim().toLocaleLowerCase()
  const matches = (value: string) => value.toLocaleLowerCase().includes(text)
  const results = text ? books.flatMap(item => {
    const base = { ...context, book: item }
    return [
      ...(matches(item.book.title) ? [{ id: `book:${item.book.id}`, label: item.book.title, open: () => select(initialSelection(item)) }] : []),
      ...(reviewed(item)?.lessons.filter(lesson => matches(`${lesson.title} ${lesson.unit}`)).map(lesson => ({ id: `${item.book.id}:${lesson.id}`, label: `${item.book.title} · ${lesson.unit} · ${lesson.title}`, open: () => chooseLesson(base, lesson, 'reading') })) ?? []),
      ...(reviewed(item)?.concepts.filter(concept => matches(`${concept.name} ${concept.definition}`)).map(concept => ({ id: `${item.book.id}:concept:${concept.id}`, label: `${item.book.title} · ${concept.name}`, open: () => chooseConcept(base, concept, 'map') })) ?? []),
    ]
  }) : []
  return <div ref={top}>
    <header className={css.header}>{!props.embedded && <div className={css.heading}><h1>{t('title')}</h1><p>{t('subtitle')}</p></div>}<label className={css.search}>{t('search')}<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label></header>
    {text && <section className={css.searchResults} aria-label={t('searchResults')}><Button variant="outline" size="sm" onClick={() => setQuery('')}>{t('clear')}</Button>{results.length ? results.map(result => <button key={result.id} className={css.relation} onClick={() => { result.open(); setQuery('') }}>{result.label} →</button>) : <p>{t('searchEmpty')}</p>}</section>}
    {(!props.embedded || selection.view !== 'library') && <div className={css.combinedNav}><SegmentedControl id="knowledge-library" label={t('libraryView')} value={selection.view} options={Object.entries(viewLabels).map(([value, label]) => ({ value: value as View, label: t(label) }))} onChange={view => select({ ...selection, view })} /></div>}
    {book.indexState !== 'current' && <p className={css.notice} role="status">{t(book.indexState)}</p>}
    {selection.view !== 'library' && <nav className={css.breadcrumb} aria-label={t('currentLocation')}><button onClick={() => select({ ...selection, view: 'library' })}>{t('books')}</button><span>/</span><span>{book.book.title}</span><span>/</span><span>{lesson?.unit}</span><span>/</span><strong>{lesson?.title}</strong></nav>}
    <div role={props.embedded && selection.view === 'library' ? undefined : 'tabpanel'} id={`knowledge-library-${selection.view}-panel`} aria-labelledby={props.embedded && selection.view === 'library' ? undefined : `knowledge-library-${selection.view}`}>
      {selection.view === 'library' ? <Shelf {...context} /> : <div className={css.workbench}><Outline {...context} />{selection.view === 'reading' ? <Reader {...context} /> : <ConceptMap {...context} />}<Inspector {...context} /></div>}
    </div>
  </div>
}

type Props = PropsRuntime<'main'> & PropsLocale<typeof NS> & PropsRenderSlots<'student.knowledge.tools'> & Pick<ReadProps, 'startLesson' | 'embedded'> & { subject?: import('../../curriculum.ts').CurriculumSubject | 'all'; maintenance?: boolean; workspaceSessionId?: StudentSessionId }
export function KnowledgeLibrary({ t, useSessions, useResource, renderSlot, startLesson, embedded, subject, maintenance, workspaceSessionId }: Props) {
  const sessions = useSessions(state => state.ids.map(id => state.byId[id]!).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && (!item.projectionValues?.agentPreset || item.projectionValues.agentPreset === 'student')), (a, b) => a.length === b.length && a.every((item, index) => item === b[index]))
  const [workspace, setWorkspace] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [toolsOpen, setToolsOpen] = useState(false)
  const workspaces = sessions.filter((item, index) => sessions.findIndex(other => other.cwd === item.cwd) === index)
  const session = workspaceSessionId ? sessions.find(item => item.id === workspaceSessionId) : workspaces.find(item => item.cwd === workspace) ?? workspaces[0]
  const catalog = useResource<'student-knowledge'>(session ? knowledgeAddress(session.id, { kind: 'catalog' }, refresh) : '')
  const books = catalog.value?.kind === 'catalog' ? catalog.value.books.filter(item => !subject || subject === 'all' || item.book.subject === subject) : undefined
  const retry = () => setRefresh(value => value + 1)
  const Container = embedded ? 'section' : 'main'
  return <Container className={css.root} aria-label={t('title')}>
    <div className={css.workspace}>{!workspaceSessionId && <label>{t('workspace')}<select value={session?.cwd ?? ''} onChange={event => { setWorkspace(event.target.value); setToolsOpen(false) }}>{workspaces.map(item => <option key={item.id} value={item.cwd}>{item.cwd}</option>)}</select></label>}<Button variant="outline" size="sm" onClick={retry}>{t('refresh')}</Button></div>
    {!session ? <p>{t('noWorkspace')}</p> : <>
      {catalog.status === 'failed' && <Failure t={t} retry={retry} message={catalog.failure?.message} />}
      {!books ? catalog.status !== 'failed' && <Loading t={t} /> : books.length ? <KnowledgeContent key={session.cwd} {...(embedded ? { embedded } : {})} books={books} useResource={useResource<'student-knowledge'>} {...{ sessionId: session.id, t, refresh, retry }} startLesson={session.projectionValues?.agentPreset === 'student' ? startLesson : undefined} /> : <p className={css.notice}>{t('empty')}</p>}
      {(!embedded || maintenance) && <details className={css.tools} open={toolsOpen} onToggle={event => setToolsOpen(event.currentTarget.open)}><summary>{t('manage')} · {t('progress')}</summary><div><p className={css.note}>{t('managementHelp')}</p>{toolsOpen && renderSlot('student.knowledge.tools', { sessionId: session.id })}</div></details>}
    </>}
  </Container>
}
