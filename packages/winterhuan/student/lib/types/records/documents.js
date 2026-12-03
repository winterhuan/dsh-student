import { createHash } from 'node:crypto';
import { z } from 'zod';
import { termSettingsSchema, blockSchema } from "../files/schema.js";
import { officialQuestionSchema } from "../openmaic/feedback-schema.js";
import { lessonFileSchema, lessonSchema } from "../openmaic.js";
import { courseQuestionPlanSchema } from "../courses.js";
import { knowledgeGenerationSchema, knowledgeIndexSchema } from "../knowledge/schema.js";
import { TextbookRecords, materialBytes } from "./textbooks.js";
const json = JSON.stringify;
const hash = (value) => createHash('sha256').update(value).digest('hex');
const object = (value) => z.record(z.string(), z.json()).parse(JSON.parse(String(value ?? '{}')));
const requestSchema = z.object({ id: z.string(), requestId: z.string(), hash: z.string(), sessionId: z.string(), learnerId: z.string(), termId: z.string(), selection: knowledgeGenerationSchema, title: z.string(), subject: z.enum(['math', 'chinese', 'english']), sourcePath: z.string(), sourceHash: z.string(), lessonId: z.string().optional(), createdAt: z.number() }).strict();
/** Maps the bounded course API to normalized records without a JSON-document table. */
export class StudentDocuments {
    db;
    workspace;
    textbooks;
    constructor(db, workspace) {
        this.db = db;
        this.workspace = workspace;
        this.textbooks = new TextbookRecords(db, workspace);
    }
    read(path) {
        if (path.startsWith('.study/textbooks/'))
            return this.textbooks.read(path);
        if (path === '.study/settings.json') {
            const row = this.db.prepare('SELECT settings_json FROM workspace_settings JOIN terms ON active_term_id=term_id WHERE singleton=1').get();
            return row ? termSettingsSchema.parse(JSON.parse(String(row.settings_json))) : undefined;
        }
        if (path === '.study/openmaic-lessons.json') {
            const lessons = this.db.prepare('SELECT course_id FROM courses WHERE lesson_json IS NOT NULL AND requested_term_id=(SELECT active_term_id FROM workspace_settings) ORDER BY created_at,course_id').all().map(row => this.lesson(String(row.course_id)));
            return lessons.length || this.db.prepare('SELECT 1 FROM courses WHERE lesson_json IS NOT NULL LIMIT 1').get() ? { format: 2, lessons } : undefined;
        }
        if (path.startsWith('.study/requests/')) {
            const row = this.db.prepare("SELECT request_json FROM courses WHERE json_extract(request_json,'$.id')=?").get(path.slice(16, -5));
            return row ? requestSchema.parse(JSON.parse(String(row.request_json))) : undefined;
        }
        if (path.startsWith('.study/blocks/')) {
            const id = path.slice(14, -5);
            return this.db.prepare('SELECT 1 FROM courses WHERE course_id=? AND requested_term_id=(SELECT active_term_id FROM workspace_settings)').get(id) ? this.block(id) : undefined;
        }
        if (path.startsWith('.study/activity-context/')) {
            const row = this.db.prepare('SELECT value FROM storage_metadata WHERE key=?').get(path);
            return row ? object(row.value) : undefined;
        }
        return undefined;
    }
    source(courseId) {
        const course = this.db.prepare('SELECT selection_json FROM courses WHERE course_id=?').get(courseId);
        if (!course)
            throw new Error('Course does not exist.');
        const selection = knowledgeGenerationSchema.parse(JSON.parse(String(course.selection_json)));
        const book = this.db.prepare('SELECT title FROM books WHERE book_id=?').get(selection.bookId);
        const parts = [`# ${String(book.title)}`];
        const chapters = this.db.prepare('SELECT * FROM course_chapters WHERE course_id=? ORDER BY position').all(courseId);
        for (const chapter of chapters) {
            parts.push(`## ${String(chapter.title)}`);
            for (const page of this.db.prepare('SELECT files.relative_path,files.sha256 FROM chapter_pages JOIN pages USING(book_id,page_id) JOIN files ON files.file_id=pages.markdown_file_id WHERE chapter_id=? ORDER BY chapter_pages.position').all(chapter.chapter_id)) {
                const bytes = materialBytes(this.workspace, String(page.relative_path));
                if (hash(bytes.toString('utf8')) !== page.sha256)
                    throw new Error('Textbook Markdown differs from its registered content.');
                parts.push(bytes.toString('utf8'));
            }
        }
        return parts.join('\n\n');
    }
    lesson(id) {
        const row = this.db.prepare('SELECT lesson_json FROM courses WHERE course_id=?').get(id);
        if (!row?.lesson_json)
            return undefined;
        const lesson = object(row.lesson_json);
        if (lesson.questionPlan && typeof lesson.questionPlan === 'object' && !Array.isArray(lesson.questionPlan))
            lesson.questionPlan.questions = this.db.prepare('SELECT criterion_json FROM course_questions WHERE course_id=? ORDER BY position').all(id).map(row => object(row.criterion_json).planned);
        return lessonSchema.parse(lesson);
    }
    block(id, history = false) {
        const course = this.db.prepare('SELECT block_json FROM courses WHERE course_id=?').get(id);
        if (!course?.block_json)
            return undefined;
        const block = object(course.block_json);
        block.questions = this.db.prepare('SELECT capability_json FROM course_questions WHERE course_id=? ORDER BY position').all(id).flatMap(row => { const value = object(row.capability_json).academic; return value ? [value] : []; });
        const attempt = this.db.prepare("SELECT attempt_id FROM study_attempts WHERE course_id=? AND started_at IS NOT NULL AND state<>'cancelled' ORDER BY created_at DESC,rowid DESC LIMIT 1").get(id);
        const selected = history ? 'course_id' : 'attempt_id', value = history ? id : attempt?.attempt_id ?? '';
        block.responses = this.db.prepare(`SELECT response_json FROM responses WHERE ${selected}=? ORDER BY received_at,response_id`).all(value).map(row => object(row.response_json));
        block.assessments = this.db.prepare(`SELECT assessment_json FROM assessments JOIN responses USING(response_id) WHERE ${selected}=? AND revision=(SELECT max(revision) FROM assessments AS latest WHERE latest.response_id=assessments.response_id)`).all(value).map(row => object(row.assessment_json));
        return blockSchema.parse(block);
    }
    write(path, raw) {
        if (path.startsWith('.study/textbooks/'))
            return this.textbooks.write(path, raw);
        if (path === '.study/settings.json') {
            const settings = termSettingsSchema.parse(raw);
            if (!settings.learnerId)
                throw new Error('A Student profile requires a learner ID.');
            this.db.prepare('INSERT INTO learners VALUES(?,?,?) ON CONFLICT(learner_id) DO UPDATE SET display_name=excluded.display_name').run(settings.learnerId, settings.profile.nickname ?? null, settings.updatedAt);
            this.db.prepare('INSERT INTO terms(term_id,learner_id,label,grade,settings_json,row_revision) VALUES(?,?,?,?,?,?) ON CONFLICT(term_id) DO UPDATE SET label=excluded.label,grade=excluded.grade,settings_json=excluded.settings_json,row_revision=excluded.row_revision').run(settings.termId, settings.learnerId, `${settings.profile.schoolYear} ${settings.profile.term}`, settings.profile.grade, json(settings), settings.revision);
            this.db.prepare('INSERT INTO workspace_settings VALUES(1,?,?,?,1) ON CONFLICT(singleton) DO UPDATE SET learner_id=excluded.learner_id,active_term_id=excluded.active_term_id,row_revision=workspace_settings.row_revision+1').run(hash(this.workspace), settings.learnerId, settings.termId);
            return;
        }
        if (path.startsWith('.study/requests/')) {
            const request = requestSchema.parse(raw), id = `course-${request.id}`;
            const prior = this.db.prepare('SELECT request_json FROM courses WHERE course_id=?').get(id);
            if (prior) {
                this.db.prepare('UPDATE courses SET request_json=? WHERE course_id=?').run(json(request), id);
                return;
            }
            const book = this.db.prepare('SELECT * FROM books WHERE book_id=?').get(request.selection.bookId);
            if (!book?.index_json || book.directory_hash !== request.selection.indexSha256)
                throw new Error('Refresh the reviewed chapter directory.');
            const index = knowledgeIndexSchema.parse(JSON.parse(String(book.index_json)));
            const selected = index.lessons.filter(chapter => 'unit' in request.selection.target ? chapter.unit === request.selection.target.unit : chapter.id === request.selection.target.lessonId);
            if (!selected.length)
                throw new Error('Select at least one chapter.');
            this.db.prepare("INSERT INTO courses(course_id,request_key,request_hash,requested_term_id,conversation_id,title,subject,selection_json,state,server_url,created_at,request_json) VALUES(?,?,?,?,?,?,?,?,'admitted','',?,?)").run(id, hash(json([request.sessionId, request.requestId])), request.hash, request.termId, request.sessionId, request.title, request.subject, json(request.selection), request.createdAt, json(request));
            for (const [position, chapter] of selected.entries())
                this.db.prepare('INSERT INTO course_chapters VALUES(?,?,?,?,?,?,?)').run(id, `${request.selection.bookId}:${chapter.id}`, request.selection.bookId, book.directory_revision, chapter.title, chapter.unit, position + 1);
            return;
        }
        if (path === '.study/openmaic-lessons.json') {
            for (const lesson of lessonFileSchema.parse(raw).lessons) {
                const prior = this.db.prepare('SELECT * FROM courses WHERE course_id=?').get(lesson.id);
                if (!prior)
                    throw new Error('Admit a course before preparing it.');
                const stored = { ...lesson, ...(lesson.questionPlan ? { questionPlan: { ...lesson.questionPlan, questions: undefined } } : {}) };
                if (!prior.sealed_at && lesson.questionPlan) {
                    this.db.prepare('DELETE FROM question_sources WHERE course_id=?').run(lesson.id);
                    this.db.prepare('DELETE FROM course_questions WHERE course_id=?').run(lesson.id);
                    for (const [position, question] of lesson.questionPlan.questions.entries()) {
                        this.db.prepare('INSERT INTO course_questions(course_id,question_id,position,type,prompt,options_json,answer_json,explanation,criterion_json,capability_json,max_points) VALUES(?,?,?,?,?,?,?,?,?,?,1)').run(lesson.id, question.id, position + 1, question.type, question.question, json(question.options), json(question.answer), question.analysis, json({ planned: question }), json({ target: lesson.questionPlan.target }));
                        let found = false;
                        for (const page of this.db.prepare('SELECT pages.page_id,files.* FROM course_chapters JOIN chapter_pages USING(chapter_id,book_id) JOIN pages USING(page_id,book_id) JOIN files ON files.file_id=pages.markdown_file_id WHERE course_id=?').all(lesson.id)) {
                            const bytes = materialBytes(this.workspace, String(page.relative_path)), offset = bytes.indexOf(Buffer.from(question.sourceQuote));
                            if (offset < 0)
                                continue;
                            this.db.prepare('INSERT INTO question_sources VALUES(?,?,?,?,?,?,?)').run(lesson.id, question.id, page.page_id, offset, offset + Buffer.byteLength(question.sourceQuote), page.sha256, bytes.length);
                            found = true;
                        }
                        if (!found)
                            throw new Error('A question must quote its selected textbook pages.');
                    }
                }
                else if (lesson.questionPlan && json(lesson.questionPlan.questions) !== json(this.lesson(lesson.id)?.questionPlan?.questions))
                    throw new Error('The submitted question plan is frozen.');
                const state = prior.published_at ? 'published' : lesson.status === 'generating' ? 'generating' : lesson.status === 'ready' ? 'review' : lesson.status === 'failed' ? 'failed' : 'draft';
                this.db.prepare('UPDATE courses SET lesson_json=?,title=?,server_url=?,external_learner_key=?,external_job_id=?,classroom_id=?,state=?,error=?,row_revision=row_revision+1 WHERE course_id=?').run(json(stored), lesson.title, lesson.base, lesson.learnerKey ?? prior.external_learner_key ?? null, lesson.jobId ?? null, lesson.classroomId ?? null, state, lesson.error ?? null, lesson.id);
            }
            return;
        }
        if (path.startsWith('.study/blocks/')) {
            const block = blockSchema.parse(raw), course = this.db.prepare('SELECT * FROM courses WHERE course_id=?').get(block.id);
            if (!course)
                throw new Error('A course block requires an admitted course.');
            const { questions, responses, assessments, ...metadata } = block;
            for (const question of questions) {
                if (!question.openmaic?.snapshot)
                    throw new Error('A course question requires its original classroom snapshot.');
                const snapshot = officialQuestionSchema.parse(question.openmaic.snapshot);
                const planned = this.db.prepare('SELECT question_id,capability_json FROM course_questions WHERE course_id=? AND prompt=? AND type=?').all(block.id, snapshot.question, snapshot.type);
                const row = planned.find(row => { const plan = courseQuestionPlanSchema.shape.questions.element.parse(object(this.db.prepare('SELECT criterion_json FROM course_questions WHERE course_id=? AND question_id=?').get(block.id, row.question_id).criterion_json).planned); return json(plan.answer) === json(snapshot.answer) && json(plan.options) === json(snapshot.options ?? []) && plan.analysis === (snapshot.analysis ?? ''); });
                if (!row)
                    throw new Error('Generated classroom changed a planned question.');
                const current = object(row.capability_json);
                if (json(current.academic) !== json(question))
                    this.db.prepare('UPDATE course_questions SET capability_json=?,scene_id=?,external_question_id=?,external_snapshot_json=? WHERE course_id=? AND question_id=?').run(json({ ...current, academic: question }), question.openmaic.sceneId, question.openmaic.questionId, json(question.openmaic), block.id, row.question_id);
            }
            this.db.prepare('UPDATE courses SET block_json=? WHERE course_id=?').run(json(metadata), block.id);
            for (const response of responses)
                this.saveResponse(block.id, response);
            for (const assessment of assessments)
                this.saveAssessment(assessment);
            return;
        }
        if (path.startsWith('.study/activity-context/')) {
            this.db.prepare('INSERT INTO storage_metadata VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(path, json(raw));
            return;
        }
        throw new Error('This path is not a Student entity.');
    }
    saveResponse(courseId, response) {
        const saved = this.db.prepare('SELECT response_json FROM responses WHERE response_id=?').get(response.id);
        if (saved) {
            if (String(saved.response_json) !== json(response))
                throw new Error('Original answer cannot change.');
            return;
        }
        if (response.source?.kind !== 'openmaic')
            throw new Error('Course answers require an original classroom submission.');
        const source = response.source;
        const sessionId = hash(json([courseId, source.attemptId]));
        const event = this.db.prepare('SELECT attempt_id FROM source_records WHERE session_id=? AND record_id=?').get(sessionId, source.submission.id);
        if (!event?.attempt_id)
            throw new Error('The original submission has no verified study context.');
        const question = this.db.prepare('SELECT question_id FROM course_questions WHERE course_id=? AND scene_id=? AND external_question_id=?').get(courseId, source.sceneId, source.questionId);
        if (!question)
            throw new Error('Unknown course question.');
        const count = this.db.prepare('SELECT count(*) AS count FROM responses WHERE attempt_id=? AND question_id=?').get(event.attempt_id, question.question_id);
        this.db.prepare('INSERT INTO responses(response_id,attempt_id,course_id,question_id,submission_no,source_session_id,source_record_id,raw_answer_json,assistance,answer_date_json,received_at,response_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(response.id, event.attempt_id, courseId, question.question_id, Number(count.count) + 1, sessionId, source.submission.id, json(source.submittedAnswer), response.assistance, json(response.answerDate), Date.now(), json(response));
    }
    saveAssessment(assessment) {
        const previous = this.db.prepare('SELECT * FROM assessments WHERE response_id=? ORDER BY revision DESC LIMIT 1').get(assessment.responseId);
        if (previous?.assessment_json === json(assessment))
            return;
        const response = this.db.prepare('SELECT * FROM responses WHERE response_id=?').get(assessment.responseId);
        if (!response)
            throw new Error('Save the original answer before its assessment.');
        const receipt = assessment.contentReviewId ? this.db.prepare('SELECT * FROM review_receipts WHERE receipt_id=?').get(assessment.contentReviewId) : undefined;
        const accepted = receipt?.status === 'passed' && assessment.result !== 'unassessed';
        const maximum = Number(this.db.prepare('SELECT max_points FROM course_questions WHERE course_id=? AND question_id=?').get(response.course_id, response.question_id).max_points);
        const revision = Number(previous?.revision ?? 0) + 1;
        this.db.prepare('INSERT INTO assessments(response_id,revision,request_key,source_session_id,official_record_id,input_hash,result,earned_points,state,feedback,receipt_id,created_at,assessment_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(assessment.responseId, revision, hash(json([revision, assessment])), response.source_session_id, assessment.official?.recordId ?? null, receipt?.input_hash ?? hash(json(assessment)), assessment.result, accepted ? assessment.result === 'correct' ? maximum : assessment.result === 'partial' ? assessment.official?.result?.earned ?? 0 : 0 : null, accepted ? 'accepted' : 'pending', assessment.feedback, receipt?.receipt_id ?? null, Date.now(), json(assessment));
    }
}
//# sourceMappingURL=documents.js.map