# Student SQLite v2 表结构

[English](storage-v2.md) | 中文

## 摘要

Student Host 用 [schema.sql](../packages/winterhuan/student/src/records/schema.sql) 为每个工作区建库：22 张表、两个结果视图、外键和完整性触发器。[约束测试](../tests/storage-v2.spec.ts) 在真实 SQLite 上执行同一份 SQL。Host 只打开空库或 v2 库；更早的 Student 数据库会被拒绝且保持原样，不提供旧记录迁移。[记录一致性提案](../../../.agents/notes/proposed/architecture/2026-12-02-student-record-integrity.zh.md)拥有相关决策。

## 目录

- [建库与验证](#create-and-validate)
- [各表职责](#table-ownership)
- [关系图](#relationships)
- [写入事务](#write-transactions)
- [查询与计分](#queries-and-scoring)
- [备份与恢复](#backup-and-recovery)
- [约束与限制](#enforcement-and-limits)

<a id="create-and-validate"></a>

## 建库与验证

在插件仓库执行。第一条命令验证建库而不写入文件，第二条执行针对性回归测试。Host 打开没有数据库的工作区时执行同一份文件。已有业务对象或结构版本不为零的库会被拒绝。失败后须回滚事务或关闭连接。

```sh
sqlite3 :memory: -cmd '.read packages/winterhuan/student/src/records/schema.sql' 'PRAGMA integrity_check; PRAGMA foreign_key_check;'
pnpm test tests/storage-v2.spec.ts
```

SQLite 须支持 STRICT 表、JSON 函数和条件索引。每个连接都必须在事务前启用 `foreign_keys`、`busy_timeout` 和 `synchronous=FULL`；重新打开库不会自动继承全部连接设置。文件数据库使用 WAL。`user_version=2` 表示结构版本。

ID 是 Host 生成或从手机保留的不透明稳定文本。所有整数 `*_at` 字段使用 Unix 毫秒；`source_created_at` 原样保存服务端时间文本。学期日期采用已校验的 `YYYY-MM-DD`。SHA-256 使用 64 位小写十六进制。JSON 用于有大小限制的外部载荷或完整教学、设置对象，实体关系使用外键。任何表都不保存教材 Markdown 正文或图片字节。

<a id="table-ownership"></a>

## 各表职责

SQL 是字段、默认值、可空性和约束的唯一完整定义。下表说明一行代表什么，以及串联业务的关键字段。每个工作区一份库，`workspace_settings` 记录唯一一名学生；换学期沿用原学生编号，重复学习沿用同一外部账号。

| 表 | 一行含义与主要字段 | 关键关系 |
| --- | --- | --- |
| `learners` | 一名学生：`learner_id`、可选 `display_name`、`created_at`。 | 跨学期不换学生编号。 |
| `terms` | 学生的一个学期：`term_id`、`learner_id`、名称、年级、日期、`settings_json`、`row_revision`。 | 每学期只属于一名学生。 |
| `workspace_settings` | 工作区唯一配置行：`workspace_id`、`learner_id`、`active_term_id`、修订号。 | 当前学期必须属于选定学生。 |
| `files` | 一个存储文件：ID、相对路径、SHA-256、字节数、媒体类型、创建时间。 | 路径唯一。正文校订在原路径更新当前 Markdown 的摘要和字节数；原图与归档文件保持不可变。 |
| `books` | 一本教材：名称、学科、版本、预期页数、目录版本及摘要、记录修订号、归档时间。 | 拥有逻辑页和章节。 |
| `pages` | 手机生成的一个逻辑页 ID：书、页序、印刷页码、原图、排除及重复标记、`markdown_file_id`、`confirmed_at`、记录修订号。 | 每页最多一份已确认 Markdown，校订直接替换正文；刚上传的页可以尚无确认正文。 |
| `textbook_jobs` | 一次解析或目录生成请求：稳定请求键、输入摘要、基础修订号、模型、状态、检查点、错误。 | 解析任务属于页，目录任务属于书。 |
| `page_assets` | 当前的一张配图或裁图：页、顺序、文件、可选裁切坐标。 | 配图关联与确认正文一起替换。 |
| `chapters` | 教材中的稳定章节：书、标题、单元名、顺序、补充材料标记、退役时间。 | 重建目录保留可确认的编号；拆分、合并创建新编号。 |
| `chapter_pages` | 当前章节目录中的一页，含阅读顺序。 | 章和页必须同书；沿用现行一页归一章的目录约定。 |
| `review_receipts` | 一次不可变复核：类型、输入摘要、规则版本、模型、结论、时间。 | 课程和评价引用完整凭证。 |
| `courses` | 一次受理请求及课程：请求身份、发起学期及会话、选课范围、完整生成输入、状态、复核引用、外部任务与课堂身份、冻结课堂快照、外部任务检查点（`job_json`）和题目采集（`capture_key`、`capture_json`）。 | 输入包含生成时的档案和设置；发布后的教学内容不可变。任务和采集状态随数据库备份。 |
| `course_chapters` | 课程选中的一章，保留当时的标题、单元、目录版本和顺序。 | 章节与课程多对多。 |
| `course_questions` | 从计划到发布的一道题：题面、选项、答案、解析、判据、能力、分值、外部场景及题目绑定。 | 主键 `(course_id, question_id)`；封存前编写，发布前补外部绑定。 |
| `question_sources` | 生成题目时的来源范围：页 ID、UTF-8 `[start_byte, end_byte)` 字节范围，以及该页 Markdown 的 `source_sha256` 和 `source_byte_length`。 | 课程页面由所选章节推出；只有当前 Markdown 与记录摘要一致时才读取该范围。 |
| `study_attempts` | 一次课程学习：学生、学期、课程、启动键、状态、开始及完成时间、进度、修订号。 | 同一学生可以多次学习同一课程；继续当前学习复用原行，重新开始新增一行。`starting` 不产生学习结果。 |
| `source_sessions` | 一个外部运行会话：课程、学生、外部账号键及会话 ID、类型、采集位置。 | 多次学习可以复用同一账号和会话。回答关联具体学习记录，会话保存用于去重的事件流。 |
| `source_records` | 一个不可变外部事件：会话、事件 ID、序号、阶段、场景、完整载荷、摘要和时间。 | 无法关联正式题目或回答时照样保存。 |
| `responses` | 原始事件中对一道题的回答：学习、课程、题目、提交顺序、原回答、帮助程度、实际作答日期事实。 | 一事件可含多题答案；按会话、事件、题目去重。 |
| `assessments` | 一版只追加的评价：回答、官方事件、输入摘要、结果、分数、复核状态及凭证、反馈。 | 最新版本生效；最新版本已接受才计分。 |
| `record_revisions` | 现有客户端读取的一份文档投影的修订号。 | 带版本比较的写入拒绝过期编辑。 |
| `storage_metadata` | 工作区级键值存储信息。 | 无实体关系。 |

<a id="relationships"></a>

## 关系图

图中包含全部表。实线和虚线用于区分标识关系与可选、引用关系，不表示 SQLite 是否执行外键检查；具体组合外键以 SQL 为准。

```mermaid
erDiagram
    learners ||--o{ terms : owns
    learners ||--o| workspace_settings : selected
    terms ||--o| workspace_settings : active_term
    books ||--o{ pages : contains
    files ||--o{ pages : original_image
    pages |o..o{ pages : duplicate_of
    files |o..o| pages : current_markdown
    books ||--o{ textbook_jobs : jobs
    pages |o..o{ textbook_jobs : parse_target
    pages ||--o{ page_assets : illustrations
    files ||--o{ page_assets : image_file
    books ||--o{ chapters : directory
    chapters ||--o{ chapter_pages : current_membership
    pages ||--o| chapter_pages : current_chapter
    terms ||--o{ courses : requested_in
    review_receipts |o..o{ courses : plan_and_content_review
    courses ||--o{ course_chapters : selected_chapters
    chapters ||--o{ course_chapters : related_courses
    courses ||--o{ course_questions : questions
    course_questions ||--o{ question_sources : evidence
    pages ||--o{ question_sources : source_span
    learners ||--o{ study_attempts : studies
    terms ||--o{ study_attempts : during
    courses ||--o{ study_attempts : learned
    courses ||--o{ source_sessions : external_sessions
    learners ||--o{ source_sessions : source_owner
    source_sessions ||--o{ source_records : original_events
    source_sessions ||--o{ responses : source_stream
    study_attempts ||--o{ responses : original_answers
    course_questions ||--o{ responses : answered
    source_records ||--o{ responses : submission_event
    responses ||--o{ assessments : revisions
    source_records |o..o{ assessments : official_review
    review_receipts |o..o{ assessments : independent_review
```

<a id="write-transactions"></a>

## 写入事务

每项操作使用 `BEGIN IMMEDIATE`，任一约束失败都回滚整个事务；单条 SQL 失败不会自动撤销前面的语句。网络和模型调用放在写事务之外。重试时按稳定请求或事件键查找，并比较原载荷和摘要；只有内容一致才返回原身份。禁止使用 `INSERT OR REPLACE`。

1. **上传：** 验证设备与工作区、解码并校验图片，先可靠写入文件，再一起登记 `files` 和 `pages`。同一页 ID 换成其他原图即冲突。同一原图文件可供多个页 ID 引用。提交完成才确认上传。
2. **解析、校对：** 调模型前保存 `textbook_jobs`。未确认的输出放临时文件，当前确认正文继续保留。确认时比对 `row_revision` 与编辑开始时的值，在原路径替换 Markdown，并一起提交摘要、字节数、`confirmed_at`、当前 `page_assets` 和递增的记录修订号。更新零行表示冲突，回滚替换并要求编辑方重新读取。文件替换与数据库提交核对完成前保留临时恢复副本和任务检查点，完成后删除临时副本，不建立教材历史版本。计费或结果不确定的任务不能自动重试。
3. **目录：** 校验页面覆盖、阅读顺序和当前确认正文，在一个事务更新章节关系和书的目录版本及摘要。被替换的章节编号退役后保留，不能复用。采集阶段允许页序冲突；发布目录前必须明确顺序。
4. **受理课程：** 插入 `admitted` 课程，记录所选章节和生成时学期设置，再改为 `state='draft'` 后提交。整单元按用户所选目录版本展开为具体章节。教材字节通过 `files` 读取，不复制进 `generation_input_json`。课程页面由所选章节在当前目录中推出；每个题目来源记录该页 Markdown 的摘要与字节数，来源已变化时封存会被拒绝。教材校订不改变已发布题目和学习结果，来源页打开当前正文；摘要变化后停用旧位置高亮，因为旧正文不再保留。
5. **生成、发布：** 保存完整教学输入、计划题目和来源范围。Host 读取真实文件并计算规范化语义输入摘要，复核计划、保存凭证，在外部提交前原子封存课程。取得任务 ID 后立即保存；外部提交结果不明时记为 `uncertain` 并核对原任务。保存生成课堂快照、比对已审题目、绑定外部 ID、复核实际内容，最后发布。修改课程应创建新请求和课程 ID。
6. **开始、继续、重学：** 打开浏览器前保存 `starting` 记录和稳定启动键。确认课堂打开后设置 `started_at` 和 `active`。崩溃后重试沿用同一行和启动键。继续当前学习沿用原记录；再次学习同一课程时使用新的 `attempt_id` 和 `launch_key`。学生、课程、外部账号和会话均可保持不变。启动键只用于同一次开始请求的重试去重，不限制重复学习。
7. **采集作答：** 核对外部服务、课堂和账号身份。在一个事务保存全部原始事件、可确认的回答、官方改判对应的待评版本，以及各会话的检查点。按提交时选中的 `attempt_id` 关联每个提交事件，其中所有回答归入同一次学习。一个会话可以跨多次学习，一个提交事件只归一次学习，不能复制进重学记录。迟到事件沿用原学习记录，不能归入最近打开的一次学习。无法关联的事件保留在 `source_records`；推进检查点不代表每个事件都已转成回答。未知或含糊的题目、提交顺序不能靠猜测转成学习证据。
8. **评价：** 在事务外复核，预期前一版本和来源输入仍匹配时才追加已接受或拒绝的版本。提交复核开始时确定的下一版本号，不能在异步复核后重新读取 `max+1`。最新待评版本会立即使旧成绩退出视图；对较旧官方事件的迟到改判会被拒绝。所有原回答和历史评价均保留。

<a id="queries-and-scoring"></a>

## 查询与计分

`submission_no` 表示一次学习内某道题已确认的提交顺序，必须根据可证实的原始顺序分配，不能使用网络到达顺序；无法确定时只保留原始事件，不建立带顺序的正式回答。`attempt_question_results` 取最大提交号和该回答的最大评价版本。多次提交在题目结果中只计一次；最新回答未复核就显示 `pending`，不会退回旧的正确回答。

`study_results` 提供题数、提交数、正确、错误、部分正确、待评、未作答数量，以及已接受得分和总分。得分合计为空表示没有可用的已审分数。存在待评或未作答时，已有得分只是阶段汇总。是否完成取自明确的学习状态；分数或内容复核凭证都不会自动完成学习或证明掌握。帮助程度和实际作答日期缺少独立证据时继续保持未知。

以下查询使用参数，调用方通过数据库驱动绑定 `:chapter_id`、`:learner_id` 或 `:attempt_id`。

```sql
SELECT course.course_id, course.title, course.state
FROM course_chapters AS selected
JOIN courses AS course USING (course_id)
WHERE selected.chapter_id = :chapter_id
ORDER BY course.created_at DESC;

SELECT study.attempt_id, term.label, course.title, study.state, result.*
FROM study_attempts AS study
JOIN terms AS term USING (term_id)
JOIN courses AS course USING (course_id)
LEFT JOIN study_results AS result USING (attempt_id)
WHERE study.learner_id = :learner_id AND study.started_at IS NOT NULL
ORDER BY study.started_at DESC;

SELECT question.prompt, response.raw_answer_json, result.result,
       result.earned_points, result.max_points, result.submission_count
FROM attempt_question_results AS result
JOIN course_questions AS question USING (course_id, question_id)
LEFT JOIN responses AS response USING (response_id)
WHERE result.attempt_id = :attempt_id
ORDER BY question.position;
```

<a id="backup-and-recovery"></a>

## 备份与恢复

Student 从空的 v2 数据库开始。更早的 Student 数据库会被拒绝且保持原样。操作者可将工作区内[可信的档案与课本](../packages/winterhuan/student/README.zh.md)导入空的 v2 数据库。 当前数据库读取器将旧练习单、计划、集合和历史备份留在工作区，供离线检查。

一份备份包含一致的 SQLite 备份，以及按原相对路径保存的全部登记文件。在停写窗口取得数据库快照、枚举所引用文件、校验字节数和摘要并复制，最后发布备份清单。恢复会把备份复制到新的同级工作区，校验全部文件摘要并运行 `integrity_check`、`foreign_key_check`；当前工作区及其较新的回答不会被覆盖。账号凭据另外重新授权；复核凭证、原始事件历史和回答所属学习记录随数据库一起恢复。

本结构保留已登记文件和证据行，只有当前教材 Markdown 的内容允许替换。清理仅针对排除在途写入与未完成恢复后的临时或未登记文件。SQL 事务不能让文件系统写入具有原子性；新文件必须在提交引用前可靠落盘。正文校订需要前述临时恢复副本和任务检查点，确保中断的替换在恢复读取前完成或回滚。

<a id="enforcement-and-limits"></a>

## 约束与限制

**SQLite 强制：** 必填外键和同归属引用，请求、事件、回答去重，每页一份确认 Markdown，封存教学及来源摘要，不可变原始事件和回答，只追加评价及凭证，分数上限，正式回答与已提交事件的原值一致，检查点不得跨过未存事件，一个提交事件只归一次学习，以及按学习次数分别汇总、排除旧评价和待评成绩的视图。同一学生学习同一课程的次数不限。

**Host 必须实现：** 登录与设备归属，文件解码、摘要计算、路径及符号链接保护和可靠落盘，JSON 领域校验及大小限制，根据真实规范化输入和当前规则计算凭证摘要，生成题目的语义一致性核验，保留提交时选中的学习记录并确定原始提交顺序，带版本比较的更新和失败回滚，独立的完成证据，一致备份。名为 `passed` 的行本身不能证明真实性；数据库只允许受保护的 Host 写入。

沿用当前一页归一章的目录约定。同一实体页包含两篇可独立选择的课文，需要另行改造按正文范围划分的目录，不能只在这里悄悄改变现有目录读取行为。多次打开课堂时保存提交上下文仍须接入 Host 并验证真实服务。Host 测试已在此结构上覆盖教材校订、课程受理、重复学习、作答同步和改判；真实课堂播放和手机同步仍须在运行中的 DSH 客户端验证。

## 延伸阅读

- [学习知识库](knowledge-library.zh.md)
- [英文学习术语](../GLOSSARY.md) · [中文学习术语](../GLOSSARY.zh.md)

## 开发备注

`StudentRecordStore` 为新工作区加载这份 SQL，并把各表投影回现有客户端读取的文档路径。构建时复制到 `lib/schema.sql` 供安装包使用。
