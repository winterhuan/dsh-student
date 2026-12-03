import type { DailyLearning } from '../learning/daily.ts';
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client';
import type { CapabilityProgress, LearningNextAction, LearningRoundView } from '../learning/mastery.ts';
import type { MistakeStatus } from '../dashboard.ts';
import type { StudentQueryResult, StudentSessionId, StudentJsonValue } from '../types.ts';
/** One dashboard selection; browsing and diagnostic ranges do not change the active block. */
export interface StudyQuery {
    tab: 'today' | 'map' | 'mistakes' | 'parent';
    offset: number;
    subject: 'chinese' | 'math' | 'english';
    status: MistakeStatus;
    mapGrade?: number;
    mapTerm?: 'first' | 'second';
    diagGrade?: number;
    diagTerm?: 'first' | 'second';
    diagUnit?: string;
}
/** Native resource hook supplied by the enclosing DSH slot. */
export type UseStudentResource = (address: string) => ResourceSnapshot<StudentQueryResult>;
/** Read validated dashboard and stable learning identities through the shared resource lifetime. */
export declare function useStudy(sessionId: StudentSessionId, visible: boolean, networkError: string, query: StudyQuery, useResource: UseStudentResource): {
    data: (StudentJsonValue & ({
        serverNow: number;
        revision: number;
        study: null;
        interactiveLessons: import("../openmaic.ts").InteractiveLessons;
    } | {
        serverNow: number;
        revision: number;
        study: {
            weekly: import("../learning/status.ts").WeeklySummary;
            diagnostics: import("../learning/mastery.ts").DiagnosticPlan[];
            materials: {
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
            }[];
            exercises: {
                id: string;
                subject: "chinese" | "math" | "english";
                objectiveId: string;
                role: "daily" | "diagnose" | "demo" | "try" | "vary";
                variant: "reasoning" | "numeric" | "context";
                prompt: string;
                steps: string[];
                answer: string;
                explanation: string;
                answerEvidence: string;
                choices?: string[] | undefined;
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
                    items: ("1\u5206" | "2\u5206" | "5\u5206" | "1\u89D2" | "2\u89D2" | "5\u89D2" | "1\u5143" | "5\u5143" | "10\u5143" | "20\u5143" | "50\u5143" | "100\u5143" | {
                        denomination: "1\u5206" | "2\u5206" | "5\u5206" | "1\u89D2" | "2\u89D2" | "5\u89D2" | "1\u5143" | "5\u5143" | "10\u5143" | "20\u5143" | "50\u5143" | "100\u5143";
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
                errorType?: "pattern" | "listening" | "carry-borrow" | "place-value" | "operation-choice" | "calculation" | "unit-quantity" | "reading-task" | "geometry-feature" | "money-measure" | "reasoning-incomplete" | "pinyin-tone" | "character-form" | "character-usage" | "word-meaning" | "reading-evidence" | "order" | "expression-incomplete" | "punctuation" | "spelling" | "word-form" | "sentence-pattern" | "usage-context" | "spoken-response" | "writing-complete" | undefined;
                savedAt?: number | undefined;
            }[];
            workbookDrafts: {
                id: string;
                subject: "chinese" | "math" | "english";
                prompt: string;
                outcome: "stuck" | "hinted" | "independent-wrong" | "independent-correct";
                uncertainties: string;
                receivedAt: number;
                response?: string | undefined;
                objectiveId?: string | undefined;
                imagePath?: string | undefined;
            }[];
            workbookResults: {
                id: string;
                subject: "chinese" | "math" | "english";
                prompt: string;
                outcome: "stuck" | "hinted" | "independent-wrong" | "independent-correct";
                uncertainties: string;
                receivedAt: number;
                confirmedAt: number;
                userConfirmation: string;
                response?: string | undefined;
                objectiveId?: string | undefined;
                imagePath?: string | undefined;
                correction?: string | undefined;
                explanation?: string | undefined;
                answerEvidence?: string | undefined;
            }[];
            teachingQueue: {
                id: string;
                subject: "chinese" | "math" | "english";
                prompt: string;
                confirmedAt: number;
                objectiveId?: string | undefined;
                sourceDraftId?: string | undefined;
            }[];
            recentAttempts: {
                result: "correct" | "partial" | "incorrect" | "unassessed" | "stuck";
                assistance: "unknown" | "independent" | "hint" | "worked-example";
                id: string;
                sessionId: string;
                subject: "chinese" | "math" | "english";
                topic: string;
                prompt: string;
                response: string;
                answerEvidence: string;
                feedback: string;
                at: number;
                mistakeId?: string | undefined;
                objectiveId?: string | undefined;
                variant?: "reasoning" | "numeric" | "context" | undefined;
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
                    items: ("1\u5206" | "2\u5206" | "5\u5206" | "1\u89D2" | "2\u89D2" | "5\u89D2" | "1\u5143" | "5\u5143" | "10\u5143" | "20\u5143" | "50\u5143" | "100\u5143" | {
                        denomination: "1\u5206" | "2\u5206" | "5\u5206" | "1\u89D2" | "2\u89D2" | "5\u89D2" | "1\u5143" | "5\u5143" | "10\u5143" | "20\u5143" | "50\u5143" | "100\u5143";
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
                materialId?: string | undefined;
                rawResponse?: string | undefined;
                questionId?: string | undefined;
                responseId?: string | undefined;
            }[];
            recommendation: {
                kind: "review" | "practice" | "diagnose" | "learn" | "preview" | "hold";
                subject: import("../curriculum.ts").CurriculumSubject;
                objectiveId?: string;
                title?: string;
                reason: import("../learning/mastery.ts").InsightReason;
                unitName?: string;
                redirectedFrom?: {
                    id: string;
                    title: string;
                };
            } | null;
            dueToday: import("../learning/mastery.ts").DueClear[];
            dueBacklog: number;
            weakPoints: {
                id: string;
                subject: "chinese" | "math" | "english";
                title: string;
                level: "untouched" | "practising" | "weak" | "due" | "mastered" | "stalled";
                priority: number;
                reasons: import("../learning/mastery.ts").InsightReason[];
            }[];
            understandingReminders: import("../learning/mastery.ts").UnderstandingReminder[];
            errorProfile: {
                subject: import("../curriculum.ts").CurriculumSubject;
                type: import("../schema.ts").ErrorType;
                count: number;
                objectiveIds: string[];
            }[];
            capabilityProgress: CapabilityProgress[];
            progress: {
                level: string;
                subject: string;
                topic: string;
                materialId?: string;
                objectiveId?: string;
                attempts: number;
                independentDays: string[];
            }[];
            concepts: {
                id: string;
                subject: "chinese" | "math" | "english";
                name: string;
                definition: string;
                example: string;
                source: string;
                facts?: string[] | undefined;
                misconceptions?: string[] | undefined;
                confirmedAt?: number | undefined;
                userConfirmation?: string | undefined;
            }[];
            objectives: {
                id: string;
                subject: "chinese" | "math" | "english";
                title: string;
                goal: string;
                conceptIds: string[];
                method: "listen" | "context" | "recognize" | "read-evidence" | "express" | "represent" | "reason" | "verify" | "speak";
                errorTypes?: ("pattern" | "listening" | "carry-borrow" | "place-value" | "operation-choice" | "calculation" | "unit-quantity" | "reading-task" | "geometry-feature" | "money-measure" | "reasoning-incomplete" | "pinyin-tone" | "character-form" | "character-usage" | "word-meaning" | "reading-evidence" | "order" | "expression-incomplete" | "punctuation" | "spelling" | "word-form" | "sentence-pattern" | "usage-context" | "spoken-response" | "writing-complete")[] | undefined;
                questionPoints?: string[] | undefined;
                variationAxes?: ("reverse" | "context" | "numbers" | "representation" | "explain")[] | undefined;
            }[];
            relations: {
                id: string;
                fromId: string;
                toId: string;
                kind: "prerequisite" | "part-of" | "contrast" | "explains" | "cause-effect";
                explanation: string;
                source: string;
            }[];
            worksheets: {
                objectiveTitle: string;
                open: boolean;
                results: {
                    errorType?: "pattern" | "listening" | "carry-borrow" | "place-value" | "operation-choice" | "calculation" | "unit-quantity" | "reading-task" | "geometry-feature" | "money-measure" | "reasoning-incomplete" | "pinyin-tone" | "character-form" | "character-usage" | "word-meaning" | "reading-evidence" | "order" | "expression-incomplete" | "punctuation" | "spelling" | "word-form" | "sentence-pattern" | "usage-context" | "spoken-response" | "writing-complete";
                    itemId: string;
                    result: "correct" | "partial" | "incorrect" | "unassessed";
                    response: string;
                    assistance: "unknown" | "independent" | "hint" | "worked-example";
                }[];
                drafts: {
                    confidence?: "high" | "low";
                    errorType?: "pattern" | "listening" | "carry-borrow" | "place-value" | "operation-choice" | "calculation" | "unit-quantity" | "reading-task" | "geometry-feature" | "money-measure" | "reasoning-incomplete" | "pinyin-tone" | "character-form" | "character-usage" | "word-meaning" | "reading-evidence" | "order" | "expression-incomplete" | "punctuation" | "spelling" | "word-form" | "sentence-pattern" | "usage-context" | "spoken-response" | "writing-complete";
                    itemId: string;
                    response: string;
                    result: "correct" | "partial" | "incorrect" | "unassessed";
                    assistance: "unknown" | "independent" | "hint" | "worked-example";
                    uncertainties: string;
                }[];
                sources: {
                    topic: string;
                    stage: number;
                    mistakeId?: string;
                    itemId: string;
                }[];
                id: string;
                subject: "chinese" | "math" | "english";
                items: {
                    id: string;
                    prompt: string;
                    answer: string;
                    explanation: string;
                    answerEvidence: string;
                    objectiveId?: string | undefined;
                    mistakeId?: string | undefined;
                    variant?: "reasoning" | "numeric" | "context" | undefined;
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
                        items: ("1\u5206" | "2\u5206" | "5\u5206" | "1\u89D2" | "2\u89D2" | "5\u89D2" | "1\u5143" | "5\u5143" | "10\u5143" | "20\u5143" | "50\u5143" | "100\u5143" | {
                            denomination: "1\u5206" | "2\u5206" | "5\u5206" | "1\u89D2" | "2\u89D2" | "5\u89D2" | "1\u5143" | "5\u5143" | "10\u5143" | "20\u5143" | "50\u5143" | "100\u5143";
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
                    space?: "none" | "line" | "lines" | "box" | undefined;
                }[];
                createdAt: number;
                kind?: "review" | "daily" | "practice" | undefined;
                objectiveId?: string | undefined;
                discardedAt?: number | undefined;
                archivedAt?: number | undefined;
            }[];
            reviewPlan: {
                picks: number;
                fills: number;
                remaining: number;
                unlinkedDue: number;
                openSheets: number;
            };
            dueMistakes: {
                id: string;
                subject: "chinese" | "math" | "english";
                topic: string;
            }[];
            dueCount: number;
            dueTotal: number;
            dueSubjects: ("chinese" | "math" | "english")[];
            pendingMistakes: {
                id: string;
                subject: "chinese" | "math" | "english";
                topic: string;
                prompt: string;
                learnerAnswer: string;
                correction: string;
                explanation: string;
                answerEvidence: string;
                uncertainties: string;
                independentDays: string[];
                stage: number;
                imagePath?: string | undefined;
                materialId?: string | undefined;
                objectiveId?: string | undefined;
                errorType?: "pattern" | "listening" | "carry-borrow" | "place-value" | "operation-choice" | "calculation" | "unit-quantity" | "reading-task" | "geometry-feature" | "money-measure" | "reasoning-incomplete" | "pinyin-tone" | "character-form" | "character-usage" | "word-meaning" | "reading-evidence" | "order" | "expression-incomplete" | "punctuation" | "spelling" | "word-form" | "sentence-pattern" | "usage-context" | "spoken-response" | "writing-complete" | undefined;
                confirmedAt?: number | undefined;
                userConfirmation?: string | undefined;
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
                dueAt?: number | undefined;
                source?: {
                    worksheetId: string;
                    itemId: string;
                } | undefined;
            }[];
            pendingCount: number;
            confirmedMistakes: {
                id: string;
                subject: "chinese" | "math" | "english";
                topic: string;
                prompt: string;
                learnerAnswer: string;
                correction: string;
                explanation: string;
                answerEvidence: string;
                uncertainties: string;
                independentDays: string[];
                stage: number;
                imagePath?: string | undefined;
                materialId?: string | undefined;
                objectiveId?: string | undefined;
                errorType?: "pattern" | "listening" | "carry-borrow" | "place-value" | "operation-choice" | "calculation" | "unit-quantity" | "reading-task" | "geometry-feature" | "money-measure" | "reasoning-incomplete" | "pinyin-tone" | "character-form" | "character-usage" | "word-meaning" | "reading-evidence" | "order" | "expression-incomplete" | "punctuation" | "spelling" | "word-form" | "sentence-pattern" | "usage-context" | "spoken-response" | "writing-complete" | undefined;
                confirmedAt?: number | undefined;
                userConfirmation?: string | undefined;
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
                dueAt?: number | undefined;
                source?: {
                    worksheetId: string;
                    itemId: string;
                } | undefined;
            }[];
            confirmedCount: number;
            confirmedOffset: number;
            confirmedSubject: "chinese" | "math" | "english";
            mistakeBook: {
                due: number;
                reviewing: number;
                mastered: number;
                pending: number;
            };
            curriculum: import("../learning/view.ts").CurriculumView | null;
            diagnostic: import("../learning/mastery.ts").DiagnosticPlan | null;
            scopedDiagnostic: import("../learning/mastery.ts").DiagnosticPlan | null;
            scopedUnits: {
                id: string;
                name: string;
            }[];
            checkIns: import("../learning/mastery.ts").CheckInRecord[];
            active: {
                id: string;
                subject: "chinese" | "math" | "english";
                mode: "review" | "foundation" | "diagnose" | "school" | "explore";
                startedAt: number;
                intensity?: "light" | "standard" | "deep" | undefined;
                courseSessionId?: string | undefined;
                endedAt?: number | undefined;
                spentMs?: number | undefined;
                materialId?: string | undefined;
                unit?: string | undefined;
                reflection?: string | undefined;
                scope?: {
                    grade: number;
                    term: "first" | "second";
                    units?: string[] | undefined;
                    objectiveIds?: string[] | undefined;
                } | undefined;
            } | null;
            openmaic: {
                baseUrl: string;
                savedBaseUrl: string;
                lessonsPath: string;
                cookiePath: string;
            };
            courses: {
                subject: "chinese" | "math" | "english";
                materialId: string;
                unit: string;
                parentConfirmation: string;
                progress?: {
                    unitId: string;
                    confirmedAt: number;
                    posture: "keep-up" | "catch-up";
                    preview: boolean;
                    pace: "review" | "teaching";
                } | undefined;
            }[];
            unconfirmedSubjects: string[];
            stars: number;
            todayStars: number;
            phase: import("../learning/status.ts").StudyPhase;
            time: {
                timezone: "Asia/Shanghai";
                blockElapsed: string | null;
                todayElapsed: string;
            };
            task: {
                id: string;
                sessionId: string;
                subject: "chinese" | "math" | "english";
                topic: string;
                prompt: string;
                hintLevel: number;
                choices?: string[] | undefined;
                steps?: string[] | undefined;
                phase?: "demo" | "try" | "vary" | "guide" | undefined;
                variant?: "reasoning" | "numeric" | "context" | undefined;
                mistakeId?: string | undefined;
                objectiveId?: string | undefined;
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
                    items: ("1\u5206" | "2\u5206" | "5\u5206" | "1\u89D2" | "2\u89D2" | "5\u89D2" | "1\u5143" | "5\u5143" | "10\u5143" | "20\u5143" | "50\u5143" | "100\u5143" | {
                        denomination: "1\u5206" | "2\u5206" | "5\u5206" | "1\u89D2" | "2\u89D2" | "5\u89D2" | "1\u5143" | "5\u5143" | "10\u5143" | "20\u5143" | "50\u5143" | "100\u5143";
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
                response?: string | undefined;
                rawResponse?: string | undefined;
                answeredAt?: number | undefined;
                responseId?: string | undefined;
                stuck?: boolean | undefined;
            } | null;
            feedback: {
                result: "correct" | "partial" | "incorrect" | "unassessed" | "stuck";
                assistance: "unknown" | "independent" | "hint" | "worked-example";
                id: string;
                sessionId: string;
                subject: "chinese" | "math" | "english";
                topic: string;
                prompt: string;
                response: string;
                answerEvidence: string;
                feedback: string;
                at: number;
                mistakeId?: string | undefined;
                objectiveId?: string | undefined;
                variant?: "reasoning" | "numeric" | "context" | undefined;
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
                    items: ("1\u5206" | "2\u5206" | "5\u5206" | "1\u89D2" | "2\u89D2" | "5\u89D2" | "1\u5143" | "5\u5143" | "10\u5143" | "20\u5143" | "50\u5143" | "100\u5143" | {
                        denomination: "1\u5206" | "2\u5206" | "5\u5206" | "1\u89D2" | "2\u89D2" | "5\u89D2" | "1\u5143" | "5\u5143" | "10\u5143" | "20\u5143" | "50\u5143" | "100\u5143";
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
                materialId?: string | undefined;
                rawResponse?: string | undefined;
                questionId?: string | undefined;
                responseId?: string | undefined;
            } | null;
            revision: number;
            profile: {
                region: string;
                grade: number;
                term: "first" | "second";
                schoolYear: string;
                schoolSystem: "five-four" | "six-three";
                nickname: string;
                schoolAlias: string;
                parentConfirmation: string;
            };
            interests: string[];
            interestFocus: string;
        };
        interactiveLessons: import("../openmaic.ts").InteractiveLessons;
    })) | undefined;
    daily: (StudentJsonValue & DailyLearning) | undefined;
    context: StudentJsonValue | undefined;
    contextState: {
        status: import("@deepseek-ai/dsh-client-resources/client").ResourceStatus;
        readStatus: "partial" | "invalid" | "valid" | "missing" | "future-format" | "changing" | "legacy" | "archived" | undefined;
        versions: Pick<import("../files/read.ts").ObservedFile, "version" | "path" | "targetKey">[];
        issues: import("../files/validation.ts").FileIssue[];
        failure: import("@deepseek-ai/dsh-typert-protocol").RemoteFailure | undefined;
    };
    contextReady: boolean;
    termId: string | undefined;
    learnerId: string | undefined;
    classroomBindingId: string | undefined;
    nextAction: (StudentJsonValue & LearningNextAction) | null;
    round: (StudentJsonValue & LearningRoundView) | null;
    legalActions: string[];
    sourceVerification: (StudentJsonValue & {
        native: import("../native-history.ts").NativeHistoryVerification[];
        openmaic: import("../openmaic/feedback-schema.ts").OpenmaicSourceVerification[];
    }) | null;
    goalProgress: StudentJsonValue[] & CapabilityProgress[];
    value: StudentQueryResult | undefined;
    loadNeeded: boolean;
    stale: boolean;
    invalidRecords: boolean;
    error: string;
    offset: import("react").MutableRefObject<number>;
};
//# sourceMappingURL=workspace.d.ts.map