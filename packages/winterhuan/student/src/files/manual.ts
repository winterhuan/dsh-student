/** Typed application-owned manual saves share official validation and current-version CAS. */
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import type { FsVersion } from '@deepseek-ai/dsh-fs'
import type { Command } from '../schema.ts'
import { updateStudy } from '../learning/update/index.ts'
import { canonical } from '../learning/shared.ts'
import { projectWorkspace } from './projection.ts'
import { readWorkspace, type StudyFiles, type WorkspaceRead } from './read.ts'
import { validateStudyFiles } from './validation.ts'
import type { TermId, TermSettings, Assessment, WorksheetId, ResponseId, AnswerDate, LearnerResponse, BlockId } from './schema.ts'
import { retainObservedBackups } from './recovery.ts'

/** Existing handler families retain settings business ownership. */
export type ManualSettingsCommand = Extract<Command, { action: 'setup' | 'configure-course' | 'school-progress' | 'interests' | 'openmaic-settings' }>
/** Profile saves select edited fields; every other settings command retains its existing record ownership. */
export type ManualSettingsIntent = { kind: 'settings'; command: Extract<ManualSettingsCommand, { action: 'setup' }>; editedProfileFields: readonly (keyof TermSettings['profile'])[] }
  | { kind: 'settings'; command: Exclude<ManualSettingsCommand, { action: 'setup' }>; editedProfileFields?: never }
/** A manual command's edited fields and their original values. */
export type ManualBaseline = Record<string, unknown>
/** Manual paper corrections preserve the original response and its actual date. */
export interface ManualWorksheetIntent {
  kind: 'worksheet-assessments'; worksheetId: WorksheetId; assessments: Assessment[]
  answerDate?: Exclude<AnswerDate, { kind: 'instant' }>
  responseUpdates?: { responseId: ResponseId; assistance?: LearnerResponse['assistance']; answerDate?: Exclude<AnswerDate, { kind: 'instant' }>; userConfirmation: string }[]
}
/** Pause and finish preserve evidence; continue resumes an unplanned paused block without ending its round. */
export interface ManualDailyIntent {
  kind: 'daily-control'; action: 'pause' | 'stop' | 'continue'
  owner: { kind: 'plan'; day: string } | { kind: 'block'; id: BlockId }
}
/** Manual request captures term identity, actual observed versions and edited-field values. */
export interface ManualSaveRequest {
  termId: TermId
  expectedVersions: { path: string; version: FsVersion }[]
  baseline: ManualBaseline
  intent: ManualSettingsIntent | ManualWorksheetIntent | ManualDailyIntent
}
/** Outcomes keep current edited values available for retained-draft conflicts. */
export interface ManualSaveResult { status: 'saved' | 'unchanged' | 'conflict' | 'invalid' | 'old-term' | 'unknown'; current: Record<string, import('../types.ts').StudentJsonValue>; read: WorkspaceRead; reason?: string }

/**
 * Capture exactly the fields a typed manual intent edits.
 * @param read - current valid relevant owner.
 * @param intent - intended settings save or worksheet corrections.
 * @returns edited field values suitable for the draft baseline and conflict display.
 */
export function manualFields(read: WorkspaceRead, intent: ManualSaveRequest['intent']): Record<string, import('../types.ts').StudentJsonValue> {
  return z.record(z.string(), z.json()).parse(JSON.parse(JSON.stringify(editedFields(read, intent))))
}

function editedFields(read: WorkspaceRead, intent: ManualSaveRequest['intent']): ManualBaseline {
  const workspace = read.workspace
  if (!workspace) return {}
  if (intent.kind === 'daily-control') {
    const owner = intent.owner
    if (owner.kind === 'block') {
      const block = workspace.blocks.find(block => block.id === owner.id)
      return { endedAt: block?.endedAt ?? null, pausedAt: block?.pausedAt ?? null }
    }
    const plan = workspace.plans?.find(plan => plan.day === owner.day)
    return { state: plan?.state ?? null, revision: plan?.revision ?? null, tasks: plan?.tasks.map(({ id, state }) => ({ id, state })) ?? [] }
  }
  if (intent.kind === 'worksheet-assessments') {
    const sheet = workspace.worksheets.find(sheet => sheet.id === intent.worksheetId)
    return Object.fromEntries([
      ...intent.assessments.map(assessment => [`assessment:${assessment.responseId}`, sheet?.assessments.find(current => current.responseId === assessment.responseId) ?? null]),
      ...(intent.answerDate ? [['answerDate', sheet?.answerDate ?? null]] : []),
      ...(intent.responseUpdates ?? []).map(update => { const response = sheet?.responses.find(response => response.id === update.responseId); return [`response:${update.responseId}`, { ...(update.assistance ? { assistance: response?.assistance ?? null } : {}), ...(update.answerDate ? { answerDate: response?.answerDate ?? null } : {}) }] }),
    ])
  }
  const settings = workspace.settings
  const command = intent.command
  switch (command.action) {
    case 'setup': return Object.fromEntries(intent.editedProfileFields!.map(field => [`profile:${field}`, settings.profile[field]]))
    case 'interests': return { interests: settings.interests ?? null }
    case 'openmaic-settings': return { openmaic: settings.openmaic ?? null }
    case 'configure-course': return {
      [`material:${command.material.id}`]: settings.materials.find(material => material.id === command.material.id) ?? null,
      [`course:${command.course.subject}`]: settings.courses.find(course => course.subject === command.course.subject) ?? null,
    }
    case 'school-progress': return { [`progress:${command.subject}`]: settings.courses.find(course => course.subject === command.subject)?.progress ?? null }
  }
}

/**
 * Save a manual draft after checking edited-field baselines, term and every related actual file version.
 * Unrelated version changes may rebase; a relevant change returns current values and preserves the caller's draft.
 * @param fs - DSH-backed adapter with guarded write capability.
 * @param request - typed intent with original edited fields and observed versions.
 * @param now - current application clock.
 * @param signal - cancellation signal.
 * @returns saved, unchanged or explicit conflict/invalid/unknown result with independently reread files.
 */
export async function saveManual(fs: StudyFiles, request: ManualSaveRequest, now: number, signal: AbortSignal): Promise<ManualSaveResult> {
  const read = await readWorkspace(fs, signal)
  const backupIssues = read.backupIssues ?? []
  read.backupIssues = backupIssues
  const current = manualFields(read, request.intent)
  const intent = request.intent
  const path = intent.kind === 'settings' ? '.study/settings.json' : intent.kind === 'worksheet-assessments' ? `.study/worksheets/${intent.worksheetId}.json` : intent.owner.kind === 'plan' ? `.study/plans/${intent.owner.day}.json` : `.study/blocks/${intent.owner.id}.json`
  if (!read.workspace || read.issues.some(issue => issue.path === path || path.startsWith(`${issue.path}/`) || issue.path === '.study/settings.json') || !fs.write) return { status: 'invalid', current, read }
  if (read.workspace.settings.termId !== request.termId) return { status: 'old-term', current, read }
  if (!request.expectedVersions.some(entry => entry.path === path) || canonical(current) !== canonical(request.baseline)) return { status: 'conflict', current, read }
  const observed = read.files.find(file => file.path === path)
  if (!observed?.file) return { status: 'invalid', current, read }
  backupIssues.push(...(await retainObservedBackups(fs, read, now, signal)).issues.slice(0, 100 - backupIssues.length))
  let next = structuredClone(observed.file)
  if (request.intent.kind === 'settings') {
    const previous = projectWorkspace(read.workspace, now)
    let command = request.intent.command
    if (command.action === 'setup') {
      const draft = command.profile
      command = { ...command, profile: { ...previous.profile, ...Object.fromEntries(request.intent.editedProfileFields!.map(field => [field, draft[field]])) } }
    }
    let updated: ReturnType<typeof updateStudy>
    try { updated = updateStudy(previous, command, now) }
    catch (error) { return { status: 'invalid', current, read, reason: error instanceof Error ? error.message : 'Correct the invalid settings command.' } }
    if (updated === previous) return { status: 'unchanged', current, read }
    const settings: TermSettings = { ...read.workspace.settings, revision: read.workspace.settings.revision + 1, updatedAt: now,
      profile: updated.profile, materials: updated.materials, courses: updated.courses,
      ...(updated.interests ? { interests: updated.interests } : {}), ...(updated.openmaic ? { openmaic: updated.openmaic } : {}) }
    if (!updated.openmaic) delete settings.openmaic
    next = settings
  } else if (request.intent.kind === 'daily-control') {
    if (next.kind === 'daily-plan') {
      if (request.intent.action === 'continue') return { status: 'invalid', current, read }
      const taskIds: string[] = []
      for (const task of next.tasks) {
        if (task.state === 'active' || request.intent.action === 'stop' && task.state === 'ready') {
          task.state = task.state === 'active' ? 'paused' : 'deferred'
          taskIds.push(task.id)
        }
      }
      if (next.state !== 'completed') next.state = request.intent.action === 'pause' ? 'paused' : 'stopped'
      if (canonical(next) === canonical(observed.file)) return { status: 'unchanged', current, read }
      next.revision++
      next.updatedAt = now
      next.choices.push({ id: randomUUID(), at: now, revision: next.revision, action: request.intent.action, reason: request.intent.action === 'pause' ? 'Learner paused the activity.' : 'Learner finished for today.', taskIds, replacedTaskIds: [] })
    } else if (next.kind === 'block') {
      const blockId = next.id
      if (next.plan || read.workspace.plans?.some(plan => plan.tasks.some(task => task.activity?.blockId === blockId))) return { status: 'invalid', current, read }
      if (next.endedAt !== undefined) return { status: request.intent.action === 'stop' ? 'unchanged' : 'invalid', current, read }
      if (request.intent.action === 'pause') next.pausedAt ??= now
      else {
        delete next.pausedAt
        if (request.intent.action === 'stop') next.endedAt = now
      }
      if (canonical(next) === canonical(observed.file)) return { status: 'unchanged', current, read }
    } else return { status: 'invalid', current, read }
  } else {
    if (next.kind !== 'worksheet') return { status: 'invalid', current, read }
    if (request.intent.answerDate) next.answerDate = request.intent.answerDate
    for (const update of request.intent.responseUpdates ?? []) {
      const response = next.responses.find(response => response.id === update.responseId)
      if (!response || !update.userConfirmation.trim()) return { status: 'invalid', current, read }
      if (update.assistance) { response.assistance = update.assistance; response.assistanceConfirmation = update.userConfirmation }
      if (update.answerDate) { response.answerDate = update.answerDate; response.answerDateConfirmation = update.userConfirmation }
    }
    for (const assessment of request.intent.assessments) {
      const existing = next.assessments.findIndex(item => item.responseId === assessment.responseId)
      if (existing < 0) next.assessments.push(assessment)
      else {
        const previous = next.assessments[existing]!
        const comparison = { ...assessment, assessedAt: previous.assessedAt }
        if (previous.correctedAt !== undefined) comparison.correctedAt = previous.correctedAt
        else delete comparison.correctedAt
        if (canonical(comparison) !== canonical(previous)) next.assessments[existing] = { ...assessment, assessedAt: previous.assessedAt, correctedAt: now }
      }
    }
    if (canonical(next) === canonical(observed.file)) return { status: 'unchanged', current, read }
  }
  const validation = validateStudyFiles(read.files.flatMap(file => file.file ? [{ path: file.path, value: file.path === path ? next : file.file }] : []), read.files.flatMap(file => file.file ? [{ path: file.path, file: file.file }] : []))
  if (validation.issues.some(issue => issue.path === path || issue.path === '.study/settings.json')) return { status: 'invalid', current, read: { ...read, issues: [...read.issues, ...validation.issues] } }
  // Every related file is observed again immediately before guarded single-file publication.
  for (const file of read.files.filter(file => file.path === path || request.expectedVersions.some(expected => expected.path === file.path))) {
    if ((await fs.stat(file.path, signal))?.version !== file.version) return { status: 'conflict', current, read }
  }
  try { await fs.write(path, `${JSON.stringify(next, null, 2)}\n`, { kind: 'replaceIfVersion', version: observed.version }, signal) }
  catch (error) {
    if (signal.aborted) throw error
    const latest = await readWorkspace(fs, signal)
    backupIssues.push(...(latest.backupIssues ?? []).slice(0, 100 - backupIssues.length))
    latest.backupIssues = backupIssues
    const conflict = error instanceof Error && 'code' in error && ['FS_STALE_VERSION', 'FS_NOT_OBSERVED'].includes(String(error.code))
    return { status: conflict ? 'conflict' : 'unknown', current: manualFields(latest, request.intent), read: latest, reason: error instanceof Error ? error.message : 'The file write outcome is unknown.' }
  }
  const latest = await readWorkspace(fs, signal)
  backupIssues.push(...(latest.backupIssues ?? []).slice(0, 100 - backupIssues.length))
  latest.backupIssues = backupIssues
  if (latest.status === 'valid') backupIssues.push(...(await retainObservedBackups(fs, latest, now, signal)).issues.slice(0, 100 - backupIssues.length))
  return { status: latest.files.some(file => file.path === path && file.file && canonical(file.file) === canonical(next)) ? 'saved' : 'unknown', current: manualFields(latest, request.intent), read: latest }
}
