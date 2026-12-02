import type { PropsRenderSlots, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId } from '../types.ts';
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts';
import type { Translate } from './locales.ts';
import { createLearningPrototypeStore, type MenuEntry, type WorkbenchPage } from './learning-prototype-store.ts';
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
/** Open the same workspace menu from the session sidebar. */
export declare function SidebarPrototype({ t, sessionId, actions, openKnowledge }: Base & {
    sessionId: StudentSessionId;
    openKnowledge: () => void;
}): import("react/jsx-runtime").JSX.Element;
/** Use the native session’s catalog and protected playback callbacks for both entry kinds. */
export declare function KnowledgePrototype(props: Base & Playback & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks'>): import("react/jsx-runtime").JSX.Element;
/** Open a retained classroom or component without writing academic evidence. */
export declare function LearningMenu({ page, scope, sessionId, rows, useStore, actions, openLesson, readMini, t }: Base & Playback & {
    scope: string;
    sessionId: StudentSessionId;
    rows: MenuEntry[];
    page?: WorkbenchPage;
}): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=sidebar-prototype.d.ts.map