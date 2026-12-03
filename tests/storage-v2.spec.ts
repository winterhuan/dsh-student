import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'

const schema = readFileSync(new URL('../packages/winterhuan/student/src/records/schema.sql', import.meta.url), 'utf8')
const digest = 'a'.repeat(64)

function database(confirmPage = true) {
  const db = new DatabaseSync(':memory:')
  onTestFinished(() => db.close())
  db.exec(schema)
  db.exec(`
    INSERT INTO learners VALUES ('child', 'Child', 1), ('other', 'Other', 1);
    INSERT INTO terms VALUES ('term', 'child', '2026 fall', 1, '2026-09-01', '2027-01-31', '{}', 1), ('other-term', 'other', '2026 fall', 1, '2026-09-01', '2027-01-31', '{}', 1);
    INSERT INTO workspace_settings VALUES (1, 'workspace', 'child', 'term', 1);
    INSERT INTO files VALUES ('photo', 'pages/photo.png', '${digest}', 100, 'image/png', 1), ('text', 'pages/page.md', '${digest}', 100, 'text/markdown', 1);
    INSERT INTO books (book_id, title, subject, directory_revision, directory_hash, created_at) VALUES ('book', 'Book', 'math', 1, '${digest}', 1), ('book2', 'Other book', 'math', 1, '${digest}', 1);
  `)
  db.exec(`
    INSERT INTO pages (page_id, book_id, position, original_file_id, created_at) VALUES ('page', 'book', 1, 'photo', 1), ('page2', 'book', 2, 'photo', 1), ('foreign-page', 'book2', 1, 'photo', 1);
    INSERT INTO chapters VALUES ('chapter', 'book', 'Count', 'Unit one', 1, 0, NULL), ('foreign-chapter', 'book2', 'Other chapter', 'Other unit', 1, 0, NULL);
    INSERT INTO chapter_pages VALUES ('book', 'chapter', 'page', 1);
  `)
  if (confirmPage) db.exec("UPDATE pages SET markdown_file_id = 'text', confirmed_at = 2, row_revision = row_revision + 1 WHERE page_id = 'page'")
  return db
}

function receipt(db: DatabaseSync, id: string, kind = 'assessment', status = 'passed') {
  db.prepare('INSERT INTO review_receipts VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(id, kind, digest, id, 'test-model', status, '{}', 1)
}

function course(db: DatabaseSync, id = 'course', publish = true) {
  db.prepare(`INSERT INTO courses (course_id, request_key, request_hash, requested_term_id, conversation_id, title, subject, selection_json, generation_input_json, state, server_url, external_learner_key, created_at)
    VALUES (?, ?, ?, 'term', 'conversation', 'Count', 'math', '{}', '{"requirement":"Count two","profile":{"grade":1},"teaching":{"goal":"Count"}}', 'admitted', 'https://class.test', 'official-child', 1)`).run(id, id, digest)
  db.prepare("INSERT INTO course_chapters VALUES (?, 'chapter', 'book', 1, 'Count', 'Unit one', 1)").run(id)
  db.prepare("UPDATE courses SET state = 'draft' WHERE course_id = ?").run(id)
  for (const questionId of ['first', 'second']) {
    db.prepare(`INSERT INTO course_questions VALUES (?, ?, ?, 'short_answer', 'How many?', '[]', '"2"', 'Two objects', '{}', '{}', 1, NULL, NULL, NULL)`).run(id, questionId, questionId === 'first' ? 1 : 2)
    db.prepare("INSERT INTO question_sources VALUES (?, ?, 'page', 0, 5, ?, 100)").run(id, questionId, digest)
  }
  if (!publish) return
  receipt(db, `${id}-plan`, 'plan')
  db.prepare("UPDATE courses SET sealed_at = 2, state = 'submitting', plan_receipt_id = ?, plan_input_hash = ? WHERE course_id = ?").run(`${id}-plan`, digest, id)
  db.prepare("UPDATE course_questions SET scene_id = 'scene', external_question_id = question_id, external_snapshot_json = '{}' WHERE course_id = ?").run(id)
  receipt(db, `${id}-content`, 'course')
  db.prepare("UPDATE courses SET state = 'published', course_receipt_id = ?, course_input_hash = ?, classroom_id = ?, classroom_snapshot_json = '{}', published_at = 3 WHERE course_id = ?").run(`${id}-content`, digest, id, id)
}

function study(db: DatabaseSync, id = 'study', courseId = 'course') {
  db.prepare(`INSERT INTO study_attempts (attempt_id, learner_id, term_id, course_id, launch_key, state, started_at, created_at)
    VALUES (?, 'child', 'term', ?, ?, 'active', 4, 3)`).run(id, courseId, id)
  db.prepare(`INSERT INTO source_sessions (session_id, course_id, learner_id, external_learner_key, external_session_id, kind)
    VALUES (?, ?, 'child', 'official-child', ?, 'quizAttempt')`).run(id, courseId, id)
}

function record(db: DatabaseSync, seq: number, phase = 'submitted', sessionId = 'study', answers: Record<string, string | string[]> = { first: '2', second: '2' }, attemptId = sessionId) {
  const attempt = db.prepare('SELECT attempt_id FROM study_attempts WHERE attempt_id=?').get(attemptId)?.attempt_id ?? null
  db.prepare('INSERT INTO source_records(session_id,record_id,seq,phase,scene_id,payload_json,payload_hash,source_created_at,received_at,attempt_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(sessionId, `event-${seq}`, seq, phase, 'scene', JSON.stringify({ payload: { phase, answers } }), digest, '2026-12-03T01:00:00Z', 5, attempt)
}

function response(db: DatabaseSync, id = 'answer', seq = 0, questionId = 'first', submissionNo = 1, attemptId = 'study', courseId = 'course', rawAnswer = '"2"', sessionId = 'study') {
  db.prepare(`INSERT INTO responses (response_id, attempt_id, course_id, question_id, submission_no, source_session_id, source_record_id, raw_answer_json, received_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 6)`).run(id, attemptId, courseId, questionId, submissionNo, sessionId, `event-${seq}`, rawAnswer)
}

function assessment(db: DatabaseSync, revision: number, state = 'accepted', result = 'correct', responseId = 'answer', officialSeq: number | null = null) {
  const receiptId = `${responseId}-${revision}`
  if (state === 'accepted') receipt(db, receiptId)
  db.prepare('INSERT INTO assessments(response_id,revision,request_key,source_session_id,official_record_id,input_hash,result,earned_points,state,feedback,receipt_id,created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(responseId, revision, receiptId, 'study', officialSeq === null ? null : `event-${officialSeq}`, digest, result, result === 'correct' ? 1 : 0, state, 'Feedback', state === 'accepted' ? receiptId : null, 7)
}

it('creates the complete schema on an empty database and rejects a second installation', () => {
  const db = database()
  expect(db.prepare("SELECT count(*) AS total FROM sqlite_schema WHERE type = 'table'").get()).toMatchObject({ total: 22 })
  expect(db.prepare('PRAGMA user_version').get()).toMatchObject({ user_version: 2 })
  expect(db.prepare('PRAGMA foreign_keys').get()).toMatchObject({ foreign_keys: 1 })
  expect(db.prepare('PRAGMA integrity_check').get()).toMatchObject({ integrity_check: 'ok' })
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  expect(() => db.exec(schema)).toThrow(/empty_database_required/)
  db.exec('ROLLBACK')
})

it('preserves shared photos at distinct page positions and rejects cross-book membership', () => {
  const db = database()
  expect(db.prepare("SELECT count(*) AS total FROM pages WHERE original_file_id = 'photo'").get()).toMatchObject({ total: 3 })
  expect(() => db.exec("INSERT INTO chapter_pages VALUES ('book', 'chapter', 'foreign-page', 2)")).toThrow(/FOREIGN KEY/)
  expect(() => db.exec("UPDATE pages SET markdown_file_id = 'missing', confirmed_at = 2, row_revision = row_revision + 1 WHERE page_id = 'page2'")).toThrow(/Markdown/)
  expect(() => db.exec("UPDATE pages SET markdown_file_id = 'photo', confirmed_at = 2, row_revision = row_revision + 1 WHERE page_id = 'page2'")).toThrow(/Markdown/)
  expect(() => db.exec("UPDATE pages SET markdown_file_id = 'text', confirmed_at = 2, row_revision = row_revision + 1 WHERE page_id = 'page2'")).toThrow(/UNIQUE/)
})

it('refuses to install over a v1 document database without changing its version or records', () => {
  const db = new DatabaseSync(':memory:')
  onTestFinished(() => db.close())
  db.exec("CREATE TABLE records (path TEXT PRIMARY KEY, body TEXT); INSERT INTO records VALUES ('original', 'preserved'); PRAGMA user_version = 1")
  expect(() => db.exec(schema)).toThrow(/empty_database_required/)
  db.exec('ROLLBACK')
  expect(db.prepare('PRAGMA user_version').get()).toMatchObject({ user_version: 1 })
  expect(db.prepare('SELECT * FROM records').all()).toEqual([{ path: 'original', body: 'preserved' }])
})

it('replaces the single current Markdown metadata without changing a published course or its results', () => {
  const db = database()
  course(db)
  study(db)
  record(db, 0)
  response(db)
  assessment(db, 1)
  db.exec('BEGIN IMMEDIATE')
  db.prepare("UPDATE files SET sha256 = ?, byte_length = 4 WHERE file_id = 'text'").run('b'.repeat(64))
  db.exec("UPDATE pages SET confirmed_at = 8, row_revision = row_revision + 1 WHERE page_id = 'page' AND row_revision = 2")
  db.exec('COMMIT')
  db.exec("UPDATE chapters SET title = 'Renamed', retired_at = 8 WHERE chapter_id = 'chapter'")
  expect(db.prepare("SELECT source_sha256, source_byte_length, title FROM question_sources JOIN course_chapters USING (course_id) WHERE course_id = 'course'").get()).toMatchObject({ source_sha256: digest, source_byte_length: 100, title: 'Count' })
  expect(db.prepare("SELECT relative_path, sha256, byte_length FROM files WHERE media_type = 'text/markdown'").all()).toEqual([{ relative_path: 'pages/page.md', sha256: 'b'.repeat(64), byte_length: 4 }])
  expect(db.prepare("SELECT prompt FROM course_questions WHERE question_id = 'first'").get()).toMatchObject({ prompt: 'How many?' })
  expect(db.prepare('SELECT earned_points FROM study_results').get()).toMatchObject({ earned_points: 1 })
  expect(() => db.exec('UPDATE question_sources SET source_byte_length = 100')).toThrow(/sealed|source range/)
  expect(() => db.exec("UPDATE files SET byte_length = 4 WHERE file_id = 'photo'")).toThrow(/Only current/)
  expect(() => db.exec("DELETE FROM files WHERE file_id = 'text'")).toThrow(/retained/)
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('keeps the current text during parsing and rolls back a conflicting correction', () => {
  const db = database()
  db.prepare("INSERT INTO textbook_jobs(job_id,book_id,page_id,kind,request_key,input_hash,base_revision,model_json,state,checkpoint_json,error,created_at,updated_at) VALUES ('parse', 'book', 'page', 'parse', 'upload-request', ?, 2, '{}', 'running', '{}', NULL, 1, 2)").run(digest)
  expect(db.prepare("SELECT markdown_file_id, confirmed_at FROM pages WHERE page_id = 'page'").get()).toMatchObject({ markdown_file_id: 'text', confirmed_at: 2 })
  expect(db.prepare("UPDATE pages SET printed_page = '12', row_revision = row_revision + 1 WHERE page_id = 'page' AND row_revision = 2").run().changes).toBe(1)
  db.exec('BEGIN IMMEDIATE')
  db.prepare("UPDATE files SET sha256 = ?, byte_length = 4 WHERE file_id = 'text'").run('b'.repeat(64))
  expect(db.prepare("UPDATE pages SET confirmed_at = 3, row_revision = row_revision + 1 WHERE page_id = 'page' AND row_revision = 2").run().changes).toBe(0)
  db.exec('ROLLBACK')
  expect(db.prepare("SELECT sha256, byte_length FROM files WHERE file_id = 'text'").get()).toMatchObject({ sha256: digest, byte_length: 100 })
  expect(() => db.exec("UPDATE pages SET confirmed_at = 3 WHERE page_id = 'page'")).toThrow(/revision/)
  expect(() => db.exec("INSERT INTO textbook_jobs(job_id,book_id,page_id,kind,request_key,input_hash,base_revision,model_json,state,checkpoint_json,error,created_at,updated_at) SELECT 'other-job', book_id, page_id, kind, 'different-request', input_hash, base_revision, model_json, state, checkpoint_json, error, created_at, updated_at FROM textbook_jobs")).toThrow(/UNIQUE/)
})

it('rejects stale course preparation after the current textbook changes', () => {
  const db = database()
  course(db, 'draft', false)
  receipt(db, 'draft-plan', 'plan')
  db.prepare("UPDATE files SET sha256 = ? WHERE file_id = 'text'").run('b'.repeat(64))
  expect(() => db.prepare("UPDATE courses SET sealed_at = 2, state = 'submitting', plan_receipt_id = 'draft-plan', plan_input_hash = ? WHERE course_id = 'draft'").run(digest)).toThrow(/Textbook content changed/)
  expect(db.prepare("SELECT sealed_at FROM courses WHERE course_id = 'draft'").get()).toMatchObject({ sealed_at: null })
})

it('keeps only the current page illustration links and rejects non-image assets', () => {
  const db = database()
  db.prepare("INSERT INTO files VALUES ('figure', 'pages/figure.png', ?, 50, 'image/png', 2)").run(digest)
  db.exec("INSERT INTO page_assets VALUES ('page', 1, 'photo', NULL)")
  db.exec("UPDATE page_assets SET file_id = 'figure' WHERE page_id = 'page' AND position = 1")
  expect(db.prepare('SELECT file_id FROM page_assets').all()).toEqual([{ file_id: 'figure' }])
  expect(() => db.exec("INSERT INTO page_assets VALUES ('page', 2, 'text', NULL)")).toThrow(/image/)
  expect(() => db.exec("UPDATE page_assets SET file_id = 'text'")).toThrow(/image/)
  db.exec("DELETE FROM page_assets WHERE page_id = 'page'")
  expect(db.prepare('SELECT * FROM page_assets').all()).toEqual([])
})

it('requires passing review of the exact plan and rejects sealed question edits', () => {
  const db = database()
  course(db, 'draft', false)
  receipt(db, 'rejected-plan', 'plan', 'rejected')
  expect(() => db.prepare("UPDATE courses SET sealed_at = 2, plan_receipt_id = 'rejected-plan', plan_input_hash = ?").run(digest)).toThrow(/matching passed/)
  course(db)
  expect(() => db.exec("UPDATE course_questions SET prompt = 'Changed' WHERE course_id = 'course'")).toThrow(/sealed/)
  expect(() => db.exec("DELETE FROM question_sources WHERE course_id = 'course'")).toThrow(/sealed/)
  expect(() => db.exec("UPDATE courses SET generation_input_json = '{}' WHERE course_id = 'course'")).toThrow(/new course/)
  expect(() => study(db, 'unpublished', 'draft')).toThrow(/published/)
})

it('keeps admission and source rows atomic if a page is not confirmed', () => {
  const db = database(false)
  db.exec('BEGIN IMMEDIATE')
  expect(() => course(db, 'failed', false)).toThrow(/confirmed pages/)
  db.exec('ROLLBACK')
  expect(db.prepare('SELECT * FROM courses').all()).toEqual([])
  expect(db.prepare('SELECT * FROM course_chapters').all()).toEqual([])
})

it('keeps repeated study results separate while reusing the same classroom account and session', () => {
  const db = database()
  course(db)
  study(db)
  record(db, 0, 'submitted', 'study', { first: '3', second: '2' })
  response(db, 'answer', 0, 'first', 1, 'study', 'course', '"3"')
  assessment(db, 1, 'accepted', 'incorrect')
  db.exec("UPDATE study_attempts SET state = 'completed', completed_at = 8 WHERE attempt_id = 'study'")
  db.exec("INSERT INTO study_attempts (attempt_id, learner_id, term_id, course_id, launch_key, state, started_at, created_at) VALUES ('retake', 'child', 'term', 'course', 'retake-launch', 'active', 9, 9)")
  expect(db.prepare("SELECT unanswered_count, submission_count, earned_points FROM study_results WHERE attempt_id = 'retake'").get()).toMatchObject({ unanswered_count: 2, submission_count: 0, earned_points: null })
  record(db, 1, 'submitted', 'study', undefined, 'retake')
  response(db, 'retake-answer', 1, 'first', 1, 'retake')
  assessment(db, 1, 'accepted', 'correct', 'retake-answer')
  expect(db.prepare('SELECT attempt_id, incorrect_count, correct_count, earned_points FROM study_results ORDER BY attempt_id').all()).toEqual([
    { attempt_id: 'retake', incorrect_count: 0, correct_count: 1, earned_points: 1 },
    { attempt_id: 'study', incorrect_count: 1, correct_count: 0, earned_points: 0 },
  ])
  assessment(db, 2, 'pending', 'incorrect')
  expect(db.prepare("SELECT pending_count FROM study_results WHERE attempt_id = 'study'").get()).toMatchObject({ pending_count: 1 })
  expect(db.prepare("SELECT earned_points FROM study_results WHERE attempt_id = 'retake'").get()).toMatchObject({ earned_points: 1 })
  expect(() => response(db, 'copied-answer', 0, 'first', 2, 'retake', 'course', '"3"')).toThrow(/one study/)
  expect(() => response(db, 'split-event', 0, 'second', 1, 'retake')).toThrow(/one study/)
  expect(() => response(db, 'duplicate', 1, 'first', 2, 'retake')).toThrow(/UNIQUE/)
  expect(() => db.exec("INSERT INTO study_attempts (attempt_id, learner_id, term_id, course_id, launch_key, state, created_at) VALUES ('duplicate-launch', 'child', 'term', 'course', 'retake-launch', 'starting', 9)")).toThrow(/UNIQUE/)
  expect(db.prepare("SELECT count(*) AS total FROM study_attempts WHERE learner_id = 'child' AND course_id = 'course'").get()).toMatchObject({ total: 2 })
  expect(db.prepare('SELECT count(*) AS total FROM source_sessions').get()).toMatchObject({ total: 1 })
  expect(() => db.exec("UPDATE workspace_settings SET active_term_id = 'other-term'")).toThrow(/FOREIGN KEY/)
  expect(() => db.exec("UPDATE study_attempts SET term_id = 'other-term' WHERE attempt_id = 'study'")).toThrow(/ownership/)
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('rejects answers from another learner when source sessions are shared across studies', () => {
  const db = database()
  course(db)
  study(db)
  db.exec("INSERT INTO source_sessions (session_id, course_id, learner_id, external_learner_key, external_session_id, kind) VALUES ('other-session', 'course', 'other', 'official-child', 'external-other', 'quizAttempt')")
  record(db, 0, 'submitted', 'other-session')
  expect(() => response(db, 'wrong-learner', 0, 'first', 1, 'study', 'course', '"2"', 'other-session')).toThrow(/same learner/)
  expect(db.prepare('SELECT * FROM responses').all()).toEqual([])
})

it('preserves unassociated raw events and refuses checkpoints that skip records', () => {
  const db = database()
  course(db)
  db.exec("INSERT INTO source_sessions (session_id, course_id, learner_id, external_learner_key, external_session_id, kind) VALUES ('unbound', 'course', 'child', 'official-child', 'unknown-external', 'quizAttempt')")
  record(db, 0, 'submitted', 'unbound')
  record(db, 2, 'reviewed', 'unbound')
  expect(() => db.exec("UPDATE source_sessions SET captured_through = 2 WHERE session_id = 'unbound'")).toThrow(/skip original/)
  record(db, 1, 'unknown', 'unbound')
  db.exec("UPDATE source_sessions SET captured_through = 2 WHERE session_id = 'unbound'")
  expect(db.prepare('SELECT count(*) AS total FROM source_records').get()).toMatchObject({ total: 3 })
  expect(db.prepare('SELECT * FROM responses').all()).toEqual([])
  expect(() => db.exec("UPDATE source_records SET payload_json = '{}'")).toThrow(/immutable/)
  expect(() => db.exec('DELETE FROM source_records')).toThrow(/retained/)
})

it('accepts multiple question answers from one event and rejects duplicate synchronization', () => {
  const db = database()
  course(db)
  study(db)
  record(db, 0)
  response(db)
  response(db, 'second-answer', 0, 'second')
  expect(() => response(db, 'duplicate', 0, 'first', 2)).toThrow(/UNIQUE/)
  expect(db.prepare('SELECT count(*) AS total FROM responses').get()).toMatchObject({ total: 2 })
})

it('rejects invented answers, draft events and cross-course response ownership', () => {
  const db = database()
  course(db)
  course(db, 'other-course')
  study(db)
  record(db, 0, 'submitted', 'study', { first: '3', second: '2' })
  expect(() => response(db)).toThrow(/original submitted answer/)
  record(db, 1, 'draft')
  expect(() => response(db, 'draft-answer', 1)).toThrow(/original submitted answer/)
  record(db, 2)
  expect(() => response(db, 'wrong-course', 2, 'first', 1, 'study', 'other-course')).toThrow(/FOREIGN KEY/)
})

it.each(['文字回答', ['option-a', 'option-b']])('preserves nonnumeric original answer %j', answer => {
  const db = database()
  course(db)
  study(db)
  record(db, 0, 'submitted', 'study', { first: answer })
  response(db, 'answer', 0, 'first', 1, 'study', 'course', JSON.stringify(answer))
  expect(db.prepare('SELECT raw_answer_json FROM responses').get()).toMatchObject({ raw_answer_json: JSON.stringify(answer) })
})

it('hides a pending launch from learning results until the classroom actually starts', () => {
  const db = database()
  course(db)
  db.exec("INSERT INTO study_attempts (attempt_id, learner_id, term_id, course_id, launch_key, state, created_at) VALUES ('launch', 'child', 'term', 'course', 'launch-key', 'starting', 3)")
  expect(db.prepare('SELECT * FROM study_results').all()).toEqual([])
  db.exec("UPDATE study_attempts SET state = 'active', started_at = 4 WHERE attempt_id = 'launch'")
  expect(db.prepare('SELECT unanswered_count, submission_count FROM study_results').get()).toMatchObject({ unanswered_count: 2, submission_count: 0 })
})

it('retains an answer after assessment failure and withdraws superseded grades immediately', () => {
  const db = database()
  course(db)
  study(db)
  record(db, 0)
  response(db)
  assessment(db, 1)
  expect(db.prepare('SELECT correct_count, unanswered_count FROM study_results').get()).toMatchObject({ correct_count: 1, unanswered_count: 1 })
  record(db, 1, 'reviewed')
  assessment(db, 2, 'pending', 'incorrect', 'answer', 1)
  expect(db.prepare('SELECT pending_count, correct_count, earned_points FROM study_results').get()).toMatchObject({ pending_count: 1, correct_count: 0, earned_points: null })
  assessment(db, 3, 'accepted', 'incorrect', 'answer', 1)
  expect(db.prepare('SELECT incorrect_count FROM study_results').get()).toMatchObject({ incorrect_count: 1 })
  expect(db.prepare('SELECT count(*) AS total FROM assessments').get()).toMatchObject({ total: 3 })
  expect(db.prepare('SELECT raw_answer_json FROM responses').get()).toMatchObject({ raw_answer_json: '"2"' })
  expect(() => assessment(db, 4)).toThrow(/older official grade/)
})

it('counts questions once and shows pending for the newest submission even when the older one passed', () => {
  const db = database()
  course(db)
  study(db)
  record(db, 0)
  response(db)
  assessment(db, 1)
  record(db, 1)
  response(db, 'retry-answer', 1, 'first', 2)
  expect(db.prepare('SELECT question_count, submission_count, pending_count, correct_count FROM study_results').get()).toMatchObject({ question_count: 2, submission_count: 2, pending_count: 1, correct_count: 0 })
  assessment(db, 1, 'accepted', 'correct', 'retry-answer')
  expect(db.prepare('SELECT question_count, submission_count, correct_count FROM study_results').get()).toMatchObject({ question_count: 2, submission_count: 2, correct_count: 1 })
})

it.each([
  ["UPDATE responses SET raw_answer_json = '\"3\"'", 'immutable'],
  ['DELETE FROM responses', 'retained'],
  ["UPDATE assessments SET result = 'incorrect'", 'Append'],
  ['DELETE FROM assessments', 'retained'],
  ["UPDATE review_receipts SET status = 'rejected'", 'immutable'],
] as const)('preserves learning history for %s', (command, message) => {
  const db = database()
  course(db)
  study(db)
  record(db, 0)
  response(db)
  assessment(db, 1)
  expect(() => db.exec(command)).toThrow(message)
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('requires the correct receipt kind, input hash and bounded score for an accepted grade', () => {
  const db = database()
  course(db)
  study(db)
  record(db, 0)
  response(db)
  const insert = db.prepare("INSERT INTO assessments(response_id,revision,request_key,source_session_id,official_record_id,input_hash,result,earned_points,state,feedback,receipt_id,created_at) VALUES ('answer', 1, 'grade', 'study', NULL, ?, 'correct', ?, 'accepted', 'Feedback', ?, 8)")
  const cases: SQLInputValue[][] = [[digest, 1, 'course-plan'], ['b'.repeat(64), 1, 'valid-grade'], [digest, 2, 'valid-grade']]
  receipt(db, 'valid-grade')
  for (const values of cases) expect(() => insert.run(...values)).toThrow()
  expect(db.prepare('SELECT * FROM assessments').all()).toEqual([])
})
