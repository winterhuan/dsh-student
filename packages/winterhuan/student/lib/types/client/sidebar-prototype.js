import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Three editable learning-plan layouts on the existing session route, selected with ?variant=A|B|C. */
import { useEffect, useState } from 'react';
import { Button, Input } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './sidebar-prototype.module.css';
const variants = ['A', 'B', 'C'];
const names = { A: 'prototypeA', B: 'prototypeB', C: 'prototypeC' };
const views = { today: 'learningEntry', practice: 'parentPractice', lessons: 'lessonHistory', profile: 'parentProfile' };
const stages = { ready: 'prototypeReady', learning: 'learningNow', paused: 'prototypePaused', finished: 'prototypeFinished', skipped: 'prototypeSkipped' };
const methods = { lesson: 'prototypeLessonMethod', questions: 'prototypeQuestionMethod' };
const subjects = ['chinese', 'math', 'english'];
const lessons = {
    chinese: { name: 'prototypeChineseLearning', topic: 'prototypeChineseTopic', prompt: 'prototypeChinesePrompt', explanation: 'prototypeChineseExplanation' },
    math: { name: 'prototypeMathLearning', topic: 'prototypeMathTopic', prompt: 'prototypeMathPrompt', explanation: 'prototypeMathExplanation' },
    english: { name: 'prototypeEnglishLearning', topic: 'prototypeEnglishTopic', prompt: 'prototypeEnglishPrompt', explanation: 'prototypeEnglishExplanation' },
};
function freshLearning() { return { stage: 'ready', step: 0, answers: { lesson: { text: '', submitted: false }, questions: { text: '', submitted: false } } }; }
/** Render read-only records with in-memory plan and learning actions; no business mutations enter this prototype. */
export function SidebarPrototype(props) {
    const [variant, setVariant] = useState(() => {
        const value = new URLSearchParams(window.location.search).get('variant');
        return value === 'B' || value === 'C' ? value : 'A';
    });
    const [view, select] = useState('today');
    // shortcut: sample plans and teaching content stay in memory; connect validated plan actions after layout selection.
    const [tasks, setTasks] = useState(() => subjects.map(subject => ({ id: subject, subject, title: props.t(lessons[subject].topic), method: subject === 'math' ? 'questions' : 'lesson', ...freshLearning() })));
    const [selectedId, setSelectedId] = useState('chinese');
    const [editor, setEditor] = useState();
    const active = tasks.find(task => task.id === selectedId) ?? tasks[0];
    const next = tasks.find(task => task.stage !== 'finished' && task.stage !== 'skipped');
    function update(id, change) {
        setTasks(current => current.map(task => task.id === id ? { ...task, ...change,
            ...(!change.stage && change.method && change.method !== task.method && task.stage === 'learning' ? { stage: 'paused' } : {}),
        } : task));
    }
    function selectTask(id, start = false) {
        setTasks(current => current.map(task => task.id === id && start ? { ...task, stage: 'learning' } : task.id !== id && task.stage === 'learning' ? { ...task, stage: 'paused' } : task));
        setSelectedId(id);
        select('today');
    }
    function move(id, direction) {
        setTasks(current => {
            const index = current.findIndex(task => task.id === id), destination = index + direction;
            if (index < 0 || destination < 0 || destination >= current.length)
                return current;
            const reordered = [...current];
            const [task] = reordered.splice(index, 1);
            reordered.splice(destination, 0, task);
            return reordered;
        });
    }
    function save(fields) {
        if (editor?.id) {
            const original = tasks.find(task => task.id === editor.id);
            update(original.id, { ...(original.title !== fields.title || original.subject !== fields.subject ? freshLearning() : {}), ...fields });
        }
        else {
            const id = crypto.randomUUID();
            setTasks(current => [...current.map(task => task.stage === 'learning' ? { ...task, stage: 'paused' } : task), { id, ...fields, ...freshLearning() }]);
            setSelectedId(id);
        }
        setEditor(undefined);
    }
    function switchVariant(nextVariant) {
        const url = new URL(window.location.href);
        url.searchParams.set('variant', nextVariant);
        window.history.replaceState(window.history.state, '', url);
        setVariant(nextVariant);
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
    const shared = { ...props, tasks, active, next, selectTask, update, move,
        remove: id => { setTasks(current => current.filter(task => task.id !== id)); setEditor(current => current?.id === id ? undefined : current); },
        followPlan: () => { if (next)
            selectTask(next.id, true); }, editor,
        edit: task => setEditor(task ? { id: task.id, fields: { subject: task.subject, title: task.title, method: task.method } } : { fields: { subject: active?.subject ?? 'chinese', title: '', method: active?.method ?? 'lesson' } }),
        closeEditor: () => setEditor(undefined), changeFields: fields => setEditor(current => current ? { ...current, fields } : current), save, view, select,
    };
    return _jsxs(_Fragment, { children: [_jsx("main", { className: css.prototype, "data-prototype-variant": variant, "aria-label": props.t('prototypeTitle'), children: variant === 'A' ? _jsx(VariantA, { ...shared }) : variant === 'B' ? _jsx(VariantB, { ...shared }) : _jsx(VariantC, { ...shared }) }), props.visible && _jsxs("aside", { className: css.switcher, "aria-label": props.t('prototypeSwitch'), children: [_jsx(Button, { size: "sm", onClick: () => cycle(-1), "aria-label": props.t('prototypePrevious'), children: "\u2190" }), _jsxs("div", { "aria-live": "polite", children: [_jsxs("strong", { children: [variant, " \u00B7 ", props.t(names[variant])] }), _jsxs("small", { children: [active && `${props.t(active.subject)} · ${props.t(methods[active.method])} · ${props.t(stages[active.stage])} · `, props.t('prototypeOnly')] })] }), _jsx(Button, { size: "sm", onClick: () => cycle(1), "aria-label": props.t('prototypeNext'), children: "\u2192" })] })] });
}
function Identity({ data, daily, t }) {
    return _jsxs("header", { className: css.identity, children: [_jsx("p", { children: data?.study?.profile.nickname ?? t('prototypeLearner') }), _jsx("span", { className: css.muted, children: daily?.day })] });
}
function Navigation({ view, select, t }) {
    const items = ['practice', 'lessons', 'profile'];
    return _jsx("nav", { className: css.navigation, "aria-label": t('prototypeNavigation'), children: items.map(item => _jsx(Button, { size: "sm", "aria-current": view === item ? 'page' : undefined, onClick: () => select(view === item ? 'today' : item), children: t(views[item]) }, item)) });
}
function MethodChoice({ value, onChange, t }) {
    return _jsxs("fieldset", { className: css.methodChoice, children: [_jsx("legend", { children: t('prototypeMethod') }), ['lesson', 'questions'].map(method => _jsxs("label", { "data-selected": value === method, children: [_jsx("input", { type: "radio", name: "prototype-method", value: method, checked: value === method, onChange: () => onChange(method) }), _jsxs("span", { children: [_jsx("strong", { children: t(methods[method]) }), _jsx("small", { children: t(method === 'lesson' ? 'prototypeLessonHelp' : 'prototypeQuestionHelp') })] })] }, method))] });
}
function PlanEditor({ editor, save, closeEditor, changeFields: setFields, t }) {
    const fields = editor.fields;
    return _jsxs("form", { className: css.editor, "aria-label": t(editor?.id ? 'prototypeEditTask' : 'prototypeAddTask'), onSubmit: event => { event.preventDefault(); if (fields.title.trim())
            save({ ...fields, title: fields.title.trim() }); }, children: [_jsx("h3", { children: t(editor?.id ? 'prototypeEditTask' : 'prototypeAddTask') }), _jsxs("label", { children: [t('subject'), _jsx("select", { value: fields.subject, onChange: event => setFields({ ...fields, subject: subjects.find(subject => subject === event.target.value) }), children: subjects.map(subject => _jsx("option", { value: subject, children: t(subject) }, subject)) })] }), _jsxs("label", { children: [t('prototypeTaskTitle'), _jsx(Input, { autoFocus: true, required: true, value: fields.title, placeholder: t('prototypeTitlePlaceholder'), onChange: event => setFields({ ...fields, title: event.target.value }) })] }), _jsx(MethodChoice, { t: t, value: fields.method, onChange: method => setFields({ ...fields, method }) }), editor?.id && _jsx("p", { className: css.muted, children: t('prototypeEditHelp') }), _jsxs("div", { className: css.taskActions, children: [_jsx(Button, { variant: "primary", type: "submit", disabled: !fields.title.trim(), children: t('prototypeSaveTask') }), _jsx(Button, { onClick: closeEditor, children: t('prototypeCancel') })] })] });
}
function LearningPlan(props) {
    const { tasks, active, next, selectTask, update, move, remove, followPlan, editor, edit, t, grouped } = props;
    const completed = tasks.filter(task => task.stage === 'finished').length;
    const groups = grouped ? subjects.map(subject => ({ subject, tasks: tasks.filter(task => task.subject === subject) })) : [{ subject: undefined, tasks }];
    return _jsxs("section", { className: css.plan, "aria-label": t('prototypePlan'), children: [_jsxs("header", { className: css.planHeading, children: [_jsxs("div", { children: [_jsx("h2", { children: t('prototypePlan') }), _jsx("p", { className: css.muted, role: "status", children: t('prototypePlanProgress').replace('{done}', String(completed)).replace('{total}', String(tasks.length)) })] }), _jsx(Button, { variant: "outline", size: "sm", onClick: () => edit(), children: t('prototypeAddTask') })] }), _jsx("p", { className: css.muted, children: t('prototypePlanHelp') }), editor && _jsx(PlanEditor, { ...props }, editor.id ?? 'new'), _jsx("div", { className: css.planGroups, children: groups.map(group => _jsxs("div", { className: css.planGroup, children: [group.subject && _jsxs("h3", { children: [t(group.subject), " ", _jsx("span", { className: css.muted, children: group.tasks.length })] }), _jsx("ol", { className: css.planList, children: group.tasks.map(task => {
                                const index = tasks.indexOf(task);
                                return _jsxs("li", { className: css.planRow, "data-selected": active?.id === task.id, children: [_jsxs("div", { className: css.planRowHeading, children: [_jsx("span", { className: css.order, children: index + 1 }), _jsx(Button, { className: css.taskTitle, "aria-pressed": active?.id === task.id, onClick: () => selectTask(task.id), children: task.title }), _jsx("span", { className: css.badge, children: t(task.subject) })] }), _jsxs("div", { className: css.planRowMeta, children: [_jsxs("label", { children: [t('prototypeMethod'), _jsxs("select", { "aria-label": `${t('prototypeMethod')} · ${task.title}`, value: task.method, onChange: event => update(task.id, { method: event.target.value === 'questions' ? 'questions' : 'lesson' }), children: [_jsx("option", { value: "lesson", children: t('prototypeLessonMethod') }), _jsx("option", { value: "questions", children: t('prototypeQuestionMethod') })] })] }), _jsx("span", { className: css.muted, children: t(stages[task.stage]) })] }), _jsxs("div", { className: css.rowActions, children: [_jsx(Button, { size: "sm", onClick: () => edit(task), children: t('prototypeEditTask') }), _jsx(Button, { size: "sm", disabled: index === 0, onClick: () => move(task.id, -1), children: t('prototypeMoveUp') }), _jsx(Button, { size: "sm", disabled: index === tasks.length - 1, onClick: () => move(task.id, 1), children: t('prototypeMoveDown') }), task.stage !== 'finished' && _jsx(Button, { size: "sm", onClick: () => update(task.id, { stage: task.stage === 'skipped' ? 'ready' : 'skipped' }), children: t(task.stage === 'skipped' ? 'prototypeRestoreTask' : 'prototypeSkipTask') }), _jsx(Button, { size: "sm", onClick: () => remove(task.id), children: t('prototypeRemoveTask') })] })] }, task.id);
                            }) })] }, group.subject ?? 'all')) }), !tasks.length && _jsx("p", { className: css.empty, children: t('prototypeEmptyPlan') }), _jsx(Button, { variant: "primary", disabled: !next, onClick: followPlan, children: t(next ? 'prototypeFollowPlan' : tasks.length && completed === tasks.length ? 'prototypePlanComplete' : 'prototypeNoNext') }), next && _jsx("p", { className: css.muted, children: t('prototypeNextPlanned').replace('{task}', `${t(next.subject)} · ${next.title}`) })] });
}
function VariantA(props) {
    return _jsxs("div", { className: css.roleLayout, children: [_jsx(Identity, { ...props }), _jsx(LearningPlan, { ...props }), _jsx(Task, { ...props }), _jsx(Navigation, { ...props }), props.view !== 'today' && _jsx(Content, { ...props })] });
}
function VariantB(props) {
    return _jsxs("div", { className: css.focusLayout, children: [_jsx(Identity, { ...props }), _jsx(LearningPlan, { ...props, grouped: true }), _jsx(Task, { ...props }), _jsxs("details", { className: css.details, children: [_jsx("summary", { children: props.t('prototypeParent') }), _jsx(Navigation, { ...props }), props.view !== 'today' && _jsx(Content, { ...props })] })] });
}
function VariantC(props) {
    return _jsxs("div", { className: css.directoryLayout, children: [_jsx(Identity, { ...props }), _jsxs("div", { className: css.directoryBody, children: [_jsx(LearningPlan, { ...props }), _jsxs("div", { className: css.directoryContent, children: [_jsx(Task, { ...props }), _jsx(Navigation, { ...props }), props.view !== 'today' && _jsx(Content, { ...props })] })] })] });
}
function Task({ active: task, next, selectTask, update, followPlan, t }) {
    if (!task)
        return null;
    const response = task.answers[task.method];
    const lesson = lessons[task.subject];
    const isLesson = task.method === 'lesson';
    return _jsxs("section", { className: css.task, "aria-label": t('prototypeCurrent'), children: [_jsxs("div", { className: css.taskMeta, children: [_jsx("h2", { children: t(lesson.name) }), _jsx("span", { className: css.badge, children: t(stages[task.stage]) })] }), _jsx("h3", { children: task.title }), _jsx("p", { children: t(methods[task.method]) }), _jsx("p", { className: css.muted, children: t(isLesson ? 'prototypeLessonHelp' : 'prototypeQuestionHelp') }), _jsx("p", { className: css.footnote, children: t('prototypeDemoLesson') }), task.stage === 'learning' && _jsxs(_Fragment, { children: [isLesson && _jsxs(_Fragment, { children: [_jsx("ol", { className: css.lessonSteps, children: ['prototypeExplain', 'prototypeTry', 'prototypeReview'].map((key, index) => _jsx("li", { "aria-current": task.step === index ? 'step' : undefined, children: t(key) }, key)) }), task.step === 0 && _jsxs("div", { className: css.lessonContent, children: [_jsx("h3", { children: t('prototypeExplain') }), _jsx("p", { children: t(lesson.explanation) }), _jsx(Button, { variant: "outline", onClick: () => update(task.id, { step: 1 }), children: t('prototypeTry') })] }), task.step === 2 && _jsxs("div", { className: css.lessonContent, children: [_jsx("h3", { children: t('prototypeReview') }), _jsx("p", { children: t(lesson.explanation) }), _jsx(Button, { onClick: () => update(task.id, { step: 1 }), children: t('prototypeBackToQuestion') })] })] }), (!isLesson || task.step === 1) && _jsxs("form", { className: css.answer, onSubmit: event => { event.preventDefault(); update(task.id, { answers: { ...task.answers, [task.method]: { ...response, submitted: true } } }); }, children: [_jsx("h3", { children: t(isLesson ? 'prototypeTry' : 'prototypeQuestionPreview') }), _jsx("p", { className: css.prompt, children: t(lesson.prompt) }), _jsxs("label", { children: [t('prototypeAnswer'), _jsx("textarea", { value: response.text, onChange: event => update(task.id, { answers: { ...task.answers, [task.method]: { text: event.target.value, submitted: false } } }), rows: 3 })] }), _jsx(Button, { variant: "primary", type: "submit", disabled: !response.text.trim(), children: t('prototypeSubmit') }), response.submitted && _jsx("p", { role: "status", children: t('prototypeSubmitted') }), isLesson && _jsx(Button, { variant: "outline", onClick: () => update(task.id, { step: 2 }), children: t('prototypeReview') })] })] }), _jsx("div", { className: css.taskActions, children: task.stage === 'finished' ? next && _jsx(Button, { variant: "primary", onClick: followPlan, children: t('prototypeContinuePlan') }) : _jsxs(_Fragment, { children: [task.stage !== 'learning' ? _jsx(Button, { variant: "primary", onClick: () => selectTask(task.id, true), children: t(task.stage === 'paused' ? 'resumeLearning' : isLesson ? 'prototypeStartLesson' : 'prototypeGenerateQuestions') }) : _jsx(Button, { variant: "outline", onClick: () => update(task.id, { stage: 'paused' }), children: t('pauseLearning') }), task.stage === 'learning' && _jsx(Button, { onClick: () => update(task.id, { stage: 'finished' }), children: t('prototypeFinishSubject') })] }) })] });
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