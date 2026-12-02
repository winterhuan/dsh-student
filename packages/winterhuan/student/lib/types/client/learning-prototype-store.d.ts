import type { InteractiveLessons } from '../openmaic.ts';
import type { StudentSessionId } from '../types.ts';
import type { Dashboard } from '../dashboard.ts';
export interface MenuEntry {
    key: string;
    id: string;
    kind: 'lesson' | 'component';
    title: string;
    source: string;
    suggested: boolean;
    continuing?: boolean;
    sourceLessonId?: string | undefined;
}
type School = Pick<NonNullable<Dashboard['study']>, 'courses' | 'materials'>;
/** Match retained learning resources to the learner’s adopted book and confirmed school position. */
export declare function learningMenu(catalog: InteractiveLessons, school: School, learnerId: string, termId: string): MenuEntry[];
/** Continue an active lesson first, then offer a related component from the confirmed scope. */
export declare function suggestedMenu(rows: MenuEntry[]): string[];
/** Keep menu choices scoped to the workspace, learner, term and day in this preview. */
export declare function createLearningPrototypeStore(): import("@deepseek-ai/dsh-client-store").EngineStoreHandle<{
    sessionId: StudentSessionId | undefined;
    plans: Record<string, {
        order: string[];
        finished: string[];
    }>;
}, {
    session: (state: {
        sessionId: StudentSessionId | undefined;
        plans: Record<string, {
            order: string[];
            finished: string[];
        }>;
    }, id: StudentSessionId) => void;
    order: (state: {
        sessionId: StudentSessionId | undefined;
        plans: Record<string, {
            order: string[];
            finished: string[];
        }>;
    }, scope: string, order: string[]) => void;
    finish: (state: {
        sessionId: StudentSessionId | undefined;
        plans: Record<string, {
            order: string[];
            finished: string[];
        }>;
    }, scope: string, key: string) => void;
}>;
export {};
//# sourceMappingURL=learning-prototype-store.d.ts.map