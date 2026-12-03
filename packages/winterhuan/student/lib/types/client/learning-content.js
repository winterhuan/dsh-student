import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Interactive courses generated from the knowledge library, with no daily-plan state. */
import { useRef, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives';
import { studentResourceAddress } from "./resource.js";
import { useLibraryWorkspace } from "./knowledge/library.js";
import css from './learning-content.module.css';
const statusKeys = { planned: 'courseDraft', unknown: 'openmaicUnknown', generating: 'openmaicGenerating', ready: 'openmaicReady', failed: 'openmaicFailed' };
function contentValue(value) {
    return !!value && typeof value === 'object' && 'catalog' in value && 'learnerId' in value && 'termId' in value;
}
/** Display saved interactive courses through the existing authorized resource stream. */
export function LearningSidebar({ sessionId, visible, running, pending, useResource, ...props }) {
    const view = useResource(visible ? studentResourceAddress(sessionId, { kind: 'learning-content' }) : '');
    const data = contentValue(view.value?.data) ? view.value.data : undefined;
    const available = view.status === 'live' && !!data && !data.catalog.error;
    return _jsxs("section", { className: css.sidebar, "aria-label": props.t('contentTitle'), children: [_jsx(LearningContentView, { ...props, sessionId, data, available, working: running || pending }, JSON.stringify([sessionId, data?.learnerId, data?.termId])), view.status === 'failed' && _jsx("p", { role: "alert", children: props.t(view.failure?.code === 'student/invalid-records' ? 'contentInvalid' : 'menuUnavailable') }), !data && view.status === 'live' && _jsx("p", { role: "alert", children: props.t(view.value?.status === 'missing' || view.value?.status === 'legacy' ? 'setupFirst' : 'contentInvalid') }), !data && view.status !== 'live' && view.status !== 'failed' && !running && !pending && _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": props.t('menuLoading'), children: _jsx("span", {}) }), data?.catalog.error && _jsx("p", { role: "alert", children: data.catalog.error })] });
}
function LearningContentView({ sessionId, data, available, working, t, openLesson, pollLesson, prepareLesson, resumeRequest, syncLesson, repeatLesson, finishLesson, readResult, openKnowledge }) {
    const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
    const lock = useRef(false);
    const [progress, setProgress] = useState({});
    const [results, setResults] = useState({});
    const owned = (item) => !!data?.learnerId && item.learnerId === data.learnerId && item.termId === data.termId;
    const lessons = data?.catalog.lessons.filter(owned) ?? [];
    async function run(action) {
        if (lock.current)
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        setMessage('');
        try {
            await action();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('menuUnavailable'));
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    return _jsxs("div", { className: css.menu, children: [_jsxs("header", { children: [_jsx("h2", { children: t('contentTitle') }), _jsx(Button, { size: "sm", onClick: openKnowledge, children: t('contentChoose') })] }), working && _jsx("p", { role: "status", children: t('contentPreparing') }), error && _jsx("p", { role: "alert", children: error }), message && _jsx("p", { role: "status", children: message }), !lessons.length && !data?.requests?.length && data && !working && _jsx("p", { children: t('contentEmpty') }), data?.requests?.filter(request => !request.lessonId && request.learnerId === data.learnerId && request.termId === data.termId).map(request => _jsxs("article", { children: [_jsx("h3", { children: request.title }), _jsx("p", { children: t('courseDraft') }), _jsx(Button, { disabled: busy || working || !available || !resumeRequest, onClick: () => void run(async () => { await resumeRequest?.(sessionId, request.id); }), children: t('contentPrepare') })] }, request.id)), !!lessons.length && _jsxs("section", { children: [_jsx("h3", { children: t('contentCourses') }), _jsx("div", { className: css.catalog, children: lessons.map(lesson => {
                            const checked = progress[lesson.id]?.updatedAt === lesson.updatedAt ? progress[lesson.id] : undefined;
                            const state = checked?.result?.status ?? lesson.status;
                            const querying = ['generating', 'unknown'].includes(state);
                            const reviewed = !lesson.purpose || lesson.quality?.status === 'passed' && !!lesson.quality.reviewId;
                            const playable = lesson.status === 'ready' && reviewed && lesson.quality?.status !== 'rejected' && !!lesson.feedback && !!lesson.classroomId && !!lesson.learnerKey && !!lesson.blockId;
                            const course = data?.catalog.courses?.find(item => item.id === lesson.course?.id);
                            const attempts = data?.attempts?.filter(attempt => attempt.course_id === lesson.id && attempt.started_at !== null) ?? [];
                            return _jsxs("article", { children: [_jsx("h3", { children: lesson.title }), course && _jsx("p", { children: course.unit }), _jsx("p", { children: t(lesson.quality?.status === 'rejected' ? 'courseRejected' : state === 'ready' && !playable ? 'courseReview' : statusKeys[state]) }), lesson.error && _jsx("p", { role: "alert", children: lesson.error }), checked && _jsxs("p", { role: "status", children: [t(checked.failure ? 'courseProgressError' : 'courseCheckedAt'), !checked.failure && ' · ' + new Date(checked.checkedAt).toLocaleTimeString()] }), lesson.quality?.status === 'rejected' ? _jsxs("details", { children: [_jsx("summary", { children: t('courseReviewDetails') }), _jsx("p", { children: lesson.quality.notes })] })
                                        : _jsx(Button, { variant: playable ? 'primary' : 'outline', disabled: !available || busy || !playable && !querying && working, onClick: () => void run(async () => {
                                                if (querying) {
                                                    const result = await pollLesson(sessionId, lesson.id, new AbortController().signal);
                                                    setProgress(previous => ({ ...previous, [lesson.id]: { ...result, updatedAt: lesson.updatedAt } }));
                                                    return;
                                                }
                                                if (!playable) {
                                                    await prepareLesson(sessionId, lesson.id);
                                                    return;
                                                }
                                                const result = await openLesson(sessionId, lesson.id);
                                                if (result.status !== 'opened')
                                                    throw new Error(t(result.status === 'login-required' ? 'classroomLoginRequired' : result.status === 'identity-mismatch' ? 'classroomIdentityMismatch' : 'classroomUnavailable'));
                                                setMessage(t('menuPlaying'));
                                            }), children: t(playable ? lesson.activity?.state === 'paused' || lesson.activity?.state === 'learning' ? 'contentResume' : 'contentOpenCourse' : querying ? 'openmaicQuery' : 'contentPrepare') }), playable && syncLesson && _jsx(Button, { variant: "outline", disabled: !available || busy, onClick: () => void run(async () => { await syncLesson(sessionId, lesson.id); setMessage(t('contentSynced')); }), children: t('contentSync') }), playable && repeatLesson && _jsx(Button, { variant: "outline", disabled: !available || busy, onClick: () => void run(async () => { const result = await repeatLesson(sessionId, lesson.id); if (result.status !== 'opened')
                                            throw new Error(t('classroomUnavailable')); setMessage(t('menuPlaying')); }), children: t('contentRepeat') }), playable && finishLesson && attempts[0] && attempts[0].state !== 'completed' && _jsx(Button, { variant: "outline", disabled: !available || busy, onClick: () => void run(async () => { await finishLesson(sessionId, lesson.id); setMessage(t('contentCompleted')); }), children: t('contentFinish') }), attempts.map(attempt => _jsxs("details", { children: [_jsxs("summary", { children: [new Date(attempt.started_at).toLocaleString(), " \u00B7 ", t('contentResult'), ": ", attempt.correct_count ?? 0, " / ", attempt.question_count ?? 0, !!attempt.pending_count && ` · ${t('contentPending')}: ${attempt.pending_count}`, attempt.state === 'completed' && ` · ${t('contentCompleted')}`] }), readResult && _jsx(Button, { size: "sm", disabled: busy, onClick: () => void run(async () => { const result = await readResult(sessionId, attempt.attempt_id); if (!studyDetail(result))
                                                    throw new Error(t('menuUnavailable')); setResults(previous => ({ ...previous, [attempt.attempt_id]: result })); }), children: t('contentAnswers') }), results[attempt.attempt_id]?.answers.map(answer => _jsxs("div", { children: [_jsx("p", { children: answer.question }), _jsxs("p", { children: [t('contentAnswer'), ": ", Array.isArray(answer.rawAnswer) ? answer.rawAnswer.join(', ') : answer.rawAnswer] }), answer.assessments.map(assessment => _jsxs("p", { children: [assessment.revision, ". ", t(assessment.state !== 'accepted' ? 'contentPending' : assessment.result === 'correct' ? 'correct' : assessment.result === 'partial' ? 'partial' : 'incorrect'), " \u00B7 ", assessment.feedback] }, assessment.revision))] }, answer.responseId))] }, attempt.attempt_id))] }, lesson.id);
                        }) })] })] });
}
function studyDetail(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value) && 'attempt' in value && Array.isArray(value.answers);
}
/** Browse and manage textbooks in the primary knowledge library. */
export function KnowledgeHome({ t, useSessions, useResource, renderSlot }) {
    const sessions = useSessions(state => state.ids.map(id => state.byId[id]).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && item.projectionValues?.agentPreset === 'student'), (a, b) => a.length === b.length && a.every((item, i) => item === b[i]));
    const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions);
    return _jsx("main", { className: css.root, "data-learner-library": true, "aria-label": t('menuLibrary'), children: _jsxs("div", { className: css.page, children: [_jsxs("header", { children: [_jsx("h1", { children: t('menuLibrary') }), workspaces.length > 1 && _jsx("select", { "aria-label": t('menuWorkspace'), value: session?.cwd, onChange: event => selectWorkspace(event.target.value), children: workspaces.map(item => _jsx("option", { value: item.cwd, children: item.cwd }, item.cwd)) })] }), session
                    ? _jsx(LibrarySections, { sessionId: session.id, t: t, useResource: (useResource), renderSlot: renderSlot }, session.id)
                    : _jsx("p", { children: t('menuNoSession') })] }) });
}
function LibrarySections({ sessionId, t, useResource, renderSlot }) {
    const [section, setSection] = useState('shelf');
    const view = useResource(studentResourceAddress(sessionId, { kind: 'settings' }));
    const data = view.value?.data;
    const profile = settingsValue(data) ? data.profile : undefined;
    const grade = profile && (profile.grade === 2 ? t('gradeTwo') : profile.grade === 1 ? t('gradeOne') : t('menuGrade').replace('{n}', String(profile.grade)));
    return _jsxs(_Fragment, { children: [profile && grade && _jsx("p", { className: css.profile, children: [profile.region, t(profile.schoolSystem), t('menuVolume').replace('{grade}', grade).replace('{term}', t(profile.term))].join(' · ') }), _jsx(SegmentedControl, { id: "knowledge-sections", className: css.libraryMenu, label: t('menuLibrary'), value: section, onChange: setSection, options: [{ value: 'shelf', label: t('menuShelf') }, { value: 'manage', label: t('menuManageBooks') }] }), _jsx("div", { role: "tabpanel", id: `knowledge-sections-${section}-panel`, "aria-labelledby": `knowledge-sections-${section}`, children: renderSlot('student.knowledge.textbooks', { subject: 'all', maintenance: section === 'manage', workspaceSessionId: sessionId }) })] });
}
function settingsValue(value) {
    return !!value && typeof value === 'object' && 'profile' in value && 'termId' in value;
}
//# sourceMappingURL=learning-content.js.map