import type { PropsStore, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots';
import type { Translate } from './locales.ts';
import { type createLearningPrototypeStore } from './learning-prototype-store.ts';
type Props = PropsStore<ReturnType<typeof createLearningPrototypeStore>> & {
    t: Translate;
    openKnowledge: () => void;
    openWorkbench: () => void;
};
/** Render the session learning entry; plan and library data live in the shared, nonpersistent demo store. */
export declare function SidebarPrototype(props: Props & {
    visible: boolean;
}): import("react/jsx-runtime").JSX.Element;
/** Extend the existing top-level knowledge entry with linked mothers, mistakes and generated content. */
export declare function KnowledgePrototype(props: Props & PropsRenderSlots<'student.knowledge.textbooks'>): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=sidebar-prototype.d.ts.map