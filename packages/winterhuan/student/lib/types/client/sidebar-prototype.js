import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Development preview of a daily menu built from the workspace’s OpenMAIC resources. */
import { useRef, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives';
import { useStudy } from "./workspace.js";
import { learningMenu, suggestedMenu } from "./learning-prototype-store.js";
import { CapabilityProgressView } from "./capability-progress.js";
import { MiniLessonPlayer } from "./lessons-view.js";
import css from './sidebar-prototype.module.css';
function useMenuStudy(sessionId, visible, t, useResource) {
    return useStudy(sessionId, visible, t('menuUnavailable'), { tab: 'today', subject: 'math', offset: 0, status: 'all' }, useResource);
}
function catalogStatus(view, t) {
    return _jsx("p", { role: "status", children: view.data?.interactiveLessons.error || t(!view.value && !view.stale ? 'menuLoading' : 'menuUnavailable') });
}
/** Display the daily plan in the current learning session’s right pane. */
export function SidebarPrototype({ sessionId, visible, useResource, useSessions, ...props }) {
    const { t } = props;
    const workspace = useSessions(state => state.byId[sessionId]?.cwd);
    const view = useMenuStudy(sessionId, visible, t, (useResource));
    const { data, learnerId, termId } = view;
    if (!workspace || !view.contextReady || !data?.study || !learnerId || !termId || data.interactiveLessons.error)
        return catalogStatus(view, t);
    const scope = JSON.stringify([workspace, learnerId, termId, new Date(data.serverNow).toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' })]);
    const rows = learningMenu(data.interactiveLessons, data.study, learnerId, termId);
    const goals = view.goalProgress;
    const observed = goals.filter(goal => goal.feedback.length || goal.independentDays.length);
    return _jsxs("section", { className: css.sidebar, "aria-label": t('prototypePlan'), children: [_jsx(LearningMenu, { ...props, scope, sessionId, rows }, JSON.stringify([sessionId, scope])), _jsxs("details", { className: css.resources, children: [_jsx("summary", { children: t('menuLearningProgress') }), observed.length ? _jsx(CapabilityProgressView, { goals: observed, t: t }) : _jsx("p", { children: t('menuNoEvidence') })] })] });
}
/** Browse school books and their related resources in the primary knowledge library. */
export function KnowledgePrototype({ t, useSessions, useResource, renderSlot }) {
    const sessions = useSessions(state => state.ids.map(id => state.byId[id]).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && item.projectionValues?.agentPreset === 'student'), (a, b) => a.length === b.length && a.every((item, i) => item === b[i]));
    const workspaces = sessions.filter((item, index) => sessions.findIndex(other => other.cwd === item.cwd) === index);
    const [workspace, setWorkspace] = useState('');
    const session = workspaces.find(item => item.cwd === workspace) ?? workspaces[0];
    return _jsx("main", { className: css.root, "data-learner-library": true, "aria-label": t('menuLibrary'), children: _jsxs("div", { className: css.page, children: [_jsxs("header", { children: [_jsx("h1", { children: t('menuLibrary') }), workspaces.length > 1 && _jsx("select", { "aria-label": t('menuWorkspace'), value: session?.cwd, onChange: event => setWorkspace(event.target.value), children: workspaces.map(item => _jsx("option", { value: item.cwd, children: item.cwd }, item.cwd)) })] }), session
                    ? _jsx(LibrarySections, { sessionId: session.id, t: t, useResource: (useResource), renderSlot: renderSlot }, session.id)
                    : _jsx("p", { children: t('menuNoSession') })] }) });
}
function LibrarySections({ sessionId, t, useResource, renderSlot }) {
    const [section, setSection] = useState('shelf');
    const [variant, setVariant] = useState(() => new URLSearchParams(window.location.search).get('variant') ?? 'A');
    const compare = section === 'shelf' && variant === 'B';
    function switchLayout() {
        const url = new URL(window.location.href);
        const next = variant === 'B' ? 'A' : 'B';
        url.searchParams.set('variant', next);
        window.history.replaceState(window.history.state, '', url);
        setVariant(next);
    }
    const view = useMenuStudy(sessionId, true, t, useResource);
    const profile = view.data?.study?.profile;
    const grade = profile && (profile.grade === 2 ? t('gradeTwo') : profile.grade === 1 ? t('gradeOne') : t('menuGrade').replace('{n}', String(profile.grade)));
    return _jsxs(_Fragment, { children: [profile && grade && _jsx("p", { className: css.profile, children: [profile.region, t(profile.schoolSystem), t('menuVolume').replace('{grade}', grade).replace('{term}', t(profile.term))].join(' · ') }), _jsx(SegmentedControl, { id: "knowledge-sections", className: css.libraryMenu, label: t('menuLibrary'), value: section, onChange: setSection, options: [{ value: 'shelf', label: t('menuShelf') }, { value: 'manage', label: t('menuManageBooks') }] }), _jsxs("div", { className: compare ? css.compare : undefined, role: "tabpanel", id: `knowledge-sections-${section}-panel`, "aria-labelledby": `knowledge-sections-${section}`, children: [renderSlot('student.knowledge.textbooks', { subject: 'all', maintenance: section === 'manage', workspaceSessionId: sessionId }), section === 'shelf' && _jsx(SchoolResources, { view: view, t: t, expanded: compare }, String(compare))] }), section === 'shelf' && _jsx("div", { className: css.layoutSwitch, children: _jsx(Button, { size: "sm", onClick: switchLayout, children: t(compare ? 'menuShowShelfFirst' : 'menuCompareSchool') }) })] });
}
function SchoolResources({ view, t, expanded }) {
    const { data, learnerId, termId } = view;
    const [search, setSearch] = useState('');
    if (!view.contextReady || !data?.study || !learnerId || !termId)
        return catalogStatus(view, t);
    const { courses, materials } = data.study;
    const rows = learningMenu(data.interactiveLessons, data.study, learnerId, termId, 'library');
    const term = search.trim().toLocaleLowerCase();
    const matches = (item) => [item.source, item.title, t(item.kind === 'lesson' ? 'menuLesson' : 'menuComponent')].some(text => text.toLocaleLowerCase().includes(term));
    const visible = rows.filter(matches);
    const others = visible.filter(item => !item.schoolMaterialId);
    function list(items) {
        return _jsx("ul", { children: items.map(item => _jsxs("li", { children: [_jsx("span", { children: item.title }), _jsx("small", { children: t(item.kind === 'lesson' ? 'menuLesson' : 'menuComponent') })] }, item.key)) });
    }
    return _jsxs("details", { className: css.school, open: expanded, children: [_jsxs("summary", { children: [t('menuSchoolBooks'), courses.length === 1 && courses[0].unit && _jsxs("span", { children: [t(courses[0].subject), " \u00B7 ", courses[0].unit] })] }), rows.length > 0 && _jsx("label", { className: css.search, children: _jsx("input", { type: "search", "aria-label": t('menuSearch'), placeholder: t('menuSearch'), value: search, onChange: event => setSearch(event.target.value) }) }), courses.map(course => {
                const book = materials.find(item => item.id === course.materialId);
                const items = visible.filter(item => item.schoolMaterialId && item.schoolMaterialId === course.materialId);
                if (term && !items.length)
                    return null;
                return _jsxs("section", { children: [_jsx("h3", { children: book?.title || t(course.subject) }), _jsx("p", { children: [book?.edition, course.unit && t('menuCurrentUnit').replace('{unit}', course.unit)].filter(Boolean).join(' · ') }), items.length > 0 && list(items)] }, course.subject);
            }), !courses.length && !term && _jsx("p", { children: t('menuSchoolEmpty') }), others.length > 0 && _jsxs("section", { children: [_jsx("h3", { children: t('menuOtherResources') }), list(others)] }), data.interactiveLessons.error ? catalogStatus(view, t) : term && !visible.length && _jsx("p", { role: "status", children: t('menuNoResults') })] });
}
/** Open a retained classroom or component without writing academic evidence. */
function LearningMenu({ scope, sessionId, rows, useStore, actions, openLesson, readMini, t }) {
    const plan = useStore(state => state.plans[scope]);
    const order = (plan?.order ?? suggestedMenu(rows)).filter(key => rows.some(item => item.key === key));
    const finished = plan?.finished ?? [];
    const next = order.find(key => !finished.includes(key));
    const [adjust, setAdjust] = useState(false);
    const [active, setActive] = useState();
    const [pending, setPending] = useState(false), [error, setError] = useState('');
    const busy = useRef(false);
    const entry = rows.find(item => item.key === active?.key);
    const commonSource = order.length ? rows.find(row => row.key === order[0])?.source : undefined;
    const sharedSource = commonSource && order.every(key => rows.some(row => row.key === key && row.source === commonSource)) ? commonSource : undefined;
    const kind = (item) => t(item.kind === 'lesson' ? 'menuLesson' : 'menuComponent');
    async function start(item) {
        if (busy.current)
            return;
        busy.current = true;
        setPending(true);
        setError('');
        try {
            if (item.kind === 'component') {
                const mini = await readMini(sessionId, item.id);
                setActive({ key: item.key, html: mini.html });
            }
            else {
                const result = await openLesson(sessionId, item.id);
                if (result.status !== 'opened')
                    throw new Error(t(result.status === 'login-required' ? 'classroomLoginRequired' : result.status === 'identity-mismatch' ? 'classroomIdentityMismatch' : 'classroomUnavailable'));
                setActive({ key: item.key });
            }
            if (!order.includes(item.key))
                actions.order(scope, [...order, item.key]);
            else if (!plan)
                actions.order(scope, order);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('menuUnavailable'));
        }
        finally {
            busy.current = false;
            setPending(false);
        }
    }
    function move(index) {
        const revised = [...order];
        revised.splice(index - 1, 0, revised.splice(index, 1)[0]);
        actions.order(scope, revised);
    }
    if (entry && active)
        return _jsxs("section", { className: css.lesson, children: [_jsxs("header", { children: [_jsxs("div", { children: [_jsx("p", { children: kind(entry) }), _jsx("h2", { children: entry.title })] }), _jsx(Button, { onClick: () => setActive(undefined), children: t('menuBack') })] }), active.html !== undefined ? _jsx(MiniLessonPlayer, { html: active.html, title: entry.title }) : _jsx("p", { children: t('menuPlaying') }), _jsx(Button, { variant: "primary", onClick: () => { actions.finish(scope, entry.key); setActive(undefined); }, children: t('menuFinish') })] });
    function resourceCard(item) {
        const openLabel = t('menuEnter');
        return _jsxs("article", { children: [_jsx("p", { children: kind(item) }), _jsx("h3", { children: item.title }), item.source && _jsx("p", { children: item.source }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "outline", disabled: pending, "aria-label": openLabel + ' · ' + item.title, onClick: () => void start(item), children: openLabel }), !order.includes(item.key) && _jsx(Button, { disabled: pending, onClick: () => actions.order(scope, [...order, item.key]), children: t('menuAdd') })] })] }, item.key);
    }
    return _jsxs("div", { className: css.menu, children: [_jsxs("section", { className: css.plan, children: [_jsxs("header", { children: [_jsx("div", { children: _jsx("h2", { children: t('prototypePlan') }) }), !!rows.length && _jsx(Button, { disabled: pending, "aria-expanded": adjust, onClick: () => setAdjust(!adjust), children: t(adjust ? 'menuDone' : 'menuAdjust') })] }), order.length > 0 && _jsx("p", { children: t('menuCount').replace('{done}', String(order.filter(key => finished.includes(key)).length)).replace('{total}', String(order.length)) }), sharedSource && _jsx("p", { children: sharedSource }), order.length > 0 && _jsx("ol", { "aria-label": t('prototypePlan'), children: order.map((key, index) => {
                            const item = rows.find(row => row.key === key);
                            return _jsx("li", { children: _jsxs("div", { className: css.row, children: [_jsxs("div", { children: [_jsx("strong", { children: item.title }), _jsxs("p", { children: [kind(item), !sharedSource && item.source && ' · ' + item.source, finished.includes(key) && ' · ' + t('menuFinished')] })] }), adjust && _jsxs("div", { className: css.actions, children: [index > 0 && _jsx(Button, { size: "sm", disabled: pending, "aria-label": t('menuUp') + ' · ' + item.title, onClick: () => move(index), children: t('menuUp') }), _jsx(Button, { size: "sm", disabled: pending, "aria-label": t('menuRemove') + ' · ' + item.title, onClick: () => actions.order(scope, order.filter(id => id !== key)), children: t('menuRemove') })] })] }) }, key);
                        }) }), next ? _jsx(Button, { variant: "primary", disabled: pending, onClick: () => void start(rows.find(row => row.key === next)), children: t(pending ? 'menuOpening' : finished.length ? 'menuContinue' : 'startToday') }) : _jsx("p", { role: "status", children: t(!rows.length ? 'menuEmpty' : !order.length ? plan ? 'menuEmptyPlan' : 'menuNoMatch' : 'menuAllDone') })] }), order.length > 0 && _jsxs("details", { children: [_jsx("summary", { children: t('menuBasis') }), _jsx("ul", { children: order.map(key => {
                            const item = rows.find(row => row.key === key);
                            const reason = item.continuing ? 'menuResumeReason' : item.sourceLessonId && order.includes('lesson:' + item.sourceLessonId) ? 'menuCompanionReason' : item.suggested ? 'menuSchoolReason' : 'menuChosenReason';
                            return _jsxs("li", { children: [_jsx("strong", { children: item.title }), _jsxs("p", { children: [t(reason), item.source && ' · ' + item.source] })] }, key);
                        }) })] }), error && _jsx("p", { role: "alert", children: error }), adjust && rows.length > 0 && _jsxs("section", { children: [_jsx("h2", { children: t('menuAvailable') }), _jsx("div", { className: css.catalog, children: rows.map(resourceCard) })] }), _jsx("small", { children: t('menuPreview') })] });
}
//# sourceMappingURL=sidebar-prototype.js.map