import type { PropsStore, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots';
import type { Translate } from './locales.ts';
import { type createLearningPrototypeStore } from './learning-prototype-store.ts';
type Props = PropsStore<ReturnType<typeof createLearningPrototypeStore>> & {
    t: Translate;
    openKnowledge: () => void;
    openWorkbench: () => void;
};
/** Keep the next learner action prominent; plans and setup remain separate pages. */
export declare function SidebarPrototype(props: Props & {
    visible: boolean;
}): import("react/jsx-runtime").JSX.Element;
/** Find learning content by subject, then reveal practice and records within the selected topic. */
export declare function KnowledgePrototype(props: Props & PropsRenderSlots<'student.knowledge.textbooks'>): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=sidebar-prototype.d.ts.map