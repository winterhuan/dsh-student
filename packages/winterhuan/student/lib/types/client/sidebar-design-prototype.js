import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Three development-only sidebar layouts via ?variant=A/B/C; synthetic progress stays in memory. */
import { useEffect, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives';
import css from './sidebar-design-prototype.module.css';
const variants = ['A', 'B', 'C'];
const tasks = [
    { titleKey: 'designArrays', detailKey: 'designArraysDetail' },
    { titleKey: 'designRotate', detailKey: 'designRotateDetail' },
];
/** Compare child-first layouts in DSH without opening classrooms or writing learning records. */
export function SidebarDesignPrototype({ t, visible }) {
    const [variant, setVariant] = useState(() => {
        const value = new URLSearchParams(window.location.search).get('variant');
        return variants.find(item => item === value) ?? 'A';
    });
    const [stage, setStage] = useState('ready');
    const [current, setCurrent] = useState(0);
    const [parent, setParent] = useState(false);
    const [tab, setTab] = useState('learn');
    const title = t(variant === 'A' ? 'designFocus' : variant === 'B' ? 'designRoute' : 'designSeparate');
    function choose(next) {
        const url = new URL(window.location.href);
        url.searchParams.set('variant', next);
        window.history.replaceState(window.history.state, '', url);
        setVariant(next);
    }
    function cycle(delta) { choose(variants[(variants.indexOf(variant) + delta + variants.length) % variants.length]); }
    useEffect(() => {
        if (!visible)
            return;
        function key(event) {
            if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="tablist"]')))
                return;
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
                return;
            event.preventDefault();
            cycle(event.key === 'ArrowLeft' ? -1 : 1);
        }
        window.addEventListener('keydown', key);
        return () => window.removeEventListener('keydown', key);
    }, [variant, visible]);
    const learning = { t, stage, current, setStage, complete: () => {
            if (current + 1 === tasks.length)
                setStage('done');
            else {
                setCurrent(current + 1);
                setStage('ready');
            }
        } };
    return _jsxs("section", { className: css.root, "aria-label": t('designTitle'), hidden: !visible, children: [_jsxs("header", { className: css.header, children: [_jsxs("div", { children: [_jsx("p", { children: t('designSubject') }), _jsx("h2", { children: t('designTitle') })] }), stage !== 'empty' && stage !== 'blocked' && _jsx("span", { className: css.count, children: t('designCount').replace('{done}', String(stage === 'done' ? tasks.length : current)).replace('{total}', String(tasks.length)) })] }), stage === 'blocked' || stage === 'empty' ? _jsxs("section", { className: css.empty, role: "status", children: [_jsx("h3", { children: t(stage === 'blocked' ? 'designBlocked' : 'designEmpty') }), _jsx("p", { children: t(stage === 'blocked' ? 'designBlockedHelp' : 'designEmptyHelp') }), _jsx(Button, { variant: "outline", onClick: () => setParent(true), children: t('designAskParent') })] }) : stage === 'done' ? _jsxs("section", { className: css.done, role: "status", children: [_jsx("span", { className: css.completeMark, "aria-hidden": "true", children: "\u2713" }), _jsx("h3", { children: t('designDone') }), _jsx("p", { children: t('designDoneHelp') }), _jsx("ul", { children: tasks.map(task => _jsx("li", { children: t(task.titleKey) }, task.titleKey)) })] }) : variant === 'A' ? _jsx(VariantA, { ...learning }) : variant === 'B' ? _jsx(VariantB, { ...learning }) : _jsxs(_Fragment, { children: [_jsx(SegmentedControl, { id: "sidebar-design-sections", label: t('designTitle'), value: tab, onChange: setTab, options: [{ value: 'learn', label: t('designLearnTab') }, { value: 'plan', label: t('designPlanTab') }] }), _jsx("div", { role: "tabpanel", id: `sidebar-design-sections-${tab}-panel`, "aria-labelledby": `sidebar-design-sections-${tab}`, children: tab === 'learn' ? _jsx(VariantC, { ...learning }) : _jsxs("section", { className: css.overview, children: [_jsx("p", { children: t('designEnding') }), _jsx(TaskList, { t: t, current: current }), _jsx(Button, { variant: "outline", onClick: () => setTab('learn'), children: t('designBackLearning') })] }) })] }), _jsxs("details", { className: css.parent, open: parent, onToggle: event => setParent(event.currentTarget.open), children: [_jsx("summary", { children: t('designParent') }), _jsxs("div", { className: css.parentBody, children: [_jsx("h3", { children: t('designScope') }), _jsx("p", { children: t('designSource') }), stage === 'blocked' && _jsx("p", { role: "alert", children: t('designParentBlocked') }), _jsxs("details", { children: [_jsx("summary", { children: t('menuBasis') }), _jsx("p", { children: t('menuSchoolReason') })] }), _jsxs("details", { children: [_jsx("summary", { children: t('menuAdjust') }), _jsx("p", { children: t('designAdjustment') }), stage !== 'empty' && _jsx(TaskList, { t: t, current: stage === 'done' ? tasks.length : current })] }), _jsxs("details", { children: [_jsx("summary", { children: t('menuLearningProgress') }), _jsx("p", { children: t('designEvidence') })] })] })] }), _jsxs("div", { className: css.switcher, role: "group", "aria-label": t('designSwitcher'), children: [_jsxs("div", { className: css.switcherRow, children: [_jsx(Button, { "aria-label": t('designPrevious'), onClick: () => cycle(-1), children: "\u2190" }), _jsxs("strong", { "aria-live": "polite", children: [variant, " \u00B7 ", title] }), _jsx(Button, { "aria-label": t('designNext'), onClick: () => cycle(1), children: "\u2192" })] }), _jsxs("label", { children: [t('designState'), _jsx("select", { value: stage, onChange: event => { setStage(event.target.value); setCurrent(0); }, children: [['ready', 'designReady'], ['learning', 'learningNow'], ['paused', 'roundPaused'], ['done', 'menuFinished'], ['blocked', 'designNeedsParent'], ['empty', 'designNoPlan']].map(([value, label]) => _jsx("option", { value: value, children: t(label) }, value)) })] }), _jsx("small", { children: t('designPreview') })] })] });
}
function VariantA(props) {
    const { t, current, stage } = props;
    return _jsxs(_Fragment, { children: [_jsxs("section", { className: css.focus, children: [_jsx("p", { className: css.eyebrow, children: t(stage === 'paused' ? 'designSaved' : 'designNow') }), _jsx("h3", { children: t(tasks[current].titleKey) }), _jsx("p", { children: t(tasks[current].detailKey) }), _jsx(Activity, { ...props }), _jsx(LearningActions, { ...props })] }), _jsxs("details", { className: css.upNext, children: [_jsx("summary", { children: t('designTodayOverview') }), _jsx(TaskList, { t: t, current: current })] }), _jsx("p", { className: css.ending, children: t('designEnding') })] });
}
function VariantB(props) {
    const { t, current } = props;
    return _jsxs("section", { className: css.route, children: [_jsx("p", { children: t('designRouteHelp') }), _jsxs("ol", { "aria-label": t('designPlanTab'), children: [tasks.map((task, index) => _jsxs("li", { "aria-current": index === current ? 'step' : undefined, "data-complete": index < current, children: [_jsx("span", { className: css.step, "aria-hidden": "true", children: index < current ? '✓' : index + 1 }), _jsxs("div", { children: [_jsx("p", { className: css.eyebrow, children: t(index < current ? 'menuFinished' : index === current ? 'designNow' : 'designLater') }), _jsx("h3", { children: t(task.titleKey) }), index === current && _jsxs(_Fragment, { children: [_jsx("p", { children: t(task.detailKey) }), _jsx(Activity, { ...props }), _jsx(LearningActions, { ...props })] })] })] }, task.titleKey)), _jsxs("li", { children: [_jsx("span", { className: css.step, "aria-hidden": "true", children: "\u2713" }), _jsx("p", { children: t('designEnding') })] })] })] });
}
function VariantC(props) {
    const { t, current } = props;
    return _jsxs("section", { className: css.study, children: [_jsxs("div", { className: css.studyHeading, children: [_jsx("p", { className: css.eyebrow, children: t('designGoal') }), _jsx("h3", { children: t(tasks[current].titleKey) }), _jsx("p", { children: t(tasks[current].detailKey) })] }), _jsx(Activity, { ...props }), _jsx(LearningActions, { ...props })] });
}
function TaskList({ t, current }) {
    return _jsx("ol", { className: css.taskList, children: tasks.map((task, index) => _jsxs("li", { children: [_jsx("span", { children: t(task.titleKey) }), _jsx("small", { children: t(index < current ? 'menuFinished' : index === current ? 'designNow' : 'designLater') })] }, task.titleKey)) });
}
function LearningActions({ t, stage, setStage, complete }) {
    return _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "primary", onClick: stage === 'learning' ? complete : () => setStage('learning'), children: t(stage === 'learning' ? 'designFinish' : stage === 'paused' ? 'resumeLearning' : 'designStart') }), stage === 'learning' && _jsx(Button, { variant: "outline", onClick: () => setStage('paused'), children: t('pauseLearning') }), stage === 'paused' && _jsx("p", { role: "status", children: t('designPauseHelp') })] });
}
function Activity({ t, stage, current }) {
    const [columns, setColumns] = useState(4);
    return _jsxs("div", { className: css.activity, children: [_jsx("div", { className: css.dots, style: { gridTemplateColumns: `repeat(${columns}, 1fr)` }, role: "img", "aria-label": t('designDots').replace('{rows}', String(12 / columns)).replace('{columns}', String(columns)), children: Array.from({ length: 12 }, (_, index) => _jsx("span", {}, index)) }), stage === 'learning' && _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", onClick: () => setColumns(columns === 4 ? 3 : 4), children: t('designTurn') }), _jsx("p", { children: t(current === 0 ? 'designTryArrays' : 'designTryRotate') })] })] });
}
//# sourceMappingURL=sidebar-design-prototype.js.map