import type { InteractiveLessons } from '../openmaic.ts';
import type { Dashboard } from '../dashboard.ts';
export interface MenuEntry {
    key: string;
    id: string;
    kind: 'lesson' | 'component';
    title: string;
    source: string;
    schoolMaterialId?: string | undefined;
    suggested: boolean;
    referenceOnly?: boolean;
    continuing?: boolean;
    sourceLessonId?: string | undefined;
}
type School = Pick<NonNullable<Dashboard['study']>, 'courses' | 'materials'>;
/** Match retained learning resources to the learner’s adopted book and confirmed school position. */
export declare function learningMenu(catalog: InteractiveLessons, school: School, learnerId: string, termId: string, page?: 'library' | 'plan'): MenuEntry[];
/** Continue an active lesson first, then offer a related component from the confirmed scope. */
export declare function suggestedMenu(rows: MenuEntry[]): string[];
/** Keep menu choices scoped to the workspace, learner, term and day in this preview. */
export declare function createLearningPrototypeStore(): import("@deepseek-ai/dsh-client-store").EngineStoreHandle<{
    plans: Record<string, {
        order: string[];
        finished: string[];
    }>;
}, {
    order: (state: {
        plans: Record<string, {
            order: string[];
            finished: string[];
        }>;
    }, scope: string, order: string[]) => void;
    finish: (state: {
        plans: Record<string, {
            order: string[];
            finished: string[];
        }>;
    }, scope: string, key: string) => void;
}>;
export {};
//# sourceMappingURL=learning-prototype-store.d.ts.map