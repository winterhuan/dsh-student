import type { PropsLocale, PropsRuntime, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots';
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client';
import type { KnowledgeBook, KnowledgeLessonSelection } from '../../knowledge/schema.ts';
import type { StudentSessionId } from '../../types.ts';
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
type Props = PropsRuntime<'main'> & PropsLocale<typeof NS> & PropsRenderSlots<'student.knowledge.tools'> & Pick<ReadProps, 'startLesson' | 'embedded'> & {
    subject?: import('../../curriculum.ts').CurriculumSubject | 'all';
    maintenance?: boolean;
    workspaceSessionId?: StudentSessionId;
};
export declare function KnowledgeLibrary({ t, useSessions, useResource, renderSlot, startLesson, embedded, subject, maintenance, workspaceSessionId }: Props): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=library.d.ts.map