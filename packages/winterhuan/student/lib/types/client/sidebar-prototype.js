import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Development preview of a daily menu built from the workspace’s OpenMAIC resources. */
import { useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import { useStudy } from "./workspace.js";
import { learningMenu, suggestedMenu } from "./learning-prototype-store.js";
import { MiniLessonPlayer } from "./lessons-view.js";
import css from './sidebar-prototype.module.css';
/** Open the same workspace menu from the session sidebar. */
export function SidebarPrototype({ t, sessionId, actions, openKnowledge }) {
    return _jsxs("section", { className: css.launch, children: [_jsx("h2", { children: t('prototypePlan') }), _jsx(Button, { variant: "primary", onClick: () => { actions.session(sessionId); openKnowledge(); }, children: t('menuOpen') })] });
}
/** Use the native session’s catalog and protected playback callbacks for both entry kinds. */
export function KnowledgePrototype(props) {
    const { useSessions, useStore, useResource, t, actions } = props;
    const sessions = useSessions(state => state.ids.map(id => state.byId[id]).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && item.projectionValues?.agentPreset === 'student'), (a, b) => a.length === b.length && a.every((item, i) => item === b[i]));
    const preferred = useStore(value => value.sessionId);
    const session = sessions.find(item => item.id === preferred) ?? sessions[0];
    const [reading, setReading] = useState(false);
    return _jsx("main", { className: css.root, "data-learner-library": true, "aria-label": t('menuTitle'), children: _jsxs("div", { className: css.page, children: [_jsxs("header", { children: [_jsx("h1", { children: t('menuTitle') }), _jsxs("div", { className: css.actions, children: [sessions.length > 1 && _jsx("select", { "aria-label": t('menuWorkspace'), value: session?.id, onChange: event => { const selected = sessions.find(item => item.id === event.target.value); if (selected)
                                        actions.session(selected.id); }, children: sessions.map(item => _jsx("option", { value: item.id, children: item.cwd }, item.id)) }), _jsx(Button, { variant: "outline", onClick: () => setReading(!reading), children: t(reading ? 'menuBack' : 'menuBooks') })] })] }), session && _jsx("div", { hidden: !reading, children: props.renderSlot('student.knowledge.textbooks', { subject: 'all', maintenance: false, workspaceSessionId: session.id }) }), _jsx("div", { hidden: reading, children: session
                        ? _jsx(WorkspaceMenu, { ...props, sessionId: session.id, workspace: session.cwd, useResource: (useResource) }, session.id)
                        : _jsx("p", { children: t('menuNoSession') }) })] }) });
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
    const entries = learningMenu(data.interactiveLessons, data.study, learnerId, termId);
    const profile = data.study.profile;
    const grade = profile.grade === 2 ? t('gradeTwo') : profile.grade === 1 ? t('gradeOne') : t('menuGrade').replace('{n}', String(profile.grade));
    return _jsxs(_Fragment, { children: [_jsx("p", { className: css.profile, children: [profile.region, t(profile.schoolSystem), t('menuVolume').replace('{grade}', grade).replace('{term}', t(profile.term))].join(' · ') }), _jsx(LearningMenu, { ...props, scope: scope, rows: entries }, scope)] });
}
/** Open a retained classroom or component without writing academic evidence. */
export function LearningMenu({ scope, sessionId, rows, useStore, actions, openLesson, readMini, t }) {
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
    return _jsxs("div", { className: css.menu, children: [_jsxs("section", { className: css.plan, children: [_jsxs("header", { children: [_jsx("div", { children: _jsx("h2", { children: t('prototypePlan') }) }), !!rows.length && _jsx(Button, { disabled: pending, "aria-expanded": adjust, onClick: () => setAdjust(!adjust), children: t(adjust ? 'menuDone' : 'menuAdjust') })] }), sharedSource && _jsx("p", { children: sharedSource }), order.length > 0 && _jsx("ol", { children: order.map((key, index) => {
                            const item = rows.find(row => row.key === key);
                            return _jsx("li", { children: _jsxs("div", { className: css.row, children: [_jsxs("div", { children: [_jsx("strong", { children: item.title }), _jsxs("p", { children: [kind(item), !sharedSource && item.source && ' · ' + item.source, finished.includes(key) && ' · ' + t('menuFinished')] })] }), adjust && _jsxs("div", { className: css.actions, children: [index > 0 && _jsx(Button, { size: "sm", disabled: pending, "aria-label": t('menuUp') + ' · ' + item.title, onClick: () => move(index), children: t('menuUp') }), _jsx(Button, { size: "sm", disabled: pending, "aria-label": t('menuRemove') + ' · ' + item.title, onClick: () => actions.order(scope, order.filter(id => id !== key)), children: t('menuRemove') })] })] }) }, key);
                        }) }), next ? _jsx(Button, { variant: "primary", disabled: pending, onClick: () => void start(rows.find(row => row.key === next)), children: t(pending ? 'menuOpening' : finished.length ? 'menuContinue' : 'startToday') }) : _jsx("p", { role: "status", children: t(!rows.length ? 'menuEmpty' : !order.length ? plan ? 'menuEmptyPlan' : 'menuNoMatch' : 'menuAllDone') })] }), error && _jsx("p", { role: "alert", children: error }), adjust && !!rows.length && _jsxs("section", { children: [_jsx("h2", { children: t('menuAvailable') }), _jsx("div", { className: css.catalog, children: rows.map(item => _jsxs("article", { children: [_jsx("p", { children: kind(item) }), _jsx("h3", { children: item.title }), item.source && _jsx("p", { children: item.source }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "outline", disabled: pending, "aria-label": t('menuEnter') + ' · ' + item.title, onClick: () => void start(item), children: t('menuEnter') }), !order.includes(item.key) && _jsx(Button, { disabled: pending, onClick: () => actions.order(scope, [...order, item.key]), children: t('menuAdd') })] })] }, item.key)) })] }), _jsx("small", { children: t('menuPreview') })] });
}
//# sourceMappingURL=sidebar-prototype.js.map