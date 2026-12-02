import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** One selection connects the shelf, whole-lesson reader and source-backed concept map. */
import { useRef, useState } from 'react';
import { Button, MarkdownText, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives';
import { knowledgeAddress } from "../resource.js";
import css from './library.module.css';
const viewLabels = { library: 'overview', reading: 'guidedReading', map: 'knowledgeMap' };
const reviewed = (book) => book.indexState === 'current' ? book.index : null;
const conceptsFor = (book, lessonId) => reviewed(book)?.concepts.filter(concept => concept.sources.some(source => source.lessonId === lessonId)) ?? [];
const pageLabel = (page) => page.printedPage || String(page.position);
function Loading({ t }) { return _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('loading'), children: _jsx("span", { className: css.spinner }) }); }
function Failure({ t, retry, message }) { return _jsxs("div", { className: css.notice, role: "alert", children: [_jsx("span", { children: message ?? t('failed') }), _jsx(Button, { variant: "outline", size: "sm", onClick: retry, children: t('retry') })] }); }
function SourceImage({ bookId, page, cover = false, ...props }) {
    const image = props.useResource(knowledgeAddress(props.sessionId, { kind: 'image', bookId, pageId: page.id, revision: page.revision, image: 'original', index: 0 }, props.refresh));
    if (image.status === 'failed')
        return cover ? _jsx("span", { children: props.t('original') }) : _jsx(Failure, { ...props, message: image.failure?.message });
    return image.value?.kind === 'image' ? _jsx("img", { className: cover ? undefined : css.original, src: `data:${image.value.mediaType};base64,${image.value.data}`, alt: `${props.t('original')} · ${pageLabel(page)}` }) : _jsx(Loading, { t: props.t });
}
/** Remove only importer metadata; retain later subheadings and all source text. */
export function readingText(markdown, first) {
    let text = markdown.replace(/\n---\s*\n+印刷页码：[^\n]*\s*$/u, '');
    const heading = /^# ([^\n]*)\n+/u.exec(text);
    if (heading && (first || heading[1].includes('（续）')))
        text = text.slice(heading[0].length);
    else if (heading)
        text = text.replace(/^# /u, '## ');
    const at = text.indexOf('\n## 原页注音\n');
    return { text: at === -1 ? text : text.slice(0, at), annotation: at === -1 ? '' : text.slice(at) };
}
function ReadingPage({ bookId, page, first, ...props }) {
    const resource = props.useResource(knowledgeAddress(props.sessionId, { kind: 'page', bookId, pageId: page.id, revision: page.revision }, props.refresh));
    const value = resource.value?.kind === 'page' ? resource.value : undefined;
    const labels = { code: { copyLabel: props.t('copy'), copiedLabel: props.t('copied') }, footnotes: props.t('source') };
    const body = readingText(value?.markdown ?? '', first);
    const images = { resolve: (path) => value?.images?.[path] };
    return _jsxs("section", { "aria-label": `${props.t('page')} ${pageLabel(page)}`, children: [resource.status === 'failed' && _jsx(Failure, { ...props, message: resource.failure?.message }), !value ? resource.status !== 'failed' && _jsx(Loading, { t: props.t }) : !value.markdown ? _jsx("p", { className: css.notice, children: props.t('noText') }) : _jsxs(_Fragment, { children: [_jsx(MarkdownText, { text: body.text, omitHtml: true, labels: labels, pathImages: images }), body.annotation && _jsxs("details", { className: css.annotations, children: [_jsxs("summary", { children: [props.t('pronunciation'), " \u00B7 ", pageLabel(page)] }), _jsx(MarkdownText, { text: body.annotation, omitHtml: true, labels: labels, pathImages: images })] })] })] });
}
function chooseLesson(props, lesson, view = props.selection.view) {
    props.select({ bookId: props.book.book.id, lessonId: lesson.id, conceptId: conceptsFor(props.book, lesson.id)[0]?.id, pageId: lesson.pageIds[0], mode: 'read', view });
}
function chooseConcept(props, concept, view = props.selection.view) {
    const source = concept.sources.find(source => source.lessonId === props.lesson?.id) ?? concept.sources[0];
    props.select({ bookId: props.book.book.id, lessonId: source.lessonId, conceptId: concept.id, pageId: source.pageId, mode: 'read', view });
}
function sourceSelection(props, source, mode) {
    props.select({ ...props.selection, lessonId: source.lessonId, pageId: source.pageId, mode, view: 'reading' });
}
function Outline(props) {
    const { book, lesson, books, t } = props;
    const lessons = reviewed(book)?.lessons ?? [];
    return _jsxs("aside", { className: css.outline, children: [_jsx("nav", { className: css.bookTabs, "aria-label": t('library'), children: books.map(item => _jsx(Button, { variant: item.book.id === book.book.id ? 'primary' : 'outline', "aria-pressed": item.book.id === book.book.id, onClick: () => props.select(initialSelection(item, props.selection.view)), children: item.book.title }, item.book.id)) }), _jsxs("nav", { className: css.tree, "aria-label": t('catalog'), children: [_jsx("p", { className: css.eyebrow, children: t('catalog') }), [...new Set(lessons.filter(item => !item.supplemental).map(item => item.unit))].map(unit => _jsxs("details", { className: css.unit, open: unit === lesson?.unit, children: [_jsx("summary", { children: unit }), lessons.filter(item => item.unit === unit && !item.supplemental).map(item => _jsx("button", { className: css.treeItem, "aria-current": lesson?.id === item.id ? 'true' : undefined, onClick: () => chooseLesson(props, item), children: item.title }, item.id))] }, unit)), lessons.some(item => item.supplemental) && _jsxs("details", { className: css.unit, open: lesson?.supplemental, children: [_jsx("summary", { children: t('supplements') }), lessons.filter(item => item.supplemental).map(item => _jsx("button", { className: css.treeItem, "aria-current": lesson?.id === item.id ? 'true' : undefined, onClick: () => chooseLesson(props, item), children: item.title }, item.id))] })] })] });
}
function Reader(props) {
    const { book, lesson, selection, select, t } = props;
    const pages = lesson ? lesson.pageIds.flatMap(id => book.pages.filter(page => page.id === id)) : book.pages;
    const source = pages.find(page => page.id === selection.pageId) ?? pages[0];
    const lessons = reviewed(book)?.lessons.filter(item => item.supplemental === lesson?.supplemental) ?? [];
    const index = lessons.findIndex(item => item.id === lesson?.id);
    const mode = lesson ? selection.mode : 'original';
    return _jsxs("article", { className: css.reader, "aria-label": lesson?.title ?? t('sourceArchive'), children: [_jsxs("header", { className: css.readerHead, children: [_jsxs("div", { children: [_jsxs("p", { className: css.eyebrow, children: [book.book.title, " / ", lesson?.unit] }), _jsx("h2", { children: lesson?.title ?? t('sourceArchive') }), _jsx("p", { className: css.note, children: lesson && t('continuous') })] }), lesson && _jsx(SegmentedControl, { id: "knowledge-reader", label: t('mode'), value: mode, options: [{ value: 'read', label: t('read') }, { value: 'original', label: t('original') }], onChange: mode => select({ ...selection, mode }) })] }), lesson && _jsxs("div", { className: css.lessonNav, children: [_jsx(Button, { variant: "outline", size: "sm", disabled: index <= 0, onClick: () => chooseLesson(props, lessons[index - 1]), children: t('previousLesson') }), _jsxs("span", { className: css.note, children: [index + 1, " / ", lessons.length, " ", t('lessons')] }), _jsx(Button, { variant: "outline", size: "sm", disabled: index >= lessons.length - 1, onClick: () => chooseLesson(props, lessons[index + 1]), children: t('nextLesson') })] }), _jsx("div", { className: css.pageBody, ...(lesson ? { role: 'tabpanel', id: `knowledge-reader-${mode}-panel`, 'aria-labelledby': `knowledge-reader-${mode}` } : {}), children: mode === 'original' ? source && _jsxs(_Fragment, { children: [_jsxs("label", { className: css.sourceSelect, children: [t('sourcePages'), _jsx("select", { value: source.id, onChange: event => select({ ...selection, pageId: event.target.value }), children: pages.map(page => _jsxs("option", { value: page.id, children: [t('page'), " ", pageLabel(page)] }, page.id)) })] }), _jsx(SourceImage, { ...props, bookId: book.book.id, page: source }, `${book.book.id}:${source.id}:${source.revision}`)] }) : _jsxs(_Fragment, { children: [_jsx("div", { className: css.markdown, children: pages.map((page, index) => _jsx(ReadingPage, { ...props, bookId: book.book.id, page: page, first: index === 0 }, `${book.book.id}:${page.id}:${page.revision}`)) }), _jsxs("div", { className: css.sourceFooter, children: [_jsx("span", { children: t('sourcePages') }), pages.map(page => _jsx("button", { onClick: () => select({ ...selection, pageId: page.id, mode: 'original' }), children: pageLabel(page) }, page.id))] })] }) })] });
}
function Inspector(props) {
    const { book, lesson, concept, t, selection, select } = props;
    const concepts = reviewed(book)?.concepts ?? [];
    return _jsxs("aside", { className: css.inspector, children: [!props.embedded && lesson && !lesson.supplemental && _jsx(StartLesson, { ...props, lesson: lesson }, `${props.sessionId}:${book.book.id}:${lesson.id}:${book.index?.review.candidateSha256}`), _jsxs("div", { className: css.pageConcepts, children: [_jsx("p", { className: css.eyebrow, children: t('associated') }), conceptsFor(book, lesson?.id ?? '').map(item => _jsx(Button, { size: "sm", variant: concept?.id === item.id ? 'primary' : 'outline', onClick: () => chooseConcept(props, item), children: item.name }, item.id))] }), concept && selection.view === 'reading' && _jsxs(Button, { variant: "outline", className: css.mapAction, onClick: () => select({ ...selection, view: 'map' }), children: [t('exploreMap'), " \u2192"] }), !concept ? _jsx("p", { className: css.note, children: t('noAssociation') }) : _jsxs("div", { className: css.knowledgeDetail, children: [_jsx("p", { className: css.eyebrow, children: t('selected') }), _jsx("h2", { children: concept.name }), _jsxs("div", { className: css.detailGroup, children: [_jsx("h3", { children: t('definition') }), _jsx("p", { children: concept.definition })] }), _jsxs("div", { className: css.example, children: [_jsx("h3", { children: t('example') }), _jsx("p", { children: concept.example })] }), _jsxs("div", { className: css.detailGroup, children: [_jsx("h3", { children: t('relations') }), _jsxs("p", { className: css.note, children: [t('basis'), " \u00B7 ", concept.foundation] }), concept.related.map(id => concepts.find(item => item.id === id)).map(item => _jsxs("button", { className: css.relation, onClick: () => chooseConcept(props, item), children: [item.name, _jsx("span", { "aria-hidden": "true", children: "\u2197" })] }, item.id))] }), concept.sources.map(source => _jsxs("div", { className: css.sourceCard, children: [_jsx("strong", { children: reviewed(book)?.lessons.find(item => item.id === source.lessonId)?.title }), _jsx(Button, { variant: "outline", size: "sm", onClick: () => sourceSelection(props, source, 'read'), children: t('viewSource') }), _jsxs("button", { className: css.relation, onClick: () => sourceSelection(props, source, 'original'), children: [t('original'), " \u00B7 ", pageLabel(book.pages.find(item => item.id === source.pageId))] })] }, `${source.lessonId}:${source.pageId}`)), _jsx("p", { className: css.note, children: t('associationNote') })] })] });
}
function StartLesson({ book, lesson, sessionId, startLesson, t }) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const requestId = useRef(null);
    const busy = useRef(false);
    const available = !!startLesson && book.indexState === 'current' && lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent));
    async function start() {
        if (!available || busy.current)
            return;
        busy.current = true;
        setPending(true);
        setError('');
        requestId.current ??= crypto.randomUUID();
        try {
            await startLesson(sessionId, { bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index.review.candidateSha256 }, requestId.current);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('startFailed'));
        }
        finally {
            busy.current = false;
            setPending(false);
        }
    }
    return _jsxs("div", { className: css.detailGroup, children: [_jsx(Button, { disabled: !available || pending, onClick: () => { void start(); }, children: t(pending ? 'starting' : 'startLesson') }), !available && _jsx("p", { className: css.note, children: t(startLesson ? 'proofreadFirst' : 'learningSessionRequired') }), error && _jsx("p", { role: "alert", children: error })] });
}
function ConceptMap(props) {
    const { book, lesson, concept, t } = props;
    return _jsxs("section", { className: css.lessonMap, "aria-label": t('knowledgeMap'), children: [_jsxs("header", { children: [_jsx("p", { className: css.eyebrow, children: lesson?.unit }), _jsx("h2", { children: lesson?.title }), _jsx("p", { className: css.note, children: t('lessonMapHelp') })] }), !concept ? _jsxs("div", { className: css.emptyMap, children: [_jsx("p", { children: t('noAssociation') }), _jsx(Button, { variant: "outline", onClick: () => props.select({ ...props.selection, view: 'reading' }), children: t('viewLesson') })] }) : _jsxs("div", { className: css.graphArea, children: [_jsxs("div", { className: css.graph, children: [_jsxs("div", { className: css.graphFoundation, children: [_jsx("span", { children: t('basis') }), _jsx("h3", { children: concept.foundation })] }), _jsx("div", { className: css.connector, "aria-hidden": "true" }), _jsxs("div", { className: css.graphCenter, children: [_jsx("p", { children: t('knowledge') }), _jsx("h2", { children: concept.name }), _jsx("p", { children: concept.definition })] }), concept.related.length > 0 && _jsxs(_Fragment, { children: [_jsx("div", { className: css.connector, "aria-hidden": "true" }), _jsx("div", { className: css.graphBranches, children: concept.related.map(id => reviewed(book).concepts.find(item => item.id === id)).map(item => _jsxs("button", { onClick: () => chooseConcept(props, item), children: [_jsx("span", { children: t('related') }), _jsx("h3", { children: item.name }), _jsx("span", { "aria-hidden": "true", children: "\u2197" })] }, item.id)) })] }), concept.sources.map(source => _jsxs("button", { className: css.graphSource, onClick: () => sourceSelection(props, source, 'read'), children: [_jsx("span", { children: t('linkedLessons') }), _jsx("strong", { children: reviewed(book)?.lessons.find(item => item.id === source.lessonId)?.title }), _jsxs("span", { children: [t('viewLesson'), " \u2192"] })] }, `${source.lessonId}:${source.pageId}`))] }), _jsx("p", { className: css.note, children: t('associationNote') })] })] });
}
function Shelf(props) {
    const { books, book, t } = props;
    const Concepts = props.embedded ? 'details' : 'section';
    const own = reviewed(book)?.lessons.filter(item => !item.supplemental) ?? [];
    return _jsxs("div", { children: [_jsx("header", { className: css.libraryToolbar, children: _jsxs("div", { children: [_jsx("h2", { children: t('books') }), _jsx("p", { className: css.note, children: t('shelfHelp') })] }) }), _jsx("div", { className: css.shelf, children: books.map(item => {
                    const chapters = reviewed(item)?.lessons.filter(lesson => !lesson.supplemental) ?? [];
                    return _jsxs("button", { className: css.bookCard, "aria-pressed": book.book.id === item.book.id, onClick: () => props.select(initialSelection(item)), children: [item.pages[0] && _jsx(SourceImage, { ...props, bookId: item.book.id, page: item.pages[0], cover: true }), _jsxs("div", { children: [_jsx("p", { className: css.eyebrow, children: item.book.subject === 'other' ? '' : t(item.book.subject) }), _jsx("h2", { children: item.book.title }), _jsxs("p", { className: css.note, children: [new Set(chapters.map(item => item.unit)).size, " ", t('unitCount'), " \u00B7 ", chapters.length, " ", t('lessons')] }), _jsxs("span", { children: [t('selectBook'), " \u2193"] })] })] }, item.book.id);
                }) }), _jsxs(Concepts, { className: props.embedded ? css.foldedConcepts : css.libraryConcepts, "aria-label": t('bookConcepts'), children: [props.embedded ? _jsxs("summary", { children: [t('bookConcepts'), " \u00B7 ", reviewed(book)?.concepts.length ?? 0] }) : _jsxs("div", { children: [_jsx("h3", { children: t('bookConcepts') }), _jsx("p", { className: css.note, children: t('conceptEntryHelp') })] }), _jsx("div", { className: css.topicStrip, children: reviewed(book)?.concepts.map(item => _jsxs(Button, { variant: "outline", onClick: () => chooseConcept(props, item, 'map'), children: [item.name, " \u2197"] }, item.id)) })] }), _jsxs("div", { className: css.libraryToolbar, children: [_jsx("h2", { children: book.book.title }), _jsx("span", { className: css.note, children: t('catalog') })] }), _jsx("div", { className: css.unitShelves, children: [...new Set(own.map(item => item.unit))].map((unit, index) => _jsxs("section", { className: css.unitShelf, children: [_jsxs("header", { children: [_jsx("span", { className: css.unitNumber, children: String(index + 1).padStart(2, '0') }), _jsx("h3", { children: unit })] }), _jsx("div", { children: own.filter(item => item.unit === unit).map(item => _jsxs("button", { className: css.lessonRow, onClick: () => chooseLesson(props, item, 'reading'), children: [_jsx("span", { children: item.title }), _jsx("span", { className: css.note, children: conceptsFor(book, item.id).map(item => item.name).join(' · ') }), _jsx("span", { "aria-hidden": "true", children: "\u2192" })] }, item.id)) })] }, unit)) }), reviewed(book)?.lessons.some(item => item.supplemental) && _jsxs("details", { className: css.supplements, children: [_jsx("summary", { children: t('supplements') }), reviewed(book)?.lessons.filter(item => item.supplemental).map(item => _jsxs("button", { className: css.relation, onClick: () => chooseLesson(props, item, 'reading'), children: [item.title, " \u2192"] }, item.id))] }), !reviewed(book) && _jsx(Button, { variant: "outline", onClick: () => props.select({ ...props.selection, view: 'reading', mode: 'original' }), children: t('sourceArchive') })] });
}
function initialSelection(book, view = 'library') {
    const index = reviewed(book), lesson = index?.lessons.find(item => !item.supplemental) ?? index?.lessons[0];
    return { bookId: book.book.id, lessonId: lesson?.id ?? '', conceptId: lesson && conceptsFor(book, lesson.id)[0]?.id, pageId: lesson?.pageIds[0] ?? book.pages[0]?.id ?? '', mode: 'read', view };
}
/** Tested independently of DSH's shell; all reads still use the native resource seat. */
export function KnowledgeContent(props) {
    const { books, t } = props;
    const [stored, setSelection] = useState(() => initialSelection(books[0]));
    const top = useRef(null);
    const select = (next) => { setSelection(next); top.current?.parentElement?.scrollTo?.({ top: 0 }); };
    const [query, setQuery] = useState('');
    const book = books.find(item => item.book.id === stored.bookId) ?? books[0];
    const selection = book.book.id === stored.bookId ? stored : initialSelection(book);
    const lesson = reviewed(book)?.lessons.find(item => item.id === selection.lessonId) ?? reviewed(book)?.lessons.find(item => !item.supplemental);
    const concept = conceptsFor(book, lesson?.id ?? '').find(item => item.id === selection.conceptId) ?? conceptsFor(book, lesson?.id ?? '')[0];
    const context = { ...props, book, lesson, concept, selection, select };
    const text = query.trim().toLocaleLowerCase();
    const matches = (value) => value.toLocaleLowerCase().includes(text);
    const results = text ? books.flatMap(item => {
        const base = { ...context, book: item };
        return [
            ...(matches(item.book.title) ? [{ id: `book:${item.book.id}`, label: item.book.title, open: () => select(initialSelection(item)) }] : []),
            ...(reviewed(item)?.lessons.filter(lesson => matches(`${lesson.title} ${lesson.unit}`)).map(lesson => ({ id: `${item.book.id}:${lesson.id}`, label: `${item.book.title} · ${lesson.unit} · ${lesson.title}`, open: () => chooseLesson(base, lesson, 'reading') })) ?? []),
            ...(reviewed(item)?.concepts.filter(concept => matches(`${concept.name} ${concept.definition}`)).map(concept => ({ id: `${item.book.id}:concept:${concept.id}`, label: `${item.book.title} · ${concept.name}`, open: () => chooseConcept(base, concept, 'map') })) ?? []),
        ];
    }) : [];
    return _jsxs("div", { ref: top, children: [_jsxs("header", { className: css.header, children: [!props.embedded && _jsxs("div", { className: css.heading, children: [_jsx("h1", { children: t('title') }), _jsx("p", { children: t('subtitle') })] }), _jsxs("label", { className: css.search, children: [t('search'), _jsx("input", { type: "search", value: query, onChange: event => setQuery(event.target.value) })] })] }), text && _jsxs("section", { className: css.searchResults, "aria-label": t('searchResults'), children: [_jsx(Button, { variant: "outline", size: "sm", onClick: () => setQuery(''), children: t('clear') }), results.length ? results.map(result => _jsxs("button", { className: css.relation, onClick: () => { result.open(); setQuery(''); }, children: [result.label, " \u2192"] }, result.id)) : _jsx("p", { children: t('searchEmpty') })] }), (!props.embedded || selection.view !== 'library') && _jsx("div", { className: css.combinedNav, children: _jsx(SegmentedControl, { id: "knowledge-library", label: t('libraryView'), value: selection.view, options: Object.entries(viewLabels).map(([value, label]) => ({ value: value, label: t(label) })), onChange: view => select({ ...selection, view }) }) }), book.indexState !== 'current' && _jsx("p", { className: css.notice, role: "status", children: t(book.indexState) }), selection.view !== 'library' && _jsxs("nav", { className: css.breadcrumb, "aria-label": t('currentLocation'), children: [_jsx("button", { onClick: () => select({ ...selection, view: 'library' }), children: t('books') }), _jsx("span", { children: "/" }), _jsx("span", { children: book.book.title }), _jsx("span", { children: "/" }), _jsx("span", { children: lesson?.unit }), _jsx("span", { children: "/" }), _jsx("strong", { children: lesson?.title })] }), _jsx("div", { role: props.embedded && selection.view === 'library' ? undefined : 'tabpanel', id: `knowledge-library-${selection.view}-panel`, "aria-labelledby": props.embedded && selection.view === 'library' ? undefined : `knowledge-library-${selection.view}`, children: selection.view === 'library' ? _jsx(Shelf, { ...context }) : _jsxs("div", { className: css.workbench, children: [_jsx(Outline, { ...context }), selection.view === 'reading' ? _jsx(Reader, { ...context }) : _jsx(ConceptMap, { ...context }), _jsx(Inspector, { ...context })] }) })] });
}
export function KnowledgeLibrary({ t, useSessions, useResource, renderSlot, startLesson, embedded, subject, maintenance, workspaceSessionId }) {
    const sessions = useSessions(state => state.ids.map(id => state.byId[id]).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && (!item.projectionValues?.agentPreset || item.projectionValues.agentPreset === 'student')), (a, b) => a.length === b.length && a.every((item, index) => item === b[index]));
    const [workspace, setWorkspace] = useState('');
    const [refresh, setRefresh] = useState(0);
    const [toolsOpen, setToolsOpen] = useState(false);
    const workspaces = sessions.filter((item, index) => sessions.findIndex(other => other.cwd === item.cwd) === index);
    const session = workspaceSessionId ? sessions.find(item => item.id === workspaceSessionId) : workspaces.find(item => item.cwd === workspace) ?? workspaces[0];
    const catalog = useResource(session ? knowledgeAddress(session.id, { kind: 'catalog' }, refresh) : '');
    const books = catalog.value?.kind === 'catalog' ? catalog.value.books.filter(item => !subject || subject === 'all' || item.book.subject === subject) : undefined;
    const retry = () => setRefresh(value => value + 1);
    const Container = embedded ? 'section' : 'main';
    return _jsxs(Container, { className: css.root, "aria-label": t('title'), children: [_jsxs("div", { className: css.workspace, children: [!workspaceSessionId && _jsxs("label", { children: [t('workspace'), _jsx("select", { value: session?.cwd ?? '', onChange: event => { setWorkspace(event.target.value); setToolsOpen(false); }, children: workspaces.map(item => _jsx("option", { value: item.cwd, children: item.cwd }, item.id)) })] }), _jsx(Button, { variant: "outline", size: "sm", onClick: retry, children: t('refresh') })] }), !session ? _jsx("p", { children: t('noWorkspace') }) : _jsxs(_Fragment, { children: [catalog.status === 'failed' && _jsx(Failure, { t: t, retry: retry, message: catalog.failure?.message }), !books ? catalog.status !== 'failed' && _jsx(Loading, { t: t }) : books.length ? _jsx(KnowledgeContent, { ...(embedded ? { embedded } : {}), books: books, useResource: (useResource), sessionId: session.id, t, refresh, retry, startLesson: session.projectionValues?.agentPreset === 'student' ? startLesson : undefined }, session.cwd) : _jsx("p", { className: css.notice, children: t('empty') }), (!embedded || maintenance) && _jsxs("details", { className: css.tools, open: toolsOpen, onToggle: event => setToolsOpen(event.currentTarget.open), children: [_jsxs("summary", { children: [t('manage'), " \u00B7 ", t('progress')] }), _jsxs("div", { children: [_jsx("p", { className: css.note, children: t('managementHelp') }), toolsOpen && renderSlot('student.knowledge.tools', { sessionId: session.id })] })] })] })] });
}
//# sourceMappingURL=library.js.map