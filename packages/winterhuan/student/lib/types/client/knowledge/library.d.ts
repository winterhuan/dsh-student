import type { PropsLocale, PropsRuntime, PropsRenderSlots, PropsStore } from '@deepseek-ai/dsh-client-ui-slots';
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client';
import type { KnowledgeBook, KnowledgeLessonSelection } from '../../knowledge/schema.ts';
import type { StudentSessionId, TextbookPairing } from '../../types.ts';
import { type KnowledgeResource } from '../resource.ts';
import { NS, type Translate } from './copy.ts';
type UseKnowledge = (address: string) => ResourceSnapshot<KnowledgeResource>;
interface ReadProps {
    embedded?: boolean;
    sessionId: StudentSessionId;
    useResource: UseKnowledge;
    t: Translate;
    refresh: number;
    retry: () => void;
    startLesson?: ((sessionId: StudentSessionId, selection: KnowledgeLessonSelection, requestId: string) => Promise<void>) | undefined;
}
/** Remove only importer metadata; retain later subheadings and all source text. */
export declare function readingText(markdown: string, first: boolean): {
    text: string;
    annotation: string;
};
/** Tested independently of DSH's shell; all reads still use the native resource seat. */
export declare function KnowledgeContent(props: ReadProps & {
    books: KnowledgeBook[];
}): import("react/jsx-runtime").JSX.Element;
type ShelfOptions = {
    disabled: readonly string[];
    toggle: (id: string) => void;
    pair: () => Promise<TextbookPairing>;
};
/** Browser-lifetime book choices for the primary-menu prototype. */
export declare function createShelfPrototypeStore(): import("@deepseek-ai/dsh-client-store").EngineStoreHandle<{
    hidden: Record<string, string[]>;
}, {
    toggle(state: {
        hidden: Record<string, string[]>;
    }, workspace: string, id: string): void;
}>;
type Props = PropsRuntime<'main'> & PropsLocale<typeof NS> & PropsRenderSlots<'student.knowledge.tools'> & Pick<ReadProps, 'startLesson' | 'embedded'> & {
    subject?: import('../../curriculum.ts').CurriculumSubject | 'all';
    shelf?: ShelfOptions;
    maintenance?: boolean;
    workspaceSessionId?: StudentSessionId;
};
export declare function KnowledgeLibrary({ t, useSessions, useResource, renderSlot, startLesson, embedded, subject, maintenance, workspaceSessionId, shelf }: Props): import("react/jsx-runtime").JSX.Element;
/** Render the prototype shelf inside the knowledge main panel for the selected workspace. */
export declare function PrototypeShelf(props: Props & PropsStore<ReturnType<typeof createShelfPrototypeStore>> & {
    pairPhone: (id: StudentSessionId) => Promise<TextbookPairing>;
}): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=library.d.ts.map