import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Three throwaway workbench layouts on the existing session route, selected with ?variant=A|B|C. */
import { useEffect, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './sidebar-prototype.module.css';
const variants = ['A', 'B', 'C'];
const names = { A: 'prototypeA', B: 'prototypeB', C: 'prototypeC' };
const views = { today: 'learningEntry', practice: 'parentPractice', lessons: 'lessonHistory', profile: 'parentProfile' };
const stages = { ready: 'prototypeReady', learning: 'learningNow', paused: 'prototypePaused', finished: 'prototypeFinished' };
const subjects = ['chinese', 'math', 'english'];
const lessons = {
    chinese: { name: 'prototypeChineseLearning', topic: 'prototypeChineseTopic', prompt: 'prototypeChinesePrompt' },
    math: { name: 'prototypeMathLearning', topic: 'prototypeMathTopic', prompt: 'prototypeMathPrompt' },
    english: { name: 'prototypeEnglishLearning', topic: 'prototypeEnglishTopic', prompt: 'prototypeEnglishPrompt' },
};
/** Render read-only data with in-memory learning actions; no mutation callback enters this prototype. */
export function SidebarPrototype(props) {
    const [variant, setVariant] = useState(() => {
        const value = new URLSearchParams(window.location.search).get('variant');
        return value === 'B' || value === 'C' ? value : 'A';
    });
    const [view, select] = useState('today');
    const [subject, setSubject] = useState(props.data?.study?.task?.subject ?? 'chinese');
    const [learning, setLearning] = useState({
        chinese: { stage: 'ready', answer: '', submitted: false },
        math: { stage: 'ready', answer: '', submitted: false },
        english: { stage: 'ready', answer: '', submitted: false },
    });
    const { stage, answer, submitted } = learning[subject];
    const nextSubject = subjects.find(item => learning[item].stage !== 'finished');
    function updateLearning(change) { setLearning(current => ({ ...current, [subject]: { ...current[subject], ...change } })); }
    function selectSubject(next, start = false) {
        setLearning(current => ({ ...current,
            [subject]: { ...current[subject], stage: current[subject].stage === 'learning' && next !== subject ? 'paused' : current[subject].stage },
            ...(start ? { [next]: { ...current[next], stage: 'learning' } } : {}),
        }));
        setSubject(next);
        select('today');
    }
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
    const shared = { ...props, view, select, subject, learning, selectSubject, nextSubject, followPlan: () => { if (nextSubject)
            selectSubject(nextSubject, true); }, stage, setStage: value => updateLearning({ stage: value }), answer, setAnswer: value => updateLearning({ answer: value, submitted: false }), submitted, submit: () => updateLearning({ submitted: true }) };
    return _jsxs(_Fragment, { children: [_jsx("main", { className: css.prototype, "data-prototype-variant": variant, "aria-label": props.t('prototypeTitle'), children: variant === 'A' ? _jsx(VariantA, { ...shared }) : variant === 'B' ? _jsx(VariantB, { ...shared }) : _jsx(VariantC, { ...shared }) }), props.visible && _jsxs("aside", { className: css.switcher, "aria-label": props.t('prototypeSwitch'), children: [_jsx(Button, { size: "sm", onClick: () => cycle(-1), "aria-label": props.t('prototypePrevious'), children: "\u2190" }), _jsxs("div", { "aria-live": "polite", children: [_jsxs("strong", { children: [variant, " \u00B7 ", props.t(names[variant])] }), _jsxs("small", { children: [props.t(subject), " \u00B7 ", props.t(views[view]), " \u00B7 ", props.t(stages[stage]), " \u00B7 ", props.t('prototypeOnly')] })] }), _jsx(Button, { size: "sm", onClick: () => cycle(1), "aria-label": props.t('prototypeNext'), children: "\u2192" })] })] });
}
function Identity({ data, daily, t }) {
    return _jsxs("header", { className: css.identity, children: [_jsxs("div", { children: [_jsx("p", { className: css.eyebrow, children: t('title') }), _jsx("h2", { children: data?.study?.profile.nickname ?? t('prototypeLearner') })] }), _jsx("span", { className: css.muted, children: daily?.day })] });
}
function Navigation({ view, select, t }) {
    const items = ['practice', 'lessons', 'profile'];
    return _jsx("nav", { className: css.navigation, "aria-label": t('prototypeNavigation'), children: items.map(item => _jsx(Button, { size: "sm", "aria-current": view === item ? 'page' : undefined, onClick: () => select(item), children: t(views[item]) }, item)) });
}
// Subjects without a current question use clearly labelled, in-memory demo lessons.
function subjectLesson({ data, t }, subject) {
    const task = data?.study?.task;
    return task?.subject === subject ? task : { topic: t(lessons[subject].topic), prompt: t(lessons[subject].prompt) };
}
// shortcut: the demo plan has one lesson per subject; use DailyLearning tasks for the chosen production layout.
function LearningPlan(props) {
    const { subject, selectSubject, learning, nextSubject, followPlan, t } = props;
    const completed = subjects.filter(item => learning[item].stage === 'finished').length;
    return _jsxs("section", { className: css.subjects, "aria-label": t('prototypePlan'), children: [_jsxs("div", { className: css.planHeading, children: [_jsx("h3", { children: t('prototypePlan') }), _jsx("span", { className: css.muted, role: "status", children: t('prototypePlanProgress').replace('{done}', String(completed)).replace('{total}', String(subjects.length)) })] }), _jsx("p", { className: css.muted, children: t('prototypePlanHelp') }), _jsx("nav", { className: css.subjectNav, "aria-label": t('prototypeChooseSubject'), children: subjects.map((item, index) => _jsxs(Button, { className: css.subjectButton, "aria-label": t(item), "aria-describedby": `prototype-status-${item}`, "aria-pressed": subject === item, onClick: () => selectSubject(item), children: [_jsxs("strong", { children: [_jsx("span", { className: css.subjectNumber, children: index + 1 }), t(item)] }), _jsx("span", { className: css.subjectTopic, children: subjectLesson(props, item).topic }), _jsx("small", { id: `prototype-status-${item}`, children: t(stages[learning[item].stage]) })] }, item)) }), _jsx(Button, { variant: "primary", disabled: !nextSubject, onClick: followPlan, children: t(nextSubject ? 'prototypeFollowPlan' : 'prototypePlanComplete') })] });
}
function VariantA(props) {
    const { view, select, t } = props;
    return _jsxs("div", { className: css.roleLayout, children: [_jsx(Identity, { ...props }), _jsxs("nav", { className: css.roles, "aria-label": t('prototypeAudience'), children: [_jsx(Button, { "aria-pressed": view === 'today', onClick: () => select('today'), children: t('prototypeMyLearning') }), _jsx(Button, { "aria-pressed": view !== 'today', onClick: () => select('profile'), children: t('prototypeParent') })] }), view === 'today' ? _jsxs(_Fragment, { children: [_jsx(LearningPlan, { ...props }), _jsx(Task, { ...props })] }) : _jsxs(_Fragment, { children: [_jsx(Navigation, { ...props }), _jsx(Content, { ...props })] }), _jsx("p", { className: css.footnote, children: t(view === 'today' ? 'prototypeLearnerHelp' : 'prototypeParentHelp') })] });
}
function VariantB(props) {
    const { view, select, t } = props;
    return _jsxs("div", { className: css.focusLayout, children: [_jsxs("header", { className: css.focusHeader, children: [_jsx("p", { className: css.eyebrow, children: t('prototypeFocus') }), _jsx("h2", { children: t('prototypeNextStep') }), _jsxs("p", { className: css.muted, children: [props.data?.study?.profile.nickname, " \u00B7 ", props.daily?.day] })] }), _jsx(LearningPlan, { ...props }), _jsx(Task, { ...props }), _jsxs("div", { className: css.disclosures, children: [_jsx("h3", { children: t('prototypeAfterLearning') }), ['practice', 'lessons', 'profile'].map(item => _jsxs("div", { className: css.disclosure, children: [_jsxs(Button, { className: css.disclosureButton, "aria-expanded": view === item, onClick: () => select(view === item ? 'today' : item), children: [t(views[item]), _jsx("span", { "aria-hidden": "true", children: view === item ? '−' : '+' })] }), view === item && _jsx(Content, { ...props })] }, item))] })] });
}
function VariantC(props) {
    const { view, t } = props;
    return _jsxs("div", { className: css.directoryLayout, children: [_jsx(Identity, { ...props }), _jsxs("div", { className: css.directoryBody, children: [_jsxs("aside", { className: css.directory, children: [_jsx(LearningPlan, { ...props }), _jsx("p", { className: css.eyebrow, children: t('prototypeParent') }), _jsx(Navigation, { ...props })] }), _jsx("div", { className: css.directoryContent, children: view === 'today' ? _jsx(Task, { ...props }) : _jsxs(_Fragment, { children: [_jsx("header", { className: css.pageHeading, children: _jsx("h2", { children: t(views[view]) }) }), _jsx(Content, { ...props })] }) })] })] });
}
function Task(props) {
    const { subject, t, stage, setStage, answer, setAnswer, submitted, submit, nextSubject, followPlan } = props;
    const task = subjectLesson(props, subject);
    return _jsxs("section", { className: css.task, "aria-label": t('prototypeCurrent'), children: [_jsxs("div", { className: css.taskMeta, children: [_jsx("h2", { children: t(lessons[subject].name) }), _jsx("span", { className: css.badge, role: "status", children: t(stages[stage]) })] }), _jsx("h3", { children: task.topic }), _jsx("p", { className: css.eyebrow, children: t('prototypeDemoLesson') }), _jsx("p", { className: css.muted, children: t(stage === 'finished' ? nextSubject ? 'prototypeFinishedHelp' : 'prototypeAllFinishedHelp' : stage === 'paused' ? 'prototypePausedHelp' : 'prototypeTaskHelp') }), stage === 'learning' && _jsxs("form", { className: css.answer, onSubmit: event => { event.preventDefault(); submit(); }, children: [_jsx("p", { className: css.prompt, children: task.prompt }), _jsxs("label", { children: [t('prototypeAnswer'), _jsx("textarea", { value: answer, onChange: event => setAnswer(event.target.value), rows: 3 })] }), _jsx(Button, { variant: "primary", type: "submit", disabled: !answer.trim(), children: t('prototypeSubmit') }), submitted && _jsx("p", { role: "status", children: t('prototypeSubmitted') })] }), _jsxs("div", { className: css.taskActions, children: [stage === 'finished' ? nextSubject && _jsx(Button, { variant: "primary", onClick: followPlan, children: t('prototypeNextPlanned').replace('{subject}', t(nextSubject)) }) : stage !== 'learning' && _jsx(Button, { variant: "outline", onClick: () => setStage('learning'), children: t('resumeLearning') }), stage === 'learning' && _jsx(Button, { variant: "outline", onClick: () => setStage('paused'), children: t('pauseLearning') }), stage !== 'finished' && _jsx(Button, { onClick: () => setStage('finished'), children: t('prototypeFinishSubject') })] })] });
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