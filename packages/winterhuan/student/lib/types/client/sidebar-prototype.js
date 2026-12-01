import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Three throwaway workbench layouts on the existing session route, selected with ?variant=A|B|C. */
import { useEffect, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './sidebar-prototype.module.css';
const variants = ['A', 'B', 'C'];
const names = { A: 'prototypeA', B: 'prototypeB', C: 'prototypeC' };
const views = { today: 'learningEntry', practice: 'parentPractice', lessons: 'lessonHistory', profile: 'parentProfile' };
const stages = { ready: 'prototypeReady', learning: 'learningNow', paused: 'prototypePaused', finished: 'prototypeFinished' };
/** Render read-only data with in-memory learning actions; no mutation callback enters this prototype. */
export function SidebarPrototype(props) {
    const [variant, setVariant] = useState(() => {
        const value = new URLSearchParams(window.location.search).get('variant');
        return value === 'B' || value === 'C' ? value : 'A';
    });
    const [view, select] = useState('today');
    const [stage, setStage] = useState('ready');
    const [answer, setAnswer] = useState('');
    const [submitted, setSubmitted] = useState(false);
    function switchVariant(next) {
        const url = new URL(window.location.href);
        url.searchParams.set('variant', next);
        window.history.replaceState(window.history.state, '', url);
        setVariant(next);
    }
    function cycle(direction) { switchVariant(variants[(variants.indexOf(variant) + direction + variants.length) % variants.length]); }
    useEffect(() => {
        if (!props.visible)
            return;
        function keydown(event) {
            if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing)
                return;
            if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="tablist"], [role="slider"], [role="menu"]'))
                return;
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
                return;
            event.preventDefault();
            cycle(event.key === 'ArrowLeft' ? -1 : 1);
        }
        window.addEventListener('keydown', keydown);
        return () => window.removeEventListener('keydown', keydown);
    }, [variant, props.visible]);
    const shared = { ...props, view, select, stage, setStage, answer, setAnswer: (value) => { setAnswer(value); setSubmitted(false); }, submitted, submit: () => setSubmitted(true) };
    return _jsxs(_Fragment, { children: [_jsx("main", { className: css.prototype, "data-prototype-variant": variant, "aria-label": props.t('prototypeTitle'), children: variant === 'A' ? _jsx(VariantA, { ...shared }) : variant === 'B' ? _jsx(VariantB, { ...shared }) : _jsx(VariantC, { ...shared }) }), props.visible && _jsxs("aside", { className: css.switcher, "aria-label": props.t('prototypeSwitch'), children: [_jsx(Button, { size: "sm", onClick: () => cycle(-1), "aria-label": props.t('prototypePrevious'), children: "\u2190" }), _jsxs("div", { "aria-live": "polite", children: [_jsxs("strong", { children: [variant, " \u00B7 ", props.t(names[variant])] }), _jsxs("small", { children: [props.t(views[view]), " \u00B7 ", props.t(stages[stage]), " \u00B7 ", props.t('prototypeOnly')] })] }), _jsx(Button, { size: "sm", onClick: () => cycle(1), "aria-label": props.t('prototypeNext'), children: "\u2192" })] })] });
}
function Identity({ data, daily, t }) {
    return _jsxs("header", { className: css.identity, children: [_jsxs("div", { children: [_jsx("p", { className: css.eyebrow, children: t('title') }), _jsx("h2", { children: data?.study?.profile.nickname ?? t('prototypeLearner') })] }), _jsx("span", { className: css.muted, children: daily?.day })] });
}
function Navigation({ view, select, t, includeToday = false }) {
    const items = includeToday ? ['today', 'practice', 'lessons', 'profile'] : ['practice', 'lessons', 'profile'];
    return _jsx("nav", { className: css.navigation, "aria-label": t('prototypeNavigation'), children: items.map(item => _jsx(Button, { size: "sm", "aria-current": view === item ? 'page' : undefined, onClick: () => select(item), children: t(views[item]) }, item)) });
}
function VariantA(props) {
    const { view, select, t } = props;
    return _jsxs("div", { className: css.roleLayout, children: [_jsx(Identity, { ...props }), _jsxs("nav", { className: css.roles, "aria-label": t('prototypeAudience'), children: [_jsx(Button, { "aria-pressed": view === 'today', onClick: () => select('today'), children: t('prototypeMyLearning') }), _jsx(Button, { "aria-pressed": view !== 'today', onClick: () => select('profile'), children: t('prototypeParent') })] }), view === 'today' ? _jsxs(_Fragment, { children: [_jsx(Task, { ...props }), _jsx(Plan, { ...props })] }) : _jsxs(_Fragment, { children: [_jsx(Navigation, { ...props }), _jsx(Content, { ...props })] }), _jsx("p", { className: css.footnote, children: t(view === 'today' ? 'prototypeLearnerHelp' : 'prototypeParentHelp') })] });
}
function VariantB(props) {
    const { view, select, t } = props;
    return _jsxs("div", { className: css.focusLayout, children: [_jsxs("header", { className: css.focusHeader, children: [_jsx("p", { className: css.eyebrow, children: t('prototypeFocus') }), _jsx("h2", { children: t('prototypeNextStep') }), _jsxs("p", { className: css.muted, children: [props.data?.study?.profile.nickname, " \u00B7 ", props.daily?.day] })] }), _jsx(Task, { ...props }), _jsx(Plan, { ...props }), _jsxs("div", { className: css.disclosures, children: [_jsx("h3", { children: t('prototypeAfterLearning') }), ['practice', 'lessons', 'profile'].map(item => _jsxs("div", { className: css.disclosure, children: [_jsxs(Button, { className: css.disclosureButton, "aria-expanded": view === item, onClick: () => select(view === item ? 'today' : item), children: [t(views[item]), _jsx("span", { "aria-hidden": "true", children: view === item ? '−' : '+' })] }), view === item && _jsx(Content, { ...props })] }, item))] })] });
}
function VariantC(props) {
    const { view, t } = props;
    return _jsxs("div", { className: css.directoryLayout, children: [_jsx(Identity, { ...props }), _jsxs("div", { className: css.directoryBody, children: [_jsxs("aside", { className: css.directory, children: [_jsx("p", { className: css.eyebrow, children: t('prototypeDirectory') }), _jsx(Navigation, { ...props, includeToday: true }), _jsx("p", { className: css.footnote, children: t('prototypeDirectoryHelp') })] }), _jsxs("div", { className: css.directoryContent, children: [_jsxs("header", { className: css.pageHeading, children: [_jsx("p", { className: css.eyebrow, children: t(view === 'today' ? 'prototypeMyLearning' : 'prototypeParent') }), _jsx("h2", { children: t(views[view]) })] }), view === 'today' ? _jsxs(_Fragment, { children: [_jsx(Task, { ...props }), _jsx(Plan, { ...props })] }) : _jsx(Content, { ...props })] })] })] });
}
function Task({ data, daily, t, stage, setStage, answer, setAnswer, submitted, submit, failed }) {
    const task = data?.study?.task;
    const current = daily?.tasks.find(item => item.task.id === daily.currentTaskId);
    const next = daily?.nextAction ?? daily?.recommended[0]?.nextAction;
    const subject = data?.study?.active?.subject ?? current?.task.subject ?? next?.subject;
    const title = task?.topic ?? current?.title ?? next?.title;
    return _jsxs("section", { className: css.task, "aria-label": t('prototypeCurrent'), children: [_jsxs("div", { className: css.taskMeta, children: [_jsx("span", { children: subject ? t(subject) : t('learningEntry') }), _jsx("span", { className: css.badge, role: "status", children: t(stages[stage]) })] }), _jsx("h2", { children: title ?? t(failed ? 'staleData' : 'prototypeNoTask') }), _jsx("p", { className: css.muted, children: t(stage === 'finished' ? 'prototypeFinishedHelp' : stage === 'paused' ? 'prototypePausedHelp' : 'prototypeTaskHelp') }), stage === 'learning' && task ? _jsxs("form", { className: css.answer, onSubmit: event => { event.preventDefault(); submit(); }, children: [_jsx("p", { className: css.prompt, children: task.prompt }), _jsxs("label", { children: [t('prototypeAnswer'), _jsx("textarea", { value: answer, onChange: event => setAnswer(event.target.value), rows: 3 })] }), _jsx(Button, { variant: "primary", type: "submit", disabled: !answer.trim(), children: t('prototypeSubmit') }), submitted && _jsx("p", { role: "status", children: t('prototypeSubmitted') })] }) : stage === 'learning' ? _jsx("p", { role: "status", children: t('prototypeContinueHelp') }) : null, _jsxs("div", { className: css.taskActions, children: [stage !== 'learning' && _jsx(Button, { variant: "primary", disabled: !title, onClick: () => setStage('learning'), children: t(stage === 'finished' ? 'learnMore' : 'resumeLearning') }), stage === 'learning' && _jsx(Button, { variant: "outline", onClick: () => setStage('paused'), children: t('pauseLearning') }), stage !== 'finished' && _jsx(Button, { onClick: () => setStage('finished'), children: t('finishToday') })] })] });
}
function Plan({ daily, t }) {
    const currentBlock = daily?.tasks.find(item => item.task.id === daily.currentTaskId)?.task.activity?.blockId;
    const items = (daily?.recommended ?? []).filter(item => !currentBlock || item.task.activity?.blockId !== currentBlock);
    return _jsxs("section", { className: css.plan, children: [_jsx("h3", { children: t('prototypePlan') }), items.length ? _jsx("ol", { children: items.slice(0, 3).map(item => _jsxs("li", { children: [_jsx("span", { className: css.muted, children: t(item.task.subject) }), _jsx("span", { children: item.nextAction.title })] }, item.task.id)) }) : _jsx("p", { className: css.muted, children: t('prototypePlanEmpty') })] });
}
function Content({ data, daily, view, t }) {
    const study = data?.study;
    if (!study)
        return _jsx("p", { className: css.muted, children: t('prototypeNoRecords') });
    if (view === 'practice')
        return _jsxs("section", { className: css.content, children: [_jsx("h3", { children: t('prototypePracticeTitle') }), _jsx("p", { className: css.muted, children: t('prototypePracticeHelp') }), _jsxs("div", { className: css.stats, children: [_jsxs("div", { children: [_jsx("strong", { children: study.pendingCount }), _jsx("span", { children: t('prototypePending') })] }), _jsxs("div", { children: [_jsx("strong", { children: study.dueCount }), _jsx("span", { children: t('prototypeDue') })] })] }), _jsx("h3", { children: t('prototypeRecent') }), study.recentAttempts.length ? study.recentAttempts.slice(0, 4).map(item => _jsxs("article", { className: css.row, children: [_jsx("h4", { children: item.topic }), _jsx("p", { children: item.response }), _jsx("span", { className: css.muted, children: item.result === 'unassessed' ? t('assessmentPending') : t(item.result) })] }, item.id)) : _jsx("p", { className: css.muted, children: t('prototypeNoRecords') })] });
    if (view === 'lessons')
        return _jsxs("section", { className: css.content, children: [_jsx("h3", { children: t('lessonHistory') }), _jsx("p", { className: css.muted, children: t('prototypeLessonsHelp') }), data?.interactiveLessons.lessons.length ? data.interactiveLessons.lessons.slice(0, 5).map(item => _jsxs("article", { className: css.row, children: [_jsx("h4", { children: item.title }), item.subject && _jsx("p", { className: css.muted, children: t(item.subject) })] }, item.id)) : _jsx("p", { className: css.muted, children: t('prototypeNoLessons') })] });
    return _jsxs("section", { className: css.content, children: [_jsx("h3", { children: t('prototypeProfileTitle') }), _jsxs("dl", { className: css.facts, children: [_jsxs("div", { children: [_jsx("dt", { children: t('prototypeLearner') }), _jsx("dd", { children: study.profile.nickname })] }), _jsxs("div", { children: [_jsx("dt", { children: t('grade') }), _jsxs("dd", { children: [study.profile.grade, " \u00B7 ", t(study.profile.term)] })] }), _jsxs("div", { children: [_jsx("dt", { children: t('prototypeSchoolYear') }), _jsx("dd", { children: study.profile.schoolYear })] })] }), _jsx("h3", { children: t('scopeSummaryTitle') }), daily?.confirmedScopes.length ? daily.confirmedScopes.map(item => _jsxs("p", { children: [_jsxs("span", { className: css.muted, children: [t(item.subject), " \u00B7 "] }), item.scope.description] }, `${item.subject}:${item.scope.id}`)) : _jsx("p", { className: css.muted, children: t('prototypeScopeEmpty') }), _jsxs("details", { className: css.details, children: [_jsx("summary", { children: t('prototypeAdvanced') }), _jsx("p", { children: t('prototypeAdvancedHelp') })] })] });
}
//# sourceMappingURL=sidebar-prototype.js.map