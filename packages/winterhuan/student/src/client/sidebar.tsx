import { registerModeTab } from './mode.ts'
import { registerOpenmaicSettings } from './openmaic-settings.tsx'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-api-workspace-controller/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { PropsLocale, PropsRuntime, PropsStore, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots'
import { IconPlayOutlineRegular, IconLayersOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useState } from 'react'
import { NS, zh, en } from './locales.ts'
import { tutorBridge } from './bridge.ts'
import { TextbookLibrary, type TextbookActions } from './textbooks-view.tsx'
import { LearningSidebar, KnowledgeHome } from './learning-content.tsx'
import { KnowledgeShelf, createShelfStore } from './knowledge/library.tsx'
import { NS as knowledgeNS, zh as knowledgeZh, en as knowledgeEn } from './knowledge/copy.ts'
import { registerTeachingAids } from './teaching-aids.tsx'
import { mountStudentResource } from './resource.ts'
import { createStudentDraftStore } from './drafts.tsx'
import { createStudentManualActions } from './manual-actions.ts'
import { ParentSettings } from './forms.tsx'
import { useStudy } from './workspace.ts'
import type { StudentSessionId } from '../types.ts'
import type { KnowledgeGeneration } from '../knowledge/schema.ts'
import { knowledgeGenerationPrompt } from './prompts.ts'

export const name = 'student'
export const inject = ['slots', 'sessions', 'workspaces', 'uiSession', 'uiWorkspace', 'locale', 'sidebarRightTabs', 'sidebarRight', 'remote', 'resources', 'conversation', 'layout']
const knowledgePanel = 'student-knowledge' as MainPanelId
function studentCallbacks(scope: Context) {
  const t = scope.locale.bind(NS)
  return {
    openKnowledge: () => scope.layout.selectPanel(knowledgePanel),
    textbookActions: (sessionId: StudentSessionId): TextbookActions => ({
      async command(request) { const result = await scope.remote.student.textbooks(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async devices(revoke) { const result = await scope.remote.student.textbookDevices(sessionId, revoke, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async upload(request) { const result = await scope.remote.student.textbookUpload(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async image(bookId, pageId, kind, index, candidate, revision) { const result = await scope.remote.student.textbookImage(sessionId, bookId, pageId, kind, index, candidate, revision, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
    }),
    saveSettings: createStudentManualActions(scope.remote.student).saveSettings,
    pollLesson: async (sessionId: StudentSessionId, lessonId: string, signal: AbortSignal) => { const result = await scope.remote.studentOpenmaicPlayback.progress(sessionId, lessonId, signal); if (!result.ok) throw new Error(result.error.message); return result.value },
    openLesson: async (sessionId: StudentSessionId, lessonId: string) => { const result = await scope.remote.studentOpenmaicPlayback.open(sessionId, lessonId, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
    askStudent: (sessionId: StudentSessionId, text: string) => tutorBridge(scope, sessionId, t('sessionError'), t('sendError'))(text),
    openProfileChat: (sessionId: StudentSessionId) => scope.uiWorkspace.openSession(sessionId),
  }
}
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'student.desk': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; visible: boolean; running: boolean; pending: boolean } }
    'student.knowledge.tools': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId } }
    'student.knowledge.textbooks': { kind: 'single'; scope: 'root'; props: { subject: import('../curriculum.ts').CurriculumSubject | 'all'; maintenance: boolean; workspaceSessionId?: StudentSessionId } }
  }
}

function KnowledgeIcon({ size }: PropsRuntime<'sidebar.panellist'>) { return <IconLayersOutlineRegular size={size} /> }
function KnowledgeTools({ sessionId, useSessions, useResource, t, useStore, actions, askStudent, saveSettings, textbookActions, openProfileChat }: PropsRuntime<'student.knowledge.tools'> & PropsLocale<typeof NS> & PropsStore<ReturnType<typeof createStudentDraftStore>> & Pick<ReturnType<typeof studentCallbacks>, 'askStudent' | 'saveSettings' | 'textbookActions' | 'openProfileChat'>) {
  const running = useSessions(state => state.byId[sessionId]?.running ?? false)
  const workspace = useStudy(sessionId, true, t('networkError'), { tab: 'parent', offset: 0, subject: 'math', status: 'all' }, useResource<'student'>)
  const { data, termId, learnerId, stale, value } = workspace
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const draftScope = `student:draft:${learnerId ?? sessionId}:${termId ?? 'setup'}`
  async function ask(text: string) {
    setSending(true)
    setError('')
    try {
      await askStudent(sessionId, text)
      openProfileChat(sessionId)
    } catch (reason) { setError(reason instanceof Error ? reason.message : t('sendError')) }
    finally { setSending(false) }
  }
  return <div className="student-desk">
    <TextbookLibrary api={textbookActions(sessionId)} t={t} scope={sessionId} />
    <section aria-label={t('parentProfile')}>
      <h2>{t('parentProfile')}</h2>
      {stale && <p role="alert">{t(workspace.invalidRecords ? 'recordsNeedCheck' : 'staleData')}</p>}
      {error && <p role="alert">{error}</p>}
      {value && <button type="button" disabled={running || sending || stale || value.status === 'legacy'} onClick={() => void ask(t('setupIntent'))}>{t(data?.study ? 'profileConversation' : 'setupConversation')}</button>}
      {data?.study && <fieldset disabled={stale || value?.status === 'legacy' || !termId}>
        <ParentSettings key={draftScope} {...{ data, t, useStore, actions, draftScope }} library
          observation={value?.versions.find(file => file.path === '.study/settings.json')?.version}
          onArchive={() => void ask(t('archiveConversation'))}
          change={(command, _revision, baseline) => {
            if (!termId || stale || value?.status === 'legacy') throw new Error(t('manualInvalid'))
            return saveSettings(sessionId, command, data, termId, baseline, t)
          }} />
      </fieldset>}
    </section>
  </div>
}

function Sidebar({ sessionId, useTabInfo, useSession, useSessions, renderSlot }: PropsRuntime<'sidebar.right.pane.tab'> & PropsRenderSlots<'student.desk'>) {
  const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset)
  const { tab } = useTabInfo()
  useEffect(() => { if (typeof preset === 'string' && preset !== 'student') tab.actions.close() }, [preset, tab.actions])
  const session = useSession(snapshot => snapshot)
  return preset === 'student' ? renderSlot('student.desk', { sessionId, visible: tab.visible, running: !!session.running, pending: session.pendingSubmissions.length > 0 || session.awaitingFirstTurn }) : null
}

/** Register the learning desk inside DSH's existing session sidebar. */
export async function apply(context: Context): Promise<void> {
  await mountStudentResource(context)
  registerOpenmaicSettings(context)
  context.effect(() => context.locale.register(NS, { zh, en }), 'student: dictionaries')
  context.effect(() => context.locale.register(knowledgeNS, { zh: knowledgeZh, en: knowledgeEn }), 'student: knowledge dictionaries')
  registerTeachingAids(context)
  const t = context.locale.bind(NS)
  context.effect(() => registerModeTab(context, {
    id: '@winterhuan/dsh-student', kind: 'student', keepMounted: true, title: () => t('title'),
    guide: [{ id: 'student', order: 24, title: () => t('title'), description: () => t('description'), icon: IconPlayOutlineRegular }],
  }), 'student: sidebar')
  context.inject(['remote.student', 'remote.studentOpenmaicPlayback'], scope => {
    const store = createStudentDraftStore()
    const generation = {
      async openCourse(sessionId: StudentSessionId, id: string) {
        const result = await scope.remote.studentOpenmaicPlayback.open(sessionId, id, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        if (result.value.status !== 'opened') throw new Error(scope.locale.bind(knowledgeNS)('startFailed'))
      },
      async create(source: StudentSessionId) {
        const workspace = scope.workspaces.list.getSnapshot().items.find(item => item.sessionIds.includes(source))
        if (!workspace) throw new Error(scope.locale.bind(knowledgeNS)('noWorkspace'))
        return scope.sessions.create({ workspaceId: workspace.workspaceId, agentPreset: 'student' })
      },
      async submit(sessionId: StudentSessionId, selection: KnowledgeGeneration, requestId: string) {
        const result = await scope.remote.student.submitIntent(sessionId, { requestId, intent: { version: 2, nativeSessionId: sessionId, generation: selection, request: knowledgeGenerationPrompt(selection.mode) } }, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        scope.uiWorkspace.openSession(sessionId)
      },
    }
    const { openLesson, pollLesson, openKnowledge, askStudent } = studentCallbacks(scope)
    scope.slots.inject('main', () => scope.slots.register({ name: 'main', key: knowledgePanel, locale: NS, children: { 'student.knowledge.textbooks': { kind: 'single', scope: 'root' } } }, KnowledgeHome))
    scope.slots.inject('student.knowledge.textbooks', () => scope.slots.register({ name: 'student.knowledge.textbooks', locale: knowledgeNS, store: createShelfStore(), inject: () => ({ embedded: true, generation, async pairPhone(id: StudentSessionId) {
      const result = await scope.remote.student.textbookPair(id, new AbortController().signal)
      if (!result.ok) throw new Error(result.error.message)
      return result.value
    } }), children: { 'student.knowledge.tools': { kind: 'single', scope: 'root' } } }, KnowledgeShelf))
    scope.slots.inject('student.desk', () => scope.slots.register({ name: 'student.desk', locale: NS, inject: () => ({ openLesson, pollLesson, openKnowledge, finishLesson: async (sessionId: StudentSessionId, id: string) => { const result = await scope.remote.student.course(sessionId, { action: 'finish', id }, new AbortController().signal); if (!result.ok) throw new Error(result.error.message) }, readResult: async (sessionId: StudentSessionId, id: string) => { const result = await scope.remote.student.course(sessionId, { action: 'results', id }, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value }, repeatLesson: async (sessionId: StudentSessionId, id: string) => { const result = await scope.remote.studentOpenmaicPlayback.repeat(sessionId, id, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value }, prepareLesson: async (sessionId: StudentSessionId, id: string) => { const result = await scope.remote.student.course(sessionId, { action: 'continue', id }, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); if (result.value && typeof result.value === 'object' && !Array.isArray(result.value) && result.value.status === 'review-rejected') await askStudent(sessionId, `课程 ${id} 未通过复核。读取原课程与具体原因；尚未提交时修订教学草稿并用 study_course prepare 保存，再继续。已提交的课程保留原记录，说明如何重新选择教材创建替代课程。`) }, resumeRequest: async (sessionId: StudentSessionId, id: string) => { await askStudent(sessionId, `请加载 study，用 study_course action=read id=${id} 继续已保存的请求；复用原身份、原教材和已完成阶段，不创建每日计划。`) }, syncLesson: async (sessionId: StudentSessionId, id: string) => { const result = await scope.remote.student.course(sessionId, { action: 'sync', id }, new AbortController().signal); if (!result.ok) throw new Error(result.error.message) } }) }, LearningSidebar))
    scope.slots.inject('sidebar.panellist', () => scope.slots.register({ name: 'sidebar.panellist', id: knowledgePanel, order: 24, label: () => t('menuLibrary'), locale: knowledgeNS }, KnowledgeIcon))
    scope.slots.inject('student.knowledge.tools', () => scope.slots.register({ name: 'student.knowledge.tools', locale: NS, store, inject: () => studentCallbacks(scope) }, KnowledgeTools))
    scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({ name: 'sidebar.right.pane.tab', key: '@winterhuan/dsh-student', children: { 'student.desk': { kind: 'single', scope: 'root' } } }, Sidebar))
  })
}
