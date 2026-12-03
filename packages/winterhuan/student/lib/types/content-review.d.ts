import { z } from 'zod';
import type { StudyFiles } from './files/read.ts';
import type { CourseReviewStore } from './openmaic/review.ts';
/** Read one saved block question or up to eight worksheet questions with exact material bytes.
 * @param files - Authorized workspace filesystem.
 * @param request - Entity path, optional single question/response and supporting UTF-8 material.
 * @param signal - Cancels reads.
 * @returns Immutable review inputs; rejects missing originals, stale material and cross-owner records.
 */
export declare function localReviewInput(files: StudyFiles, request: {
    path: string;
    questionId?: string | undefined;
    responseId?: string | undefined;
    assessmentPath?: string | undefined;
    sourcePath: string;
    sourceSha256: string;
}, signal: AbortSignal): Promise<{
    owner: {
        path: string;
        learnerId: import("./files/schema.ts").LearnerId;
        termId: import("./files/schema.ts").TermId;
        id: import("./files/schema.ts").BlockId | import("./files/schema.ts").WorksheetId;
    };
    subject: "chinese" | "math" | "english";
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
    } | {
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
    };
    source: {
        path: string;
        sha256: string;
        text: string;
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
        id: import("./files/schema.ts").ResponseId;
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
    assessments: {
        id: string;
        responseId: import("./files/schema.ts").ResponseId;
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
                [x: string]: import("./types.ts").StudentJsonValue;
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
                [x: string]: import("./types.ts").StudentJsonValue;
                questionId: string;
                correct: boolean | null;
                status: "correct" | "incorrect";
                earned: number;
                aiComment?: string | undefined;
            } | null;
        }[] | undefined;
        grading?: "conflict" | "pending" | "aligned" | "equivalent" | undefined;
    }[];
}>;
type Input = Awaited<ReturnType<typeof localReviewInput>>;
/** Validate complete assessment receipts before they enter protected storage. */
export declare const contentReviewReceiptSchema: z.ZodObject<{
    policy: z.ZodLiteral<"student-local-content-2">;
    inputHash: z.ZodString;
    reviewId: z.ZodString;
    model: z.ZodString;
    status: z.ZodEnum<{
        passed: "passed";
        rejected: "rejected";
    }>;
    checkedAt: z.ZodNumber;
    verdict: z.ZodObject<{
        questions: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            solvedAnswer: z.ZodNullable<z.ZodUnion<readonly [z.ZodString, z.ZodArray<z.ZodString>]>>;
            answerCorrect: z.ZodNullable<z.ZodBoolean>;
            explanationCorrect: z.ZodNullable<z.ZodBoolean>;
            sourceSupported: z.ZodNullable<z.ZodBoolean>;
            languageClear: z.ZodNullable<z.ZodBoolean>;
            scopeCorrect: z.ZodNullable<z.ZodBoolean>;
            reason: z.ZodString;
        }, z.core.$strict>>;
        assessments: z.ZodArray<z.ZodObject<{
            responseId: z.ZodString;
            correct: z.ZodNullable<z.ZodBoolean>;
            reason: z.ZodString;
        }, z.core.$strict>>;
    }, z.core.$strict>;
}, z.core.$strict>;
/** Cached independent semantic review; callers cannot supply passing verdicts. */
export declare class LocalContentReviewer {
    private readonly store;
    constructor(store: CourseReviewStore);
    /**
     * @param input - Saved questions, original answers, assessments and full supporting text.
     * @param model - Complete selected model route fingerprint.
     * @param generate - Isolated completion without conversation history or tools.
     * @param signal - Cancels review; incomplete output never passes.
     * @returns Exact-content verdict, separate from file validity and learner mastery.
     */
    review(input: Input, model: string, generate: (system: string, user: string, signal: AbortSignal) => Promise<string>, signal: AbortSignal): Promise<{
        policy: "student-local-content-2";
        inputHash: string;
        reviewId: string;
        model: string;
        status: "passed" | "rejected";
        checkedAt: number;
        verdict: {
            questions: {
                id: string;
                solvedAnswer: string | string[] | null;
                answerCorrect: boolean | null;
                explanationCorrect: boolean | null;
                sourceSupported: boolean | null;
                languageClear: boolean | null;
                scopeCorrect: boolean | null;
                reason: string;
            }[];
            assessments: {
                responseId: string;
                correct: boolean | null;
                reason: string;
            }[];
        };
    }>;
}
export {};
//# sourceMappingURL=content-review.d.ts.map