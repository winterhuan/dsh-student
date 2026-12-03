import { z } from 'zod';
import type { StudyFiles } from '../files/read.ts';
import type { CourseReviewResult, CourseReviewInput } from '../openmaic/review.ts';
import type { OpenmaicFeedbackRead } from '../openmaic/feedback.ts';
/** Observed versions prevent stale operations from replacing newer entities. */
export interface RecordChange {
    path: string;
    body: string;
    expected: string | null;
}
interface Row {
    path: string;
    body: string;
    revision: number;
}
/** One local study and its current scoring summary. */
export interface StudyResult {
    attempt_id: string;
    course_id: string;
    state: string;
    started_at: number | null;
    correct_count: number | null;
    question_count: number | null;
    pending_count: number | null;
    submission_count: number | null;
    earned_points: number | null;
    max_points: number | null;
}
/** Original answers and every assessment revision for one learning attempt. */
export interface StudyDetail {
    attempt: StudyResult;
    answers: {
        responseId: string;
        question: string;
        rawAnswer: string | string[];
        assessments: {
            revision: number;
            result: string;
            state: string;
            feedback: string;
        }[];
    }[];
}
/** Fresh v2 database; prior versions are rejected without changing their records. */
export declare class StudentRecordStore {
    readonly path: string;
    readonly workspace: string;
    private readonly db;
    private readonly documents;
    constructor(path: string, workspace?: string);
    close(): void;
    verifyIntegrity(): void;
    get initialized(): boolean;
    /** Reuse the learner's existing school term when returning to it. */
    term(learnerId: string, schoolYear: string, term: string): string | undefined;
    /** Read original submissions across every study for synchronization. */
    courseHistory(id: string): {
        kind: "block";
        id: import("../files/schema.ts").BlockId;
        subject: "chinese" | "math" | "english";
        mode: "review" | "foundation" | "diagnose" | "school" | "explore";
        startedAt: number;
        context: {
            profile?: {
                region: string;
                grade: number;
                term: "first" | "second";
                schoolYear: string;
                schoolSystem: "five-four" | "six-three";
                nickname: string;
                schoolAlias: string;
                parentConfirmation: string;
            } | undefined;
            pendingProfile?: string | undefined;
            scope?: {
                grade: number;
                term: "first" | "second";
                units?: string[] | undefined;
                objectiveIds?: string[] | undefined;
            } | undefined;
            material?: {
                id: string;
                subject: "chinese" | "math" | "english";
                scope: {
                    region: string;
                    grade: number;
                    term: "first" | "second";
                    schoolYear: string;
                    schoolSystem: "five-four" | "six-three";
                };
                title: string;
                publisher: string;
                edition: string;
                editionStatus: "unconfirmed" | "identified";
                kind: "official-textbook" | "school-material" | "reference" | "generated";
                locator: string;
                evidence: string;
            } | undefined;
        };
        questions: {
            id: string;
            objectiveId: string | {
                kind: "pending";
                reason: string;
            };
            source: {
                kind: "authored";
                description: string;
            } | {
                kind: "exercise";
                exerciseId: string;
                description: string;
            } | {
                kind: "mistake";
                mistakeId: string;
                description: string;
            } | {
                kind: "legacy";
                sourcePath: string;
                row: string;
            };
            topic: string;
            prompt: string;
            answer: string;
            explanation: string;
            answerEvidence: string;
            capability?: {
                goalId: string;
                familyId: string;
                scope: {
                    id: string;
                    description: string;
                    modality: "written" | "oral" | "listening" | "audiovisual" | "performed";
                    numberMax?: number | undefined;
                    vocabulary?: string[] | undefined;
                };
            } | undefined;
            mistakeId?: string | undefined;
            openmaic?: {
                bindingId: string;
                sceneId: string;
                questionId: string;
                snapshot: z.core.util.JSONType;
                snapshotHash: string;
                revision: {
                    kind: "manifest";
                    stageRev: number;
                    sceneRev: number;
                } | {
                    kind: "unavailable";
                };
            } | undefined;
            basisStatus?: "legacy-pending" | undefined;
            legacyRecord?: z.core.util.JSONType | undefined;
            choices?: string[] | undefined;
            steps?: string[] | undefined;
            figure?: {
                kind: "bar-model";
                bars: {
                    name: string;
                    segments: {
                        label: string;
                        units: number;
                        style?: "solid" | "dashed" | undefined;
                    }[];
                    total?: string | undefined;
                }[];
            } | {
                kind: "money";
                items: ("1分" | "2分" | "5分" | "1角" | "2角" | "5角" | "1元" | "5元" | "10元" | "20元" | "50元" | "100元" | {
                    denomination: "1分" | "2分" | "5分" | "1角" | "2角" | "5角" | "1元" | "5元" | "10元" | "20元" | "50元" | "100元";
                    count: number;
                })[];
            } | {
                kind: "place-value";
                tens: number;
                ones: number;
                crossTens: number;
                crossOnes: number;
                regroup: "yes" | "no";
            } | {
                kind: "hundred-chart";
                hidden?: number[] | undefined;
                window?: {
                    center: number;
                } | undefined;
            } | {
                kind: "number-line";
                from: number;
                to: number;
                step: number;
                marks?: {
                    value: number;
                    label?: string | undefined;
                }[] | undefined;
                jumps?: {
                    from: number;
                    to: number;
                    label?: string | undefined;
                }[] | undefined;
            } | {
                kind: "clock";
                clocks: {
                    hour: number;
                    minute: number;
                }[];
            } | {
                kind: "sticks";
                bundles: number;
                singles: number;
                crossBundles?: number | undefined;
                crossSingles?: number | undefined;
            } | {
                kind: "vertical";
                count: number;
            } | {
                kind: "shapes";
                rows: {
                    name: string;
                    shape: "circle" | "square" | "triangle";
                    count: number;
                    blank: number;
                }[];
            } | {
                kind: "overlap";
                left: string;
                right: string;
                leftOnly: string;
                both: string;
                rightOnly: string;
                total?: string | undefined;
            } | {
                kind: "split";
                parts: {
                    top: string;
                    left: string;
                    right: string;
                }[];
            } | {
                kind: "sequence";
                items: {
                    shape: "circle" | "square" | "triangle" | "star";
                    count: number;
                }[];
                blank?: number | undefined;
            } | {
                kind: "wall";
                rows: string[][];
            } | {
                kind: "grid";
                rows: {
                    cells: string[];
                    name?: string | undefined;
                }[];
                columns?: string[] | undefined;
            } | {
                kind: "dot-array";
                rows: number;
                columns: number;
                total?: string | undefined;
            } | {
                kind: "plane";
                items: {
                    shape: "circle" | "square" | "triangle" | "rectangle" | "quadrilateral" | "curved";
                    count: number;
                }[];
                mark: "yes" | "no";
            } | {
                kind: "solid";
                items: {
                    shape: "cube" | "cuboid" | "cylinder" | "sphere";
                    count: number;
                }[];
                mark: "yes" | "no";
            } | {
                kind: "counter";
                hundreds: number;
                tens: number;
                ones: number;
            } | {
                kind: "measure";
                bars: {
                    name: string;
                    length: number;
                    style?: "curved" | "straight" | undefined;
                }[];
                ruler: "yes" | "no";
            } | {
                kind: "compass";
                blank: "yes" | "no";
            } | {
                kind: "balance";
                left: string;
                right: string;
                tilt: "left" | "right" | "level";
            } | {
                kind: "writing";
                style: "tianzige" | "fourline";
                count?: number | undefined;
                example?: string | undefined;
            } | {
                kind: "sketch";
                height: number;
                elements: ({
                    draw: "line";
                    from: {
                        x: number;
                        y: number;
                    };
                    to: {
                        x: number;
                        y: number;
                    };
                } | {
                    draw: "polyline";
                    points: {
                        x: number;
                        y: number;
                    }[];
                    closed?: "yes" | "no" | undefined;
                } | {
                    draw: "rect";
                    x: number;
                    y: number;
                    width: number;
                    height: number;
                } | {
                    draw: "circle";
                    x: number;
                    y: number;
                    radius: number;
                } | {
                    draw: "text";
                    x: number;
                    y: number;
                    label: string;
                    align?: "left" | "center" | undefined;
                } | {
                    draw: "arrow";
                    from: {
                        x: number;
                        y: number;
                    };
                    to: {
                        x: number;
                        y: number;
                    };
                })[];
            } | undefined;
            phase?: "demo" | "try" | "vary" | "guide" | undefined;
            variant?: "reasoning" | "numeric" | "context" | undefined;
            space?: "none" | "line" | "lines" | "box" | undefined;
        }[];
        responses: {
            id: import("../files/schema.ts").ResponseId;
            questionId: string;
            rawResponse: string;
            assistance: "unknown" | "independent" | "hint" | "worked-example";
            source: {
                kind: "openmaic";
                bindingId: string;
                attemptId: string;
                sceneId: string;
                questionId: string;
                submission: {
                    id: string;
                    seq: number;
                    createdAt: string;
                };
                submittedAnswer: string | string[];
            } | {
                kind: "unknown";
            } | {
                kind: "native";
                sessionId: string;
                messageId: string;
                inputVersion: string;
                receiptAt?: number | undefined;
                attachments?: string[] | undefined;
            } | {
                kind: "paper";
                imagePaths: string[];
                parentConfirmation: string;
            } | {
                kind: "manual";
                entry: "current" | "historical";
                parentConfirmation: string;
            } | {
                kind: "legacy";
                sourcePath: string;
                row: string;
            };
            response?: string | undefined;
            legacyRecord?: z.core.util.JSONType | undefined;
            assistanceConfirmation?: string | undefined;
            answerDateConfirmation?: string | undefined;
            answerDate?: {
                kind: "unknown";
            } | {
                kind: "day";
                day: string;
                parentConfirmation: string;
            } | {
                kind: "instant";
                at: number;
                basis: "native-input" | "current-manual";
                sourceVersion: string;
            } | undefined;
        }[];
        hints: {
            questionId: string;
            level: number;
            at: number;
            responseId?: import("../files/schema.ts").ResponseId | undefined;
        }[];
        assessments: {
            id: string;
            responseId: import("../files/schema.ts").ResponseId;
            result: "correct" | "partial" | "incorrect" | "unassessed" | "stuck";
            assistance: "unknown" | "independent" | "hint" | "worked-example";
            feedback: string;
            answerEvidence: string;
            assessedAt: number;
            contentReviewId?: string | undefined;
            correctedAt?: number | undefined;
            criteria?: ("method" | "basic" | "variation")[] | undefined;
            criterionCorrection?: {
                sessionId: string;
                messageId: string;
                inputVersion: string;
                rawResponse: string;
            } | undefined;
            userConfirmation?: string | undefined;
            errorType?: "pattern" | "listening" | "carry-borrow" | "place-value" | "operation-choice" | "calculation" | "unit-quantity" | "reading-task" | "geometry-feature" | "money-measure" | "reasoning-incomplete" | "pinyin-tone" | "character-form" | "character-usage" | "word-meaning" | "reading-evidence" | "order" | "expression-incomplete" | "punctuation" | "spelling" | "word-form" | "sentence-pattern" | "usage-context" | "spoken-response" | "writing-complete" | undefined;
            official?: {
                recordId: string;
                seq: number;
                createdAt: string;
                result: {
                    [x: string]: import("../types.ts").StudentJsonValue;
                    questionId: string;
                    correct: boolean | null;
                    status: "correct" | "incorrect";
                    earned: number;
                    aiComment?: string | undefined;
                } | null;
            } | undefined;
            officialHistory?: {
                recordId: string;
                seq: number;
                createdAt: string;
                result: {
                    [x: string]: import("../types.ts").StudentJsonValue;
                    questionId: string;
                    correct: boolean | null;
                    status: "correct" | "incorrect";
                    earned: number;
                    aiComment?: string | undefined;
                } | null;
            }[] | undefined;
            grading?: "conflict" | "pending" | "aligned" | "equivalent" | undefined;
        }[];
        format: 2;
        termId: import("../files/schema.ts").TermId;
        courseSessionId?: string | undefined;
        intensity?: "light" | "standard" | "deep" | undefined;
        endedAt?: number | undefined;
        pausedAt?: number | undefined;
        spentMs?: number | undefined;
        reflection?: string | undefined;
        plan?: {
            day: string;
            taskId: string;
        } | undefined;
        currentQuestionId?: string | undefined;
        currentResponseId?: import("../files/schema.ts").ResponseId | undefined;
        rounds?: {
            id: string;
            kind: "check" | "review";
            startedAt: number;
            members: {
                goalId: string;
                familyId: string;
                scope: {
                    id: string;
                    description: string;
                    modality: "written" | "oral" | "listening" | "audiovisual" | "performed";
                    numberMax?: number | undefined;
                    vocabulary?: string[] | undefined;
                };
                mistakeId?: string | undefined;
            }[];
            enteredFamilyIds: string[];
            presentedQuestionIds: string[];
            familyEntries?: {
                familyId: string;
                at: number;
            }[] | undefined;
            endedAt?: number | undefined;
            endReason?: "complete" | "budget-exhausted" | "stopped" | undefined;
            moreReview?: {
                afterRoundId: string;
                request: string;
            } | undefined;
        }[] | undefined;
        answerReveals?: {
            questionId: string;
            at: number;
        }[] | undefined;
        stuckSignals?: {
            questionId: string;
            at: number;
        }[] | undefined;
        pendingLegacy?: {
            sourcePath: string;
            row: string;
            fields: string[];
            reason: string;
        }[] | undefined;
        pendingOpenmaic?: {
            binding: {
                bindingId: string;
                learnerId: string;
                termId: string;
                blockId: string;
                goalId: string;
                familyId: string;
                scope: {
                    id: string;
                    description: string;
                    modality: "written" | "oral" | "listening" | "audiovisual" | "performed";
                    numberMax?: number | undefined;
                    vocabulary?: string[] | undefined;
                };
            };
            record: {
                [x: string]: z.core.util.JSONType;
                id: string;
                sessionId: string;
                seq: number;
                createdAt: string;
                payload: {
                    [x: string]: z.core.util.JSONType;
                    payloadVersion: 1;
                    phase: "draft" | "submitted" | "reviewed";
                    answers: Record<string, string | string[]>;
                    results?: {
                        [x: string]: import("../types.ts").StudentJsonValue;
                        questionId: string;
                        correct: boolean | null;
                        status: "correct" | "incorrect";
                        earned: number;
                        aiComment?: string | undefined;
                    }[] | undefined;
                };
                sceneId?: string | undefined;
            };
            reason: "missing-submission" | "conflicting-submissions" | "ambiguous-session" | "unresolved-question";
        }[] | undefined;
        learnerId?: import("../files/schema.ts").LearnerId | undefined;
    } | undefined;
    /** Recover a validated review without depending on account credentials. */
    review(id: string): unknown;
    /** Read or save bounded provider job metadata for the admitted course. */
    job(id: string, payload?: unknown): unknown;
    /** Claim the original question capture once for its course. */
    questionCapture(key: string, payload?: unknown): unknown;
    read(path: string): Row | undefined;
    rows(prefix?: string): Row[];
    private transaction;
    commit(changes: readonly RecordChange[], snapshot?: readonly {
        path: string;
        revision: number;
    }[]): void;
    /** Persist a Host-produced review receipt. */
    receipt(kind: 'plan' | 'course' | 'assessment', review: {
        reviewId: string;
        inputHash: string;
        policy: string;
        model: string;
        status: 'passed' | 'rejected';
        checkedAt: number;
        verdict?: unknown;
    }): void;
    /** Seal the reviewed plan before submitting the external generation request. */
    seal(id: string, input: CourseReviewInput, review: CourseReviewResult, learnerKey: string): void;
    /** Publish the exact reviewed classroom after binding its original questions. */
    publish(id: string, input: CourseReviewInput, review: CourseReviewResult): void;
    published(id: string): {
        contentHash: string;
    } | undefined;
    /** Continue a local study or explicitly create a retake with the same external identity. */
    start(id: string, repeat: boolean, heads: OpenmaicFeedbackRead['checkpoint']): string;
    opened(attemptId: string): void;
    finish(attemptId: string): void;
    /** Save original events before deriving responses, retaining their initial study association. */
    capture(id: string, read: OpenmaicFeedbackRead): void;
    results(courseId?: string): StudyResult[];
    /** Read an attempt's answer and grading history, including pending revisions. */
    result(attemptId: string): StudyDetail | undefined;
    chapterCourses(bookId: string): {
        id: string;
        chapterId: string;
        title: string;
        state: string;
    }[];
    studiedSubmission(courseId: string, sessionId: string, recordId: string): boolean;
    backup(destination: string): Promise<void>;
    materialFiles(): {
        path: string;
        sha256: string;
        size: number;
    }[];
    files(source: StudyFiles): StudyFiles;
}
/** Content fingerprints and stable workspace keys share SHA-256. */
export declare function recordHash(body: string): string;
/** Only entity metadata enters SQLite; textbook bytes remain workspace files. */
export declare function formalRecordPath(path: string): boolean;
export {};
//# sourceMappingURL=store.d.ts.map