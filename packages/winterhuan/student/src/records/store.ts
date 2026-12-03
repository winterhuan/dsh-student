/** Protected entity storage with document projections for the existing Student client. */
import { DatabaseSync, backup } from 'node:sqlite'
import { chmodSync, lstatSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, randomUUID } from 'node:crypto'
import { z } from 'zod'
import type { FsVersion, FsTargetKey } from '@deepseek-ai/dsh-fs'
import type { StudyFiles } from '../files/read.ts'
import type { CourseReviewResult, CourseReviewInput } from '../openmaic/review.ts'
import type { OpenmaicFeedbackRead } from '../openmaic/feedback.ts'
import { StudentDocuments } from './documents.ts'
import { materialBytes } from './textbooks.ts'

/** Observed versions prevent stale operations from replacing newer entities. */
export interface RecordChange { path: string; body: string; expected: string | null }
interface Row { path: string; body: string; revision: number }
/** One local study and its current scoring summary. */
export interface StudyResult { attempt_id: string; course_id: string; state: string; started_at: number | null; correct_count: number | null; question_count: number | null; pending_count: number | null; submission_count: number | null; earned_points: number | null; max_points: number | null }
/** Original answers and every assessment revision for one learning attempt. */
export interface StudyDetail { attempt: StudyResult; answers: { responseId: string; question: string; rawAnswer: string | string[]; assessments: { revision: number; result: string; state: string; feedback: string }[] }[] }
const json = JSON.stringify
const legacyRecordPath = /^\.study\/(?:state\.json$|collections\.json$|(?:worksheets|plans|archives|backups)(?:\/|$))/u
/** Fresh v2 database; prior versions are rejected without changing their records. */
export class StudentRecordStore {
  private readonly db: DatabaseSync
  private readonly documents: StudentDocuments
  constructor(readonly path: string, readonly workspace = dirname(path)) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw new Error('Student database must not be a symbolic link.')
    this.db = new DatabaseSync(path)
    chmodSync(path, 0o600)
    try {
      const version = this.db.prepare('PRAGMA user_version').get()?.user_version
      if (version !== 0 && version !== 2) throw new Error('Student requires a fresh v2 database. The existing database is unchanged; use a new workspace.')
      if (version === 0) {
        const source = fileURLToPath(new URL('./schema.sql', import.meta.url)), bundled = fileURLToPath(new URL('../schema.sql', import.meta.url))
        this.db.exec(readFileSync(existsSync(source) ? source : bundled, 'utf8'))
      }
      this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;')
    } catch (error) { this.db.close(); throw error }
    this.documents = new StudentDocuments(this.db, workspace)
  }
  close(): void { this.db.close() }
  verifyIntegrity(): void {
    if (this.db.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok' || this.db.prepare('PRAGMA foreign_key_check').all().length) throw new Error('Student database integrity check failed.')
  }
  get initialized(): boolean { return true }
  /** Reuse the learner's existing school term when returning to it. */
  term(learnerId: string, schoolYear: string, term: string): string | undefined {
    const row = this.db.prepare("SELECT term_id FROM terms WHERE learner_id=? AND json_extract(settings_json,'$.profile.schoolYear')=? AND json_extract(settings_json,'$.profile.term')=?").get(learnerId, schoolYear, term)
    return row ? String(row.term_id) : undefined
  }
  /** Read original submissions across every study for synchronization. */
  courseHistory(id: string) { return this.documents.block(id, true) }
  /** Recover a validated review without depending on account credentials. */
  review(id: string): unknown {
    const row = this.db.prepare('SELECT verdict_json FROM review_receipts WHERE receipt_id=?').get(id)
    return row ? JSON.parse(String(row.verdict_json)) : undefined
  }
  /** Read or save bounded provider job metadata for the admitted course. */
  job(id: string, payload?: unknown): unknown {
    if (payload !== undefined && !this.db.prepare('UPDATE courses SET job_json=? WHERE course_id=?').run(json(payload), id).changes) throw new Error('Unknown course generation job.')
    const row = this.db.prepare('SELECT job_json FROM courses WHERE course_id=?').get(id)
    return row?.job_json ? JSON.parse(String(row.job_json)) : undefined
  }
  /** Claim the original question capture once for its course. */
  questionCapture(key: string, payload?: unknown): unknown {
    if (payload !== undefined) {
      const owner = z.object({ binding: z.object({ blockId: z.string() }) }).parse(payload)
      if (!this.db.prepare('UPDATE courses SET capture_key=?,capture_json=COALESCE(capture_json,?) WHERE course_id=? AND (capture_key IS NULL OR capture_key=?)').run(key, json(payload), owner.binding.blockId, key).changes) throw new Error('Unknown or conflicting classroom capture.')
    }
    const row = this.db.prepare('SELECT capture_json FROM courses WHERE capture_key=?').get(key)
    return row?.capture_json ? JSON.parse(String(row.capture_json)) : undefined
  }
  read(path: string): Row | undefined {
    const source = /^\.study\/course-sources\/(.+)\.md$/u.exec(path)
    if (source) return { path, body: this.documents.source(source[1]!), revision: 1 }
    const value = this.documents.read(path)
    if (value === undefined) return undefined
    return { path, body: json(value), revision: Number(this.db.prepare('SELECT revision FROM record_revisions WHERE path=?').get(path)?.revision ?? 1) }
  }
  rows(prefix = '.study/'): Row[] {
    return this.db.prepare('SELECT path FROM record_revisions WHERE substr(path,1,?)=? ORDER BY path').all(prefix.length, prefix).flatMap(row => { const value = this.read(String(row.path)); return value ? [value] : [] })
  }
  private transaction<T>(operation: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try { const result = operation(); this.db.exec('COMMIT'); return result } catch (error) { this.db.exec('ROLLBACK'); throw error }
  }
  commit(changes: readonly RecordChange[], snapshot?: readonly { path: string; revision: number }[]): void {
    this.transaction(() => {
      if (snapshot && json(this.rows().map(({ path, revision }) => ({ path, revision }))) !== json(snapshot)) throw new Error('Student records changed during validation. Retry the original operation.')
      const paths = new Set<string>()
      for (const change of changes) {
        if (!formalRecordPath(change.path) || change.path.split('/').some(part => part === '..' || part === '.')) throw new Error('Invalid Student record path.')
        if (Buffer.byteLength(change.body) > 8_388_608 || paths.has(change.path)) throw new Error('Duplicate or oversized Student record.')
        paths.add(change.path)
        const current = this.db.prepare('SELECT revision FROM record_revisions WHERE path=?').get(change.path)
        if ((current ? String(current.revision) : null) !== change.expected) throw new Error('Student records changed. Read the current entity before continuing.')
      }
      for (const change of changes) {
        this.documents.write(change.path, JSON.parse(change.body))
        this.db.prepare('INSERT INTO record_revisions VALUES(?,1) ON CONFLICT(path) DO UPDATE SET revision=revision+1').run(change.path)
      }
    })
  }
  /** Persist a Host-produced review receipt. */
  receipt(kind: 'plan' | 'course' | 'assessment', review: { reviewId: string; inputHash: string; policy: string; model: string; status: 'passed' | 'rejected'; checkedAt: number; verdict?: unknown }): void {
    this.db.prepare('INSERT INTO review_receipts VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(receipt_id) DO NOTHING').run(review.reviewId, kind, review.inputHash, review.policy, review.model, review.status, json(review), review.checkedAt)
  }
  /** Seal the reviewed plan before submitting the external generation request. */
  seal(id: string, input: CourseReviewInput, review: CourseReviewResult, learnerKey: string): void {
    this.transaction(() => {
      this.receipt('plan', review)
      const { source: _source, ...metadata } = input
      this.db.prepare("UPDATE courses SET generation_input_json=?,plan_input_hash=?,plan_receipt_id=?,external_learner_key=?,sealed_at=?,state='submitting' WHERE course_id=? AND sealed_at IS NULL").run(json(metadata), review.inputHash, review.reviewId, learnerKey, Date.now(), id)
    })
  }
  /** Publish the exact reviewed classroom after binding its original questions. */
  publish(id: string, input: CourseReviewInput, review: CourseReviewResult): void {
    this.transaction(() => {
      this.receipt('course', review)
      if (review.status === 'passed') this.db.prepare("UPDATE courses SET course_input_hash=?,course_receipt_id=?,classroom_snapshot_json=?,published_at=?,state='published' WHERE course_id=? AND published_at IS NULL").run(review.inputHash, review.reviewId, json(input.content), Date.now(), id)
      else this.db.prepare("UPDATE courses SET state='rejected' WHERE course_id=? AND published_at IS NULL").run(id)
    })
  }
  published(id: string): { contentHash: string } | undefined {
    const row = this.db.prepare("SELECT classroom_snapshot_json FROM courses WHERE course_id=? AND state='published'").get(id)
    return row ? z.object({ contentHash: z.string() }).parse(JSON.parse(String(row.classroom_snapshot_json))) : undefined
  }
  /** Continue a local study or explicitly create a retake with the same external identity. */
  start(id: string, repeat: boolean, heads: OpenmaicFeedbackRead['checkpoint']): string {
    return this.transaction(() => {
      const current = this.db.prepare("SELECT attempt_id,state FROM study_attempts WHERE course_id=? ORDER BY created_at DESC,rowid DESC LIMIT 1").get(id)
      if (current && (current.state === 'starting' || !repeat && ['active', 'paused'].includes(String(current.state)))) return String(current.attempt_id)
      if (current?.state === 'active') this.db.prepare("UPDATE study_attempts SET state='paused' WHERE attempt_id=?").run(current.attempt_id!)
      const course = this.db.prepare('SELECT requested_term_id,learner_id FROM courses JOIN terms ON term_id=requested_term_id WHERE course_id=?').get(id)
      if (!course) throw new Error('Unknown course.')
      const attempt = randomUUID()
      this.db.prepare("INSERT INTO study_attempts(attempt_id,learner_id,term_id,course_id,launch_key,state,progress_json,created_at) VALUES(?,?,?,?,?,'starting',?,?)").run(attempt, course.learner_id!, course.requested_term_id!, id, randomUUID(), json({ heads }), Date.now())
      return attempt
    })
  }
  opened(attemptId: string): void { this.db.prepare("UPDATE study_attempts SET state='active',started_at=COALESCE(started_at,created_at) WHERE attempt_id=? AND state IN ('starting','active','paused')").run(attemptId) }
  finish(attemptId: string): void { this.db.prepare("UPDATE study_attempts SET state='completed',completed_at=? WHERE attempt_id=? AND started_at IS NOT NULL AND state<>'completed'").run(Date.now(), attemptId) }
  /** Save original events before deriving responses, retaining their initial study association. */
  capture(id: string, read: OpenmaicFeedbackRead): void {
    this.transaction(() => {
      const owner = this.db.prepare('SELECT learner_id,external_learner_key FROM courses JOIN terms ON term_id=requested_term_id WHERE course_id=?').get(id)
      if (!owner?.external_learner_key) throw new Error('Course provider identity is unresolved.')
      const attempts = this.db.prepare('SELECT * FROM study_attempts WHERE course_id=? AND started_at IS NOT NULL ORDER BY created_at DESC,rowid DESC').all(id)
      for (const session of read.sessions ?? []) {
        const sessionId = recordHash(json([id, session.id]))
        this.db.prepare("INSERT INTO source_sessions(session_id,course_id,learner_id,external_learner_key,external_session_id,kind) VALUES(?,?,?,?,?,'quizAttempt') ON CONFLICT(session_id) DO NOTHING").run(sessionId, id, owner.learner_id!, owner.external_learner_key, session.id)
        for (const record of session.records) {
          const prior = this.db.prepare('SELECT payload_hash FROM source_records WHERE session_id=? AND record_id=?').get(sessionId, record.id), digest = recordHash(json(record))
          if (prior) { if (prior.payload_hash !== digest) throw new Error('An original classroom event changed.'); continue }
          const attempt = attempts.find(attempt => {
            const progress = z.object({ heads: z.object({ attempts: z.array(z.object({ attemptId: z.string(), seq: z.number() })) }) }).parse(JSON.parse(String(attempt.progress_json)))
            return record.seq > (progress.heads.attempts.find(head => head.attemptId === session.id)?.seq ?? -1)
          })
          this.db.prepare('INSERT INTO source_records VALUES(?,?,?,?,?,?,?,?,?,?)').run(sessionId, record.id, record.seq, record.payload.phase, record.sceneId ?? null, json(record), digest, record.createdAt, Date.now(), attempt?.attempt_id ?? null)
        }
        this.db.prepare('UPDATE source_sessions SET captured_through=? WHERE session_id=?').run(session.records.at(-1)?.seq ?? -1, sessionId)
      }
    })
  }
  results(courseId?: string): StudyResult[] {
    return this.db.prepare('SELECT study_attempts.*,study_results.* FROM study_attempts LEFT JOIN study_results USING(attempt_id) WHERE (? IS NULL OR study_attempts.course_id=?) ORDER BY study_attempts.created_at DESC,study_attempts.rowid DESC').all(courseId ?? null, courseId ?? null).map(row => z.object({ attempt_id: z.string(), course_id: z.string(), state: z.string(), started_at: z.number().nullable(), correct_count: z.number().nullable(), question_count: z.number().nullable(), pending_count: z.number().nullable(), submission_count: z.number().nullable(), earned_points: z.number().nullable(), max_points: z.number().nullable() }).parse(row))
  }
  /** Read an attempt's answer and grading history, including pending revisions. */
  result(attemptId: string): StudyDetail | undefined {
    const attempt = this.results().find(row => row.attempt_id === attemptId)
    if (!attempt) return undefined
    const answers = this.db.prepare('SELECT response_id,prompt,raw_answer_json FROM responses JOIN course_questions USING(course_id,question_id) WHERE attempt_id=? ORDER BY course_questions.position,submission_no').all(attemptId).map(row => ({
      responseId: String(row.response_id), question: String(row.prompt), rawAnswer: z.union([z.string(), z.array(z.string())]).parse(JSON.parse(String(row.raw_answer_json))),
      assessments: this.db.prepare('SELECT revision,result,state,feedback FROM assessments WHERE response_id=? ORDER BY revision').all(row.response_id!).map(value => z.object({ revision: z.number(), result: z.string(), state: z.string(), feedback: z.string() }).parse(value)),
    }))
    return { attempt, answers }
  }
  chapterCourses(bookId: string): { id: string; chapterId: string; title: string; state: string }[] {
    return this.db.prepare('SELECT course_id AS id,substr(chapter_id,?) AS chapterId,courses.title,state FROM course_chapters JOIN courses USING(course_id) WHERE book_id=? ORDER BY courses.created_at DESC').all(bookId.length + 2, bookId).map(row => z.object({ id: z.string(), chapterId: z.string(), title: z.string(), state: z.string() }).parse(row))
  }
  studiedSubmission(courseId: string, sessionId: string, recordId: string): boolean {
    return !!this.db.prepare('SELECT 1 FROM source_records WHERE session_id=? AND record_id=? AND attempt_id IS NOT NULL').get(recordHash(json([courseId, sessionId])), recordId)
  }
  async backup(destination: string): Promise<void> { await backup(this.db, destination) }
  materialFiles(): { path: string; sha256: string; size: number }[] {
    const files = this.db.prepare('SELECT relative_path AS path,sha256,byte_length AS size FROM files').all().map(row => z.object({ path: z.string(), sha256: z.string(), size: z.number() }).parse(row))
    for (const row of this.rows('.study/textbooks/')) {
      if (!row.path.endsWith('/page.json')) continue
      const page = z.object({ candidate: z.object({ path: z.string(), assets: z.array(z.object({ path: z.string() })) }).optional() }).parse(JSON.parse(row.body))
      for (const path of page.candidate ? [page.candidate.path, ...page.candidate.assets.map(asset => asset.path)] : []) {
        if (files.some(file => file.path === path)) continue
        const bytes = materialBytes(this.workspace, path)
        files.push({ path, sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length })
      }
    }
    return files
  }
  files(source: StudyFiles): StudyFiles {
    const { cache: _cache, remove: _remove, ...uncached } = source
    return {
      ...uncached, courseRecords: true,
      stat: async (path, signal) => {
        signal.throwIfAborted()
        if (legacyRecordPath.test(path)) return undefined
        if (!formalRecordPath(path) && !path.startsWith('.study/course-sources/')) return source.stat(path, signal)
        const row = this.read(path)
        return row ? { type: 'file', size: Buffer.byteLength(row.body), targetKey: `${this.path}:${path}` as FsTargetKey, version: String(row.revision) as FsVersion } : undefined
      },
      list: async (path, signal) => {
        signal.throwIfAborted()
        if (legacyRecordPath.test(path)) return []
        const entries = new Map<string, 'file' | 'directory'>()
        if (!formalRecordPath(`${path}/`)) for (const entry of await source.list(path, signal)) {
          if (!legacyRecordPath.test(`${path}/${entry.name}`)) entries.set(entry.name, entry.type === 'directory' ? 'directory' : 'file')
        }
        for (const row of this.rows(`${path}/`)) { const tail = row.path.slice(path.length + 1); entries.set(tail.split('/')[0]!, tail.includes('/') ? 'directory' : 'file') }
        return [...entries].map(([name, type]) => ({ name, type }))
      },
      read: async (path, signal, limit) => {
        signal.throwIfAborted()
        if (legacyRecordPath.test(path)) throw new Error('Legacy Student records are available through the offline validator.')
        if (!formalRecordPath(path) && !path.startsWith('.study/course-sources/')) return source.read(path, signal, limit)
        const row = this.read(path)
        if (!row || Buffer.byteLength(row.body) > limit) throw new Error('Missing or oversized Student record.')
        return Buffer.from(row.body)
      },
      write: async (path, body, intent, signal) => {
        signal.throwIfAborted()
        if (legacyRecordPath.test(path)) throw new Error('Use Student Host operations to save records.')
        if (!formalRecordPath(path)) { if (!source.write) throw new Error('Workspace writes are unavailable.'); return source.write(path, body, intent, signal) }
        this.commit([{ path, body, expected: 'version' in intent ? String(intent.version) : null }])
        return String(this.read(path)!.revision) as FsVersion
      },
    }
  }
}
/** Content fingerprints and stable workspace keys share SHA-256. */
export function recordHash(body: string): string { return createHash('sha256').update(body).digest('hex') }
/** Only entity metadata enters SQLite; textbook bytes remain workspace files. */
export function formalRecordPath(path: string): boolean {
  return /^\.study\/(?:settings\.json|openmaic-lessons\.json|(?:blocks|requests|activity-context)\/.*|textbooks\/[^/]+\/(?:(?:book|knowledge|processing)\.json|pages\/[^/]+\/page\.json|(?:processing|reviews)\/[a-zA-Z0-9_./-]+\.json))$/u.test(path)
}
