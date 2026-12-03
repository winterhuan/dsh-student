/** Existing client documents are projections; entity rows own their relationships and history. */
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { TextbookRecords } from './textbooks.ts';
/** Maps the bounded course API to normalized records without a JSON-document table. */
export declare class StudentDocuments {
    readonly db: DatabaseSync;
    private readonly workspace;
    readonly textbooks: TextbookRecords;
    constructor(db: DatabaseSync, workspace: string);
    read(path: string): unknown;
    source(courseId: string): string;
    private lesson;
    block(id: string, history?: boolean): {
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
    write(path: string, raw: unknown): void;
    private saveResponse;
    private saveAssessment;
}
//# sourceMappingURL=documents.d.ts.map