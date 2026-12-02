import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Development preview of a daily menu built from the workspace’s OpenMAIC resources. */
import { useRef, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives';
import { useStudy } from "./workspace.js";
import { learningMenu, suggestedMenu } from "./learning-prototype-store.js";
import { CapabilityProgressView } from "./capability-progress.js";
import { MiniLessonPlayer } from "./lessons-view.js";
import css from './sidebar-prototype.module.css';
/** Open the same workspace menu from the session sidebar. */
export function SidebarPrototype({ t, sessionId, actions, openKnowledge }) {
    function open(page) { actions.navigate(page, sessionId); openKnowledge(); }
    return _jsxs("section", { className: css.launch, children: [_jsx("h2", { children: t('menuTitle') }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "primary", onClick: () => open('plan'), children: t('prototypePlan') }), _jsx(Button, { variant: "outline", onClick: () => open('library'), children: t('menuBooks') })] })] });
}
/** Use the native session’s catalog and protected playback callbacks for both entry kinds. */
export function KnowledgePrototype(props) {
    const { useSessions, useStore, useResource, t, actions } = props;
    const sessions = useSessions(state => state.ids.map(id => state.byId[id]).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && item.projectionValues?.agentPreset === 'student'), (a, b) => a.length === b.length && a.every((item, i) => item === b[i]));
    const preferred = useStore(value => value.sessionId);
    const session = sessions.find(item => item.id === preferred) ?? sessions[0];
    const page = useStore(value => value.page);
    return _jsx("main", { className: css.root, "data-learner-library": true, "aria-label": t('menuTitle'), children: _jsxs("div", { className: css.page, children: [_jsxs("header", { children: [_jsx("h1", { children: t('menuTitle') }), _jsx("div", { className: css.actions, children: sessions.length > 1 && _jsx("select", { "aria-label": t('menuWorkspace'), value: session?.id, onChange: event => { const selected = sessions.find(item => item.id === event.target.value); if (selected)
                                    actions.navigate(page, selected.id); }, children: sessions.map(item => _jsx("option", { value: item.id, children: item.cwd }, item.id)) }) })] }), _jsx(SegmentedControl, { id: "student-workbench", label: t('menuTitle'), value: page, options: [{ value: 'library', label: t('menuBooks') }, { value: 'plan', label: t('prototypePlan') }], onChange: actions.navigate }), _jsx("div", { role: "tabpanel", id: 'student-workbench-' + page + '-panel', "aria-labelledby": 'student-workbench-' + page, children: session ? _jsxs(_Fragment, { children: [_jsx(WorkspaceMenu, { ...props, page: page, sessionId: session.id, workspace: session.cwd, useResource: (useResource) }, session.id), _jsx("div", { hidden: page !== 'library', children: props.renderSlot('student.knowledge.textbooks', { subject: 'all', maintenance: false, workspaceSessionId: session.id }) })] }) : _jsx("p", { children: t('menuNoSession') }) })] }) });
}
function WorkspaceMenu(props) {
    const { sessionId, workspace, useResource, t } = props;
    const view = useStudy(sessionId, true, t('menuUnavailable'), { tab: 'today', subject: 'math', offset: 0, status: 'all' }, useResource);
    const { data, learnerId, termId } = view;
    if (!view.contextReady || !data?.study || !learnerId || !termId || data.interactiveLessons.error) {
        const loading = !view.value && !view.stale;
        return _jsx("p", { role: "status", children: data?.interactiveLessons.error || t(loading ? 'menuLoading' : 'menuUnavailable') });
    }
    const scope = JSON.stringify([workspace, learnerId, termId, new Date(data.serverNow).toLocaleDateString('en-CA', { timeZone: 'Asia/Shanghai' })]);
    const entries = learningMenu(data.interactiveLessons, data.study, learnerId, termId, 'library');
    const goals = view.goalProgress;
    const observed = goals.filter(goal => goal.feedback.length || goal.independentDays.length);
    const profile = data.study.profile;
    const grade = profile.grade === 2 ? t('gradeTwo') : profile.grade === 1 ? t('gradeOne') : t('menuGrade').replace('{n}', String(profile.grade));
    return _jsxs(_Fragment, { children: [_jsx("p", { className: css.profile, children: [profile.region, t(profile.schoolSystem), t('menuVolume').replace('{grade}', grade).replace('{term}', t(profile.term))].join(' · ') }), props.page === 'library' && _jsxs("section", { className: css.school, children: [_jsx("h2", { children: t('menuSchoolBooks') }), data.study.courses.length ? _jsx("ul", { children: data.study.courses.map(course => {
                            const book = data.study.materials.find(item => item.id === course.materialId);
                            return _jsxs("li", { children: [_jsx("strong", { children: t(course.subject) }), " \u00B7 ", [book?.title, book?.edition, course.unit].filter(Boolean).join(' · ')] }, course.subject);
                        }) }) : _jsx("p", { children: t('menuSchoolEmpty') })] }), _jsx("div", { hidden: props.page !== 'library', children: _jsx(LearningMenu, { ...props, scope: scope, page: "library", rows: entries }, scope) }), _jsxs("div", { hidden: props.page !== 'plan', children: [_jsx(LearningMenu, { ...props, scope: scope, page: "plan", rows: entries.filter(item => !item.referenceOnly) }, scope), _jsxs("details", { className: css.resources, children: [_jsx("summary", { children: t('menuLearningProgress') }), observed.length > 0
                                ? _jsx(CapabilityProgressView, { goals: observed, t: t })
                                : _jsx("p", { children: t('menuNoEvidence') })] })] })] });
}
/** Open a retained classroom or component without writing academic evidence. */
export function LearningMenu({ page = 'plan', scope, sessionId, rows, useStore, actions, openLesson, readMini, t }) {
    const plan = useStore(state => state.plans[scope]);
    const order = (plan?.order ?? suggestedMenu(rows)).filter(key => rows.some(item => item.key === key));
    const finished = plan?.finished ?? [];
    const next = order.find(key => !finished.includes(key));
    const [search, setSearch] = useState('');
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
            if (page === 'library')
                return;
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
        return _jsxs("section", { className: css.lesson, children: [_jsxs("header", { children: [_jsxs("div", { children: [_jsx("p", { children: kind(entry) }), _jsx("h2", { children: entry.title })] }), _jsx(Button, { onClick: () => setActive(undefined), children: t(page === 'library' ? 'menuClosePreview' : 'menuBack') })] }), active.html !== undefined ? _jsx(MiniLessonPlayer, { html: active.html, title: entry.title }) : _jsx("p", { children: t('menuPlaying') }), page === 'plan' && _jsx(Button, { variant: "primary", onClick: () => { actions.finish(scope, entry.key); setActive(undefined); }, children: t('menuFinish') })] });
    function resourceCard(item) {
        const preview = page === 'library';
        const openLabel = t(preview ? 'menuPreviewResource' : 'menuEnter');
        return _jsxs("article", { children: [_jsx("p", { children: kind(item) }), _jsx("h3", { children: item.title }), !preview && item.source && _jsx("p", { children: item.source }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "outline", disabled: pending, "aria-label": openLabel + ' · ' + item.title, onClick: () => void start(item), children: openLabel }), !item.referenceOnly && !order.includes(item.key) && _jsx(Button, { disabled: pending, onClick: () => actions.order(scope, [...order, item.key]), children: t('menuAdd') })] })] }, item.key);
    }
    if (page === 'library') {
        const term = search.trim().toLocaleLowerCase();
        const groups = new Map();
        for (const item of rows) {
            const source = item.source || t('menuOtherResources');
            if (![source, item.title, kind(item)].some(text => text.toLocaleLowerCase().includes(term)))
                continue;
            const group = groups.get(source);
            if (group)
                group.push(item);
            else
                groups.set(source, [item]);
        }
        return _jsxs("div", { className: css.resources, children: [_jsxs("details", { children: [_jsxs("summary", { children: [t('menuAvailable'), " (", rows.length, ")"] }), rows.length > 0 && _jsxs("label", { className: css.search, children: [t('menuSearch'), _jsx("input", { type: "search", value: search, onChange: event => setSearch(event.target.value) })] }), Array.from(groups, ([source, items]) => _jsxs("section", { children: [_jsx("h3", { children: source }), _jsx("div", { className: css.catalog, children: items.map(resourceCard) })] }, source)), !groups.size && _jsx("p", { role: "status", children: t(rows.length ? 'menuNoResults' : 'menuEmpty') })] }), error && _jsx("p", { role: "alert", children: error })] });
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