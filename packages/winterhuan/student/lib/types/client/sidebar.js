import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { registerModeTab } from "./mode.js";
import { registerOpenmaicSettings } from "./openmaic-settings.js";
import { IconPlayOutlineRegular, IconLayersOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives';
import { useEffect, useState } from 'react';
import { NS, zh, en } from "./locales.js";
import { tutorBridge } from "./bridge.js";
import { TextbookLibrary } from "./textbooks-view.js";
import { LearningSidebar, KnowledgeHome } from "./learning-content.js";
import { KnowledgeShelf, createShelfStore } from "./knowledge/library.js";
import { NS as knowledgeNS, zh as knowledgeZh, en as knowledgeEn } from "./knowledge/copy.js";
import { registerTeachingAids } from "./teaching-aids.js";
import { mountStudentResource } from "./resource.js";
import { createStudentDraftStore } from "./drafts.js";
import { createStudentManualActions } from "./manual-actions.js";
import { ParentSettings } from "./forms.js";
import { useStudy } from "./workspace.js";
import { knowledgeGenerationPrompt } from "./prompts.js";
export const name = 'student';
export const inject = ['slots', 'sessions', 'workspaces', 'uiSession', 'uiWorkspace', 'locale', 'sidebarRightTabs', 'sidebarRight', 'remote', 'resources', 'conversation', 'layout'];
const knowledgePanel = 'student-knowledge';
function studentCallbacks(scope) {
    const t = scope.locale.bind(NS);
    return {
        openKnowledge: () => scope.layout.selectPanel(knowledgePanel),
        textbookActions: (sessionId) => ({
            async command(request) { const result = await scope.remote.student.textbooks(sessionId, request, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
            async devices(revoke) { const result = await scope.remote.student.textbookDevices(sessionId, revoke, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
            async upload(request) { const result = await scope.remote.student.textbookUpload(sessionId, request, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
            async image(bookId, pageId, kind, index, candidate, revision) { const result = await scope.remote.student.textbookImage(sessionId, bookId, pageId, kind, index, candidate, revision, new AbortController().signal); if (!result.ok)
                throw new Error(result.error.message); return result.value; },
        }),
        saveSettings: createStudentManualActions(scope.remote.student).saveSettings,
        pollLesson: async (sessionId, lessonId, signal) => { const result = await scope.remote.studentOpenmaicPlayback.progress(sessionId, lessonId, signal); if (!result.ok)
            throw new Error(result.error.message); return result.value; },
        openLesson: async (sessionId, lessonId) => { const result = await scope.remote.studentOpenmaicPlayback.open(sessionId, lessonId, new AbortController().signal); if (!result.ok)
            throw new Error(result.error.message); return result.value; },
        askStudent: (sessionId, text) => tutorBridge(scope, sessionId, t('sessionError'), t('sendError'))(text),
        openProfileChat: (sessionId) => scope.uiWorkspace.openSession(sessionId),
    };
}
function KnowledgeIcon({ size }) { return _jsx(IconLayersOutlineRegular, { size: size }); }
function KnowledgeTools({ sessionId, useSessions, useResource, t, useStore, actions, askStudent, saveSettings, textbookActions, openProfileChat }) {
    const running = useSessions(state => state.byId[sessionId]?.running ?? false);
    const workspace = useStudy(sessionId, true, t('networkError'), { tab: 'parent', offset: 0, subject: 'math', status: 'all' }, (useResource));
    const { data, termId, learnerId, stale, value } = workspace;
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const draftScope = `student:draft:${learnerId ?? sessionId}:${termId ?? 'setup'}`;
    async function ask(text) {
        setSending(true);
        setError('');
        try {
            await askStudent(sessionId, text);
            openProfileChat(sessionId);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('sendError'));
        }
        finally {
            setSending(false);
        }
    }
    return _jsxs("div", { className: "student-desk", children: [_jsx(TextbookLibrary, { api: textbookActions(sessionId), t: t, scope: sessionId }), _jsxs("section", { "aria-label": t('parentProfile'), children: [_jsx("h2", { children: t('parentProfile') }), stale && _jsx("p", { role: "alert", children: t(workspace.invalidRecords ? 'recordsNeedCheck' : 'staleData') }), error && _jsx("p", { role: "alert", children: error }), value && _jsx("button", { type: "button", disabled: running || sending || stale || value.status === 'legacy', onClick: () => void ask(t('setupIntent')), children: t(data?.study ? 'profileConversation' : 'setupConversation') }), data?.study && _jsx("fieldset", { disabled: stale || value?.status === 'legacy' || !termId, children: _jsx(ParentSettings, { data, t, useStore, actions, draftScope, library: true, observation: value?.versions.find(file => file.path === '.study/settings.json')?.version, onArchive: () => void ask(t('archiveConversation')), change: (command, _revision, baseline) => {
                                if (!termId || stale || value?.status === 'legacy')
                                    throw new Error(t('manualInvalid'));
                                return saveSettings(sessionId, command, data, termId, baseline, t);
                            } }, draftScope) })] })] });
}
function Sidebar({ sessionId, useTabInfo, useSession, useSessions, renderSlot }) {
    const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset);
    const { tab } = useTabInfo();
    useEffect(() => { if (typeof preset === 'string' && preset !== 'student')
        tab.actions.close(); }, [preset, tab.actions]);
    const session = useSession(snapshot => snapshot);
    return preset === 'student' ? renderSlot('student.desk', { sessionId, visible: tab.visible, running: !!session.running, pending: session.pendingSubmissions.length > 0 || session.awaitingFirstTurn }) : null;
}
/** Register the learning desk inside DSH's existing session sidebar. */
export async function apply(context) {
    await mountStudentResource(context);
    registerOpenmaicSettings(context);
    context.effect(() => context.locale.register(NS, { zh, en }), 'student: dictionaries');
    context.effect(() => context.locale.register(knowledgeNS, { zh: knowledgeZh, en: knowledgeEn }), 'student: knowledge dictionaries');
    registerTeachingAids(context);
    const t = context.locale.bind(NS);
    context.effect(() => registerModeTab(context, {
        id: '@winterhuan/dsh-student', kind: 'student', keepMounted: true, title: () => t('title'),
        guide: [{ id: 'student', order: 24, title: () => t('title'), description: () => t('description'), icon: IconPlayOutlineRegular }],
    }), 'student: sidebar');
    context.inject(['remote.student', 'remote.studentOpenmaicPlayback'], scope => {
        const store = createStudentDraftStore();
        const generation = {
            async openCourse(sessionId, id) {
                const result = await scope.remote.studentOpenmaicPlayback.open(sessionId, id, new AbortController().signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                if (result.value.status !== 'opened')
                    throw new Error(scope.locale.bind(knowledgeNS)('startFailed'));
            },
            async create(source) {
                const workspace = scope.workspaces.list.getSnapshot().items.find(item => item.sessionIds.includes(source));
                if (!workspace)
                    throw new Error(scope.locale.bind(knowledgeNS)('noWorkspace'));
                return scope.sessions.create({ workspaceId: workspace.workspaceId, agentPreset: 'student' });
            },
            async submit(sessionId, selection, requestId) {
                const result = await scope.remote.student.submitIntent(sessionId, { requestId, intent: { version: 2, nativeSessionId: sessionId, generation: selection, request: knowledgeGenerationPrompt(selection.mode) } }, new AbortController().signal);
                if (!result.ok)
                    throw new Error(result.error.message);
                scope.uiWorkspace.openSession(sessionId);
            },
        };
        const { openLesson, pollLesson, openKnowledge, askStudent } = studentCallbacks(scope);
        scope.slots.inject('main', () => scope.slots.register({ name: 'main', key: knowledgePanel, locale: NS, children: { 'student.knowledge.textbooks': { kind: 'single', scope: 'root' } } }, KnowledgeHome));
        scope.slots.inject('student.knowledge.textbooks', () => scope.slots.register({ name: 'student.knowledge.textbooks', locale: knowledgeNS, store: createShelfStore(), inject: () => ({ embedded: true, generation, async pairPhone(id) {
                    const result = await scope.remote.student.textbookPair(id, new AbortController().signal);
                    if (!result.ok)
                        throw new Error(result.error.message);
                    return result.value;
                } }), children: { 'student.knowledge.tools': { kind: 'single', scope: 'root' } } }, KnowledgeShelf));
        scope.slots.inject('student.desk', () => scope.slots.register({ name: 'student.desk', locale: NS, inject: () => ({ openLesson, pollLesson, openKnowledge, finishLesson: async (sessionId, id) => { const result = await scope.remote.student.course(sessionId, { action: 'finish', id }, new AbortController().signal); if (!result.ok)
                    throw new Error(result.error.message); }, readResult: async (sessionId, id) => { const result = await scope.remote.student.course(sessionId, { action: 'results', id }, new AbortController().signal); if (!result.ok)
                    throw new Error(result.error.message); return result.value; }, repeatLesson: async (sessionId, id) => { const result = await scope.remote.studentOpenmaicPlayback.repeat(sessionId, id, new AbortController().signal); if (!result.ok)
                    throw new Error(result.error.message); return result.value; }, prepareLesson: async (sessionId, id) => { const result = await scope.remote.student.course(sessionId, { action: 'continue', id }, new AbortController().signal); if (!result.ok)
                    throw new Error(result.error.message); if (result.value && typeof result.value === 'object' && !Array.isArray(result.value) && result.value.status === 'review-rejected')
                    await askStudent(sessionId, `课程 ${id} 未通过复核。读取原课程与具体原因；尚未提交时修订教学草稿并用 study_course prepare 保存，再继续。已提交的课程保留原记录，说明如何重新选择教材创建替代课程。`); }, resumeRequest: async (sessionId, id) => { await askStudent(sessionId, `请加载 study，用 study_course action=read id=${id} 继续已保存的请求；复用原身份、原教材和已完成阶段，不创建每日计划。`); }, syncLesson: async (sessionId, id) => { const result = await scope.remote.student.course(sessionId, { action: 'sync', id }, new AbortController().signal); if (!result.ok)
                    throw new Error(result.error.message); } }) }, LearningSidebar));
        scope.slots.inject('sidebar.panellist', () => scope.slots.register({ name: 'sidebar.panellist', id: knowledgePanel, order: 24, label: () => t('menuLibrary'), locale: knowledgeNS }, KnowledgeIcon));
        scope.slots.inject('student.knowledge.tools', () => scope.slots.register({ name: 'student.knowledge.tools', locale: NS, store, inject: () => studentCallbacks(scope) }, KnowledgeTools));
        scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({ name: 'sidebar.right.pane.tab', key: '@winterhuan/dsh-student', children: { 'student.desk': { kind: 'single', scope: 'root' } } }, Sidebar));
    });
}
//# sourceMappingURL=sidebar.js.map