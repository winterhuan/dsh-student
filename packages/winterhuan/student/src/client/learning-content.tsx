/** Interactive courses generated from the knowledge library, with no daily-plan state. */
import { useRef, useState } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { TermSettings } from '../files/schema.ts'
import type { LearningContent } from '../openmaic.ts'
import type { StudentJsonValue, StudentSessionId } from '../types.ts'
import type { LessonGenerationStatus, OpenmaicPlaybackResult } from '../openmaic/playback.ts'
import type { Translate } from './locales.ts'
import type { StudyDetail } from '../records/store.ts'
import { type UseStudentResource } from './workspace.ts'
import { studentResourceAddress } from './resource.ts'
import { useLibraryWorkspace } from './knowledge/library.tsx'
import css from './learning-content.module.css'

type Playback = {
  openLesson: (sessionId: StudentSessionId, id: string) => Promise<OpenmaicPlaybackResult>
  pollLesson: (sessionId: StudentSessionId, id: string, signal: AbortSignal) => Promise<LessonGenerationStatus>
  prepareLesson: (sessionId: StudentSessionId, id: string) => Promise<void>
  resumeRequest?: (sessionId: StudentSessionId, id: string) => Promise<void>
  syncLesson?: (sessionId: StudentSessionId, id: string) => Promise<void>
  repeatLesson?: (sessionId: StudentSessionId, id: string) => Promise<OpenmaicPlaybackResult>
  finishLesson?: (sessionId: StudentSessionId, id: string) => Promise<void>
  readResult?: (sessionId: StudentSessionId, id: string) => Promise<StudentJsonValue>
  openKnowledge: () => void
}
const statusKeys = { planned: 'courseDraft', unknown: 'openmaicUnknown', generating: 'openmaicGenerating', ready: 'openmaicReady', failed: 'openmaicFailed' } as const
function contentValue(value: StudentJsonValue | undefined): value is StudentJsonValue & LearningContent {
  return !!value && typeof value === 'object' && 'catalog' in value && 'learnerId' in value && 'termId' in value
}

/** Display saved interactive courses through the existing authorized resource stream. */
export function LearningSidebar({ sessionId, visible, running, pending, useResource, ...props }: { t: Translate } & Playback & PropsRuntime<'student.desk'>) {
  const view = useResource<'student'>(visible ? studentResourceAddress(sessionId, { kind: 'learning-content' }) : '')
  const data = contentValue(view.value?.data) ? view.value.data : undefined
  const available = view.status === 'live' && !!data && !data.catalog.error
  return <section className={css.sidebar} aria-label={props.t('contentTitle')}>
    <LearningContentView key={JSON.stringify([sessionId, data?.learnerId, data?.termId])} {...props} {...{ sessionId, data, available }} working={running || pending} />
    {view.status === 'failed' && <p role="alert">{props.t(view.failure?.code === 'student/invalid-records' ? 'contentInvalid' : 'menuUnavailable')}</p>}
    {!data && view.status === 'live' && <p role="alert">{props.t(view.value?.status === 'missing' || view.value?.status === 'legacy' ? 'setupFirst' : 'contentInvalid')}</p>}
    {!data && view.status !== 'live' && view.status !== 'failed' && !running && !pending && <div className={css.loading} aria-busy="true" aria-label={props.t('menuLoading')}><span /></div>}
    {data?.catalog.error && <p role="alert">{data.catalog.error}</p>}
  </section>
}

function LearningContentView({ sessionId, data, available, working, t, openLesson, pollLesson, prepareLesson, resumeRequest, syncLesson, repeatLesson, finishLesson, readResult, openKnowledge }: Playback & { sessionId: StudentSessionId; data: LearningContent | undefined; available: boolean; working: boolean; t: Translate }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('')
  const lock = useRef(false)
  const [progress, setProgress] = useState<Record<string, LessonGenerationStatus & { updatedAt: string }>>({})
  const [results, setResults] = useState<Record<string, StudyDetail>>({})
  const owned = (item: { learnerId?: string | undefined; termId?: string | undefined }) => !!data?.learnerId && item.learnerId === data.learnerId && item.termId === data.termId
  const lessons = data?.catalog.lessons.filter(owned) ?? []
  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(''); setMessage('')
    try { await action() }
    catch (reason) { setError(reason instanceof Error ? reason.message : t('menuUnavailable')) }
    finally { lock.current = false; setBusy(false) }
  }
  return <div className={css.menu}>
    <header><h2>{t('contentTitle')}</h2><Button size="sm" onClick={openKnowledge}>{t('contentChoose')}</Button></header>
    {working && <p role="status">{t('contentPreparing')}</p>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!lessons.length && !data?.requests?.length && data && !working && <p>{t('contentEmpty')}</p>}
    {data?.requests?.filter(request => !request.lessonId && request.learnerId === data.learnerId && request.termId === data.termId).map(request => <article key={request.id}><h3>{request.title}</h3><p>{t('courseDraft')}</p><Button disabled={busy || working || !available || !resumeRequest} onClick={() => void run(async () => { await resumeRequest?.(sessionId, request.id) })}>{t('contentPrepare')}</Button></article>)}
    {!!lessons.length && <section><h3>{t('contentCourses')}</h3><div className={css.catalog}>{lessons.map(lesson => {
      const checked = progress[lesson.id]?.updatedAt === lesson.updatedAt ? progress[lesson.id] : undefined
      const state = checked?.result?.status ?? lesson.status
      const querying = ['generating', 'unknown'].includes(state)
      const reviewed = !lesson.purpose || lesson.quality?.status === 'passed' && !!lesson.quality.reviewId
      const playable = lesson.status === 'ready' && reviewed && lesson.quality?.status !== 'rejected' && !!lesson.feedback && !!lesson.classroomId && !!lesson.learnerKey && !!lesson.blockId
      const course = data?.catalog.courses?.find(item => item.id === lesson.course?.id)
      const attempts = data?.attempts?.filter(attempt => attempt.course_id === lesson.id && attempt.started_at !== null) ?? []
      return <article key={lesson.id}>
        <h3>{lesson.title}</h3>
        {course && <p>{course.unit}</p>}
        <p>{t(lesson.quality?.status === 'rejected' ? 'courseRejected' : state === 'ready' && !playable ? 'courseReview' : statusKeys[state])}</p>
        {lesson.error && <p role="alert">{lesson.error}</p>}
        {checked && <p role="status">{t(checked.failure ? 'courseProgressError' : 'courseCheckedAt')}{!checked.failure && ' · ' + new Date(checked.checkedAt).toLocaleTimeString()}</p>}
        {lesson.quality?.status === 'rejected' ? <details><summary>{t('courseReviewDetails')}</summary><p>{lesson.quality.notes}</p></details>
          : <Button variant={playable ? 'primary' : 'outline'} disabled={!available || busy || !playable && !querying && working} onClick={() => void run(async () => {
            if (querying) { const result = await pollLesson(sessionId, lesson.id, new AbortController().signal); setProgress(previous => ({ ...previous, [lesson.id]: { ...result, updatedAt: lesson.updatedAt } })); return }
            if (!playable) { await prepareLesson(sessionId, lesson.id); return }
            const result = await openLesson(sessionId, lesson.id)
            if (result.status !== 'opened') throw new Error(t(result.status === 'login-required' ? 'classroomLoginRequired' : result.status === 'identity-mismatch' ? 'classroomIdentityMismatch' : 'classroomUnavailable'))
            setMessage(t('menuPlaying'))
          })}>{t(playable ? lesson.activity?.state === 'paused' || lesson.activity?.state === 'learning' ? 'contentResume' : 'contentOpenCourse' : querying ? 'openmaicQuery' : 'contentPrepare')}</Button>}
        {playable && syncLesson && <Button variant="outline" disabled={!available || busy} onClick={() => void run(async () => { await syncLesson(sessionId, lesson.id); setMessage(t('contentSynced')) })}>{t('contentSync')}</Button>}
        {playable && repeatLesson && <Button variant="outline" disabled={!available || busy} onClick={() => void run(async () => { const result = await repeatLesson(sessionId, lesson.id); if (result.status !== 'opened') throw new Error(t('classroomUnavailable')); setMessage(t('menuPlaying')) })}>{t('contentRepeat')}</Button>}
        {playable && finishLesson && attempts[0] && attempts[0].state !== 'completed' && <Button variant="outline" disabled={!available || busy} onClick={() => void run(async () => { await finishLesson(sessionId, lesson.id); setMessage(t('contentCompleted')) })}>{t('contentFinish')}</Button>}
        {attempts.map(attempt => <details key={attempt.attempt_id}>
          <summary>{new Date(attempt.started_at!).toLocaleString()} · {t('contentResult')}: {attempt.correct_count ?? 0} / {attempt.question_count ?? 0}{!!attempt.pending_count && ` · ${t('contentPending')}: ${attempt.pending_count}`}{attempt.state === 'completed' && ` · ${t('contentCompleted')}`}</summary>
          {readResult && <Button size="sm" disabled={busy} onClick={() => void run(async () => { const result = await readResult(sessionId, attempt.attempt_id); if (!studyDetail(result)) throw new Error(t('menuUnavailable')); setResults(previous => ({ ...previous, [attempt.attempt_id]: result })) })}>{t('contentAnswers')}</Button>}
          {results[attempt.attempt_id]?.answers.map(answer => <div key={answer.responseId}><p>{answer.question}</p><p>{t('contentAnswer')}: {Array.isArray(answer.rawAnswer) ? answer.rawAnswer.join(', ') : answer.rawAnswer}</p>{answer.assessments.map(assessment => <p key={assessment.revision}>{assessment.revision}. {t(assessment.state !== 'accepted' ? 'contentPending' : assessment.result === 'correct' ? 'correct' : assessment.result === 'partial' ? 'partial' : 'incorrect')} · {assessment.feedback}</p>)}</div>)}
        </details>)}
      </article>
    })}</div></section>}
  </div>
}

function studyDetail(value: StudentJsonValue): value is StudentJsonValue & StudyDetail {
  return !!value && typeof value === 'object' && !Array.isArray(value) && 'attempt' in value && Array.isArray(value.answers)
}

/** Browse and manage textbooks in the primary knowledge library. */
export function KnowledgeHome({ t, useSessions, useResource, renderSlot }: { t: Translate } & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks'>) {
  const sessions = useSessions(state => state.ids.map(id => state.byId[id]!).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && item.projectionValues?.agentPreset === 'student'), (a, b) => a.length === b.length && a.every((item, i) => item === b[i]))
  const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions)
  return <main className={css.root} data-learner-library aria-label={t('menuLibrary')}><div className={css.page}>
    <header><h1>{t('menuLibrary')}</h1>{workspaces.length > 1 && <select aria-label={t('menuWorkspace')} value={session?.cwd} onChange={event => selectWorkspace(event.target.value)}>{workspaces.map(item => <option key={item.cwd} value={item.cwd}>{item.cwd}</option>)}</select>}</header>
    {session
      ? <LibrarySections key={session.id} sessionId={session.id} t={t} useResource={useResource<'student'>} renderSlot={renderSlot} />
      : <p>{t('menuNoSession')}</p>}
  </div></main>
}

function LibrarySections({ sessionId, t, useResource, renderSlot }: { sessionId: StudentSessionId; t: Translate; useResource: UseStudentResource } & PropsRenderSlots<'student.knowledge.textbooks'>) {
  const [section, setSection] = useState<'shelf' | 'manage'>('shelf')
  const view = useResource(studentResourceAddress(sessionId, { kind: 'settings' }))
  const data = view.value?.data
  const profile = settingsValue(data) ? data.profile : undefined
  const grade = profile && (profile.grade === 2 ? t('gradeTwo') : profile.grade === 1 ? t('gradeOne') : t('menuGrade').replace('{n}', String(profile.grade)))
  return <>
    {profile && grade && <p className={css.profile}>{[profile.region, t(profile.schoolSystem), t('menuVolume').replace('{grade}', grade).replace('{term}', t(profile.term))].join(' · ')}</p>}
    <SegmentedControl id="knowledge-sections" className={css.libraryMenu} label={t('menuLibrary')} value={section} onChange={setSection}
      options={[{ value: 'shelf', label: t('menuShelf') }, { value: 'manage', label: t('menuManageBooks') }]} />
    <div role="tabpanel" id={`knowledge-sections-${section}-panel`} aria-labelledby={`knowledge-sections-${section}`}>
      {renderSlot('student.knowledge.textbooks', { subject: 'all', maintenance: section === 'manage', workspaceSessionId: sessionId })}
    </div>
  </>
}

function settingsValue(value: StudentJsonValue | undefined): value is StudentJsonValue & TermSettings {
  return !!value && typeof value === 'object' && 'profile' in value && 'termId' in value
}
