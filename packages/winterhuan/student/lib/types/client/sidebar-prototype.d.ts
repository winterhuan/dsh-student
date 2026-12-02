import type { PropsRenderSlots, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId } from '../types.ts';
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts';
import type { Translate } from './locales.ts';
import { createLearningPrototypeStore } from './learning-prototype-store.ts';
type Store = PropsStore<ReturnType<typeof createLearningPrototypeStore>>;
type Playback = {
    openLesson: (sessionId: StudentSessionId, id: string) => Promise<OpenmaicPlaybackResult>;
    readMini: (sessionId: StudentSessionId, id: string) => Promise<{
        id: string;
        html: string;
    }>;
};
type Base = Store & {
    t: Translate;
};
/** Display the daily plan in the current learning session’s right pane. */
export declare function SidebarPrototype({ sessionId, visible, useResource, useSessions, ...props }: Base & Playback & PropsRuntime<'student.desk'>): import("react/jsx-runtime").JSX.Element;
/** Browse school books and their related resources in the primary knowledge library. */
export declare function KnowledgePrototype({ t, useSessions, useResource, renderSlot }: {
    t: Translate;
} & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks'>): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=sidebar-prototype.d.ts.map