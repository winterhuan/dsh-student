---
description: "Learn from confirmed textbooks through interactive courses, Host-owned SQLite records and reviewed feedback."
kind: "package-bundle"
---

# @winterhuan/dsh-student

English | [中文](README.zh.md)

## Summary

Choose a confirmed textbook chapter or unit in the knowledge library, create an interactive course, continue its classroom from the learning sidebar, and save answers. The Host owns courses, reviews and learning records; the model authors teaching drafts. Original textbook images, Markdown and media remain files; core records use SQLite. The course flow requires no daily plan or parent verification queue.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

-----

<a id="use-this-package"></a>
## Use this package

Install the prebuilt release through the [plugin market](https://winterhuan.github.io/dsh-creative/index.json), or use this pinned Git source with DSH `0.2.2-rc.5`:

```sh
dsh plugin --profile market add 'git+https://github.com/winterhuan/dsh-student.git#v0.2.16&path:/packages/winterhuan/student'
```

Replace `market` with the name of your existing DSH profile.

Open a Student session in the learner workspace and browse textbooks from the Knowledge library panel. Generate interactive course on a chapter or unit creates a separate native session; the learning sidebar shows saved requests, generation progress and classrooms. Profile and textbook controls are under Manage textbooks. Sessions in one workspace share one learner record.

Domain Skills and tools remain scoped to Smart learning. Existing conversations keep their mode; Session state and project files are not migrated.

Install the built package into a DSH `0.2.2-rc.5` profile, open a dedicated learning workspace and invoke `/study`.

```sh
dsh plugin --profile student add ./packages/winterhuan/student
```

The profile must already provide Skills, tools, a Session filesystem and sandbox policy. A web profile also supplies chat, image attachments and the Learning desk sidebar. The bundle adds the `student` Host row and the `preset-student` mode row and does not install any creative package. Restart the profile after installing or rebuilding.

DSH `0.2.2-rc.5` Headless does not select the Web preset roster. For a non-Web profile, disable `preset-student` and load the installed Student Agent entry before creating an Agent, using this profile patch:

```yaml
- id: preset-student
  disabled: true
- insert:
    - id: student-headless-capabilities
      name: '@winterhuan/dsh-student/agent'
```

The profile must provide the same native tools and filesystem services. Installation already enables the existing `fs-observation-policy` row; keep one instance. Loading the Student entry after `agent/created` cannot capture ordinary input ownership for that Agent. Restart the profile, create a new Agent, then invoke `/study`.

### Import photographed textbooks

In the **Learning knowledge base**, select **Manage textbooks** to import photos and proofread Markdown with cropped illustrations. Original photos are retained, and existing corrections and new parsing candidates are separate revisions. Review and build / rebuild knowledge parses pending pages, reviews text, generates candidates, and reviews and publishes knowledge. Failures retain candidates and records. Complete-book confirmation requires the expected page count, contiguous positions and confirmed proofreading. Exclude accidental duplicates. Explicitly link legitimate repeated pages to their original, counting both positions.

Automatic processing is off by default, and the cumulative Jev budget `textbooks.reviewBudgetUsd` defaults to 0; the server requires `TYPESAFE_API_KEY`. The budget accumulates per workspace, retaining reservations for uncertain requests; changing the limit does not clear past costs. Generation costs are separate. `textbooks.autoProcess: true` allows processing once all expected pages are parsed and rebuilding when published sources change; failed jobs do not retry automatically. Requests without a result require the retry action that explicitly warns of another possible charge. Deterministic models have validated this workflow; real Jev recognition quality needs separate validation.

The phone transport is disabled by default. Configure the Student Host with `textbooks: { host: "specific LAN IP", port: 3082, certFile: "absolute certificate path", keyFile: "absolute private key path" }` to serve `/student/textbooks/v1` over HTTPS in the same process. The management UI can keep listening on `127.0.0.1:3082`. Preserve other Student settings. Generate a ten-minute, single-device pairing grant from the authorized learning session; revocable device credentials grant only that workspace's textbook operations. Never give the phone management credentials.

Files live under `.study/textbooks/<book>/pages/<page>/`: `page.json` references `original.*`, immutable `revisions/*.md` and `assets/*.png`. Agents discover imported books through `study_status kind=materials`; pass `id=book ID` to page through Markdown paths. Provider failures and disconnections preserve originals and corrections. Restart scans persisted jobs. Parsing uses the session's selected vision model and may incur provider charges.

After building, run `node packages/winterhuan/student/tests/textbook-native.e2e.mjs` for isolated TLS, pairing, scoped native tool, conflict and revision-preservation acceptance with a deterministic model. The project's Jev workflow retains judgments, source digests and requests for actual transcription and directory review; fixture tests do not establish recognition accuracy.

### Use the integrated knowledge base

The shelf connects lesson reading, knowledge maps and original pages. Search locates lessons and concepts; whole-lesson reading retains images, pronunciation metadata and adjacent-lesson navigation. Catalog relationships in `.study/textbooks/<book>/knowledge.json` require Jev review and current source content; stale or damaged catalogs retain access to original pages. Pages must be confirmed, and admission rechecks the selected scope and actual Markdown.

### Use the learning content sidebar

Generate interactive course saves the request and textbook snapshot before the native tutor authors a teaching draft. The sidebar retains the request even before a course is prepared, including after refresh. Each card shows its state and action: Check progress only polls the original job; Continue preparing runs generation or review. The full classroom opens only after review passes.

After submitting classroom answers, choose Save classroom answers. The Host saves original submissions and the capture checkpoint before reviewing grades. Repeated synchronization resumes without duplicating answers. Returning to the library, finishing playback and successful generation do not establish mastery. Historical courses remain readable; the primary flow offers interactive courses without standalone problem learning or daily plans.

### Open an interactive lesson

Teaching drafts contain introduction, explanation, demonstration, guided practice, independent assessment and summary. The Host reviews the plan before submission, then checks the generated classroom and frozen questions. Rejection retains the record. An unsubmitted plan can be revised and continued; a submitted classroom requires an explicit replacement request from the library. Service interruptions resume the same identity without guessing completed stages.

Student includes the fixed official OpenMAIC 0.4.0 bundle: four tools and four DSH skills for complete classrooms, independent simulation/game/code widgets, slides and teaching cards. The Host uses the official service by default, renews protected account authorization inside 24 hours of expiry, verifies the same learner, and retries safe reads after a confirmed 401 once. Generation submissions are never automatically replayed after a refusal, redirect or unknown result. A generation returns structured job identity promptly; continuing the same activity polls its original job after restart. The Host saves formal records through `study_course`; CLI business commands use the same authorized session. The [24-method source inventory](knowledge/skills/study/openmaic/README.md) retains official sources and distinguishes reusable teaching guidance from website-only workflows; bodies and references load on demand.

The Host bounds each network request, including its body, to `requestTimeoutMs` (30 seconds by default), and each authorization/generation operation to `operationTimeoutMs` (120 seconds). Responses stop at 8 MiB before JSON parsing. Canceling local waiting preserves an accepted job and does not cancel it on the service. Poll addresses and every read redirect must remain on the configured origin; raw errors and response headers never enter tool receipts.

A dedicated installed-Chrome window follows official sign-in and verifies the account before playing a classroom. Challenges retain that same window for parent sign-in; arbitrary system browsers keep their own login state.

Open **Plugins → Built-in plugin configuration → Student → OpenMAIC authorization**, enter the accessCode, OpenMAIC account and password, then select **Save**. The page shows configuration status without returning saved values; blank fields preserve existing values, and closing the page discards unsaved input. After a partial failure, successful fields clear and failed fields remain for retry. The account and password renew login, while the accessCode authorizes course generation; saving only updates DSH credentials and does not immediately log in or generate a course. Use the account that owns existing courses to preserve authorization ownership of learning records.

Installing Student enables the profile's existing DSH Credentials provider, including in headless. Its configured store is preserved, explicit user patches retain precedence, and saved references take precedence over environment fallbacks. Student's `openmaic` Host configuration defaults to the credential references `OPEN_MAIC_USER`, `OPEN_MAIC_PASSWORD` and `OPEN_MAIC_ACCESS_CODE`; resolve their values through the protected provider rather than writing them in plugin configuration. Account authorization and job recovery use private provider grant records. `browserProfileRoot` optionally selects a private persistent Chrome directory; the default is `DSH_HOME/student-openmaic-browser` (or `~/.dsh/student-openmaic-browser`). Browser open/continue checks expiry, and Host disposal closes its owned Chrome context; restarting reuses that profile. The prebuilt package bundles the fixed official Host and its npm dependencies, publishes the unchanged official browser bundle through a client-only Loader entry, and keeps tools and skills scoped to Student. Installation needs no build or installer policy changes; generated `lib/openmaic/source.json` records the fixed source and dependency lock.

Student enables the profile's existing `fs-observation-policy` before native file tools in Web and Headless. Native overwrites require a read and reject changed versions or concurrent creation; re-read and merge before retrying. Observations do not survive Session restart. Shell commands, external editors and multi-file migrations remain outside this single-file guard, so keep backups and report conflicts or partial completion.

DSH reads the project `.env` from the directory where it is launched, with `$DSH_HOME/.env` as a fallback; changing profiles does not load another working directory’s `.env`. For isolated verification, launch from the project directory containing the credentials or save the references through DSH credential settings. Restart the Host after editing `.env`. Keep passwords out of chats and course files.

### Profile and history

The profile preserves learner, term, region, grade and actual user settings. Usable historical questions, answers and assessments keep their existing results without requiring new review receipts. Unknown assistance or answer dates remain unknown without mandatory backfilling. Existing textbook controls, profile forms, knowledge maps and historical practice queries remain available. New courses use the selected library scope without requiring a daily schedule or school progress for every subject.

<a id="use-default-textbooks"></a>
### Default textbooks and knowledge maps

Packaged textbooks and twelve Chinese, mathematics and English knowledge maps remain references; they do not establish school progress. New course admission uses confirmed library Markdown. See [default textbooks](knowledge/skills/study/references/default-textbooks.md) for source and reading details.

<a id="use-the-knowledge-map"></a>

Existing capability projections derive from original answers and effective assessments, retaining scope, assistance and actual dates. Unknown facts do not contribute independent answer days. Generation, content review and playback completion grant no mastery or reward. Chat navigation, model demonstrations and component clicks are not classroom submissions.

-----

<a id="understand-the-implementation"></a>
## Understand the implementation

Ownership and trust boundaries: [Student subsystem](https://github.com/winterhuan/dsh-creative/blob/codex%2Fstudent-openmaic-loop/docs/subsystems/student.md). From the repository root, build with `pnpm --filter @winterhuan/dsh-student build` and test with `pnpm --filter @winterhuan/dsh-student test`.

The Host entry owns validated workspace reads, typed manual saves and configuration. The `./agent` export registers domain Skills and tools inside the `student` preset and inherited native child compositions. The preset supplies a task-specific persona and explicit native tools; it does not change the default mode. Learning uses filesystem, search, web, questions, presentation and platform-specific shell tools without delegation or creative production workflows.

<details>
<summary>Implementation internals — click to expand</summary>

The [profile patch](cordis.patch.yml) loads the [host plugin](src/index.ts). The [knowledge-map loader](src/curriculum.ts) reads and validates the twelve maps in `knowledge/curriculum/` and the exercise bank in `knowledge/curriculum/exercises/`; state files keep goal references only. The [learning reducer](src/learning/update/index.ts) checks curricula, concept links, rewards and review transitions, validates shipped goal references against the map, and derives mastery, weak points and the daily recommendation from answers, paper results and mistake stages; the [state schemas](src/schema.ts) validate model input and durable data and migrate away removed duration fields. New collections default to empty on old profiles without guessing concept links. The sidebar and tools share persisted questions, submitted answers, hint requests, paper results and workspace exercises; live tutoring assessment must match a saved question and learner response. Demonstrations stay in teaching content. Published worksheets freeze each question’s content, goal and historical context; source mistake edits or deletion leave them usable, and replacing content requires a new identity. Confirmed workbook photos retain their original responses and outcomes, without treating receipt time as an answer date. The packaged CLI and on-demand authoring schemas use those source definitions. DSH's normal tool log records calls and results.

The [record service](src/records/service.ts) assigns `$DSH_HOME/student-records/<workspace-hash>/records.sqlite` per canonical workspace, falling back to `~/.dsh/student-records`. SQLite stores learners, terms, textbook pages and chapters, courses, study attempts, original classroom events, answers and assessment revisions in relational tables defined by the [storage schema](../../../docs/storage-v2.md); it commits related records together and rejects concurrent overwrites through version comparison. Each page keeps one confirmed Markdown file, and each repeated study of a course gets its own attempt and results. Materials and media still use workspace files. Learning requires a restricted sandbox; private storage cannot be inside the workspace, additional writable roots or system temporary directories.

[Course operations](src/records/courses.ts) serve native tools, Remote and authenticated CLI calls. Requests persist before model execution; source snapshots, questions, original submissions, assessments and capture positions keep their original identities. Long generation and review calls run outside transactions. Original answers and checkpoints commit together before grades can be accepted; accepted assessments retain the protected review receipt identity. Temporary model failures retry at most once; rejected verdicts are cached by content. Course navigation and generation read local records without verifying other classrooms; synchronization and academic queries still verify original sources. The Host rejects generated questions that differ from the approved list before calling a model. Draft schemas load separately for courses and profiles.

New workspaces start with an empty v2 database; earlier Student databases are refused unchanged and are not migrated. Online SQLite backups include committed WAL content and every registered textbook file with its SHA-256. Restore writes into a new sibling workspace after verifying files and database integrity, so the current workspace is never overwritten.

### Validation and recovery

`study_course action=validate` checks active formal records. `action=backup` returns a workspace backup identity; `action=restore id=backup-identity` restores missing records and reports conflicts without overwriting answers. Native agents use this tool without reading management credentials.

The CLI accepts a Host through `--url` and an authorized native session through `--session`, using the same actions as `study_course`. Operators supply an existing authenticated cookie through `STUDENT_HOST_COOKIE`. HTTP is limited to loopback; remote origins require HTTPS. Without `--url`, `validate` checks legacy workspace JSON only, never active SQLite. The `schema` and `example` commands retain read-only format resources.

To recover an existing confirmed profile and textbooks from trusted workspace files, stop the Student Host and run `node <installed-package>/lib/cli.js import-library --workspace <root>`. The destination v2 database must be empty. The command records the learner, term, textbooks and matching chapter directories in one transaction. It references Markdown and images at their existing paths. Resume the Host and reopen the knowledge library.

Run `pnpm run typecheck` and `pnpm run build` in the submodule, plus `pnpm test` for shared-contract changes. [Business tests](tests/records.spec.ts) cover original-answer retention, duplicate sync, changed grading, changed sources and restore conflicts; [storage tests](tests/record-store.spec.ts) cover transactional rollback and backups. Validate the actual client in a separate DSH profile.

</details>

-----

<a id="further-exploration"></a>
## Further Exploration

- [Study Skill](knowledge/skills/study/SKILL.md) — parent setup and daily tutoring.
- [OpenMAIC teaching and recovery](knowledge/skills/study/references/openmaic.md) — complete classrooms, independent inline teaching and protected authorization.

- [Teaching reference](knowledge/skills/study/references/teaching.md) — subject-specific methods and answer checks.
- [Knowledge map](knowledge/skills/study/references/knowledge-map.md) — shipped knowledge points, mastery states and the consolidation loop.
- [Learning decision](https://github.com/winterhuan/dsh-creative/blob/feat%2Fstudent-native-chat/.agents/notes/implemented/feature/2026-10-05-student-learning.md) — evidence, source and reward boundaries.
- [Default textbook decision](https://github.com/winterhuan/dsh-creative/blob/feat%2Fstudent-native-chat/.agents/notes/implemented/feature/2026-10-10-student-default-textbooks.md) — packaged materials and school-alignment limits.
- [Knowledge map decision](https://github.com/winterhuan/dsh-creative/blob/feat%2Fstudent-native-chat/.agents/notes/implemented/feature/2026-10-12-student-knowledge-map.md) — shipped maps, weak-point rules and the main workbench tab.
- [Overhaul decision](https://github.com/winterhuan/dsh-creative/blob/feat%2Fstudent-native-chat/.agents/notes/implemented/feature/2026-10-30-student-overhaul.md) — no time limits, exercise bank, 1 / 7 / 16 / 35 review and simplified parent/student flow.

<a id="model-experience"></a>
## Model Experience

### Study guidance and records

#### What the model sees

Student exposes `study_course`, `study_status` and `study_review`. Skill bodies, draft schemas, retained source text and teaching methods load on demand. The agent writes drafts; the Host saves formal records. Independent course and assessment review uses a fresh context on the current model route without tutor history or tools. Protected credentials do not enter parameters or learning records.

#### Token effect

For the same native first-turn messages, the fixed-density estimate is 1,404 tokens before and 1,643 after adding `study_course`: +239. Other messages and tools are held constant; this measures the added tool definition, not the complete Web prompt, provider billing or total course cost. The 24 official method bodies remain deferred.

#### KV Cache effect

The plugin uses ordinary DSH Skill and tool history. It does not rewrite previous messages and independent content review uses a separate fresh context that cannot reuse the tutoring history’s KV Cache.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- A single Host and external model/OpenMAIC services are required; offline multi-device editing is unsupported. Review can reject questions changed by generation and cannot prove error-free teaching.
- Earlier Student records are not imported. Correcting a page replaces its Markdown without keeping earlier text; recorded question source spans then no longer match the page. Restore produces a separate workspace rather than merging into the current one.
- Normal sandbox policy restricts filesystem and Shell writes. Owner escalation or another unrestricted session modifying Host files is outside this guarantee. The database is not encrypted storage.
- Original answers come from authorized classroom sources. Missing dates, assistance, images or audio remain unknown. Historical classrooms without a question plan can retain answers without fabricating a new review basis.
- The primary entry generates interactive courses only; historical paper practice and local teaching components remain readable. Unit tests do not establish physical printing, offline mobile sync or teaching effectiveness.
- The installation command retains the existing remote release tag. Local source and builds do not update daily profiles automatically. Release requires isolated acceptance.

<a id="dev-note"></a>
### Dev Note

None.
