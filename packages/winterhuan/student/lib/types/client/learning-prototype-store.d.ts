import type { CurriculumSubject } from '../curriculum.ts';
import type { Translate } from './locales.ts';
export type Method = 'lesson' | 'questions';
export type Selection = {
    kind: 'knowledge' | 'mother' | 'mistake';
    id: string;
};
/** A demo edition is selected per subject; region never determines adoption. */
export interface PrototypeTextbook {
    id: string;
    subject: CurriculumSubject;
    title: string;
    publisher: string;
    edition: string;
    grade: string;
    volume: string;
}
export interface Knowledge {
    id: string;
    textbookId: string;
    subject: CurriculumSubject;
    title: string;
    source: string;
    notes: string;
    prompt: string;
    evidence: string;
    level: 'mastered' | 'weak' | 'new';
    prerequisite?: string;
    reviewed: boolean;
}
export interface Mother {
    id: string;
    nodeId: string;
    title: string;
    prompt: string;
    method: string;
    constraints: string;
    criteria: string;
    source: string;
    reviewed: boolean;
}
export interface Mistake {
    id: string;
    motherId: string;
    prompt: string;
    answer: string;
    feedback: string;
    date: string;
}
export interface LearningContent {
    textbookId: string;
    textbook: string;
    nodeId: string;
    motherId?: string;
    title: string;
    subject: CurriculumSubject;
    prompt: string;
    explanation: string;
    source: string;
    reviewed: boolean;
}
export interface PlanTask {
    id: string;
    textbookId: string;
    textbook: string;
    selection: Selection;
    title: string;
    subject: CurriculumSubject;
    method: Method;
    planned: boolean;
    stage: 'ready' | 'learning' | 'paused' | 'finished' | 'skipped';
    artifacts: Partial<Record<Method, string>>;
}
export interface Artifact extends LearningContent {
    id: string;
    method: Method;
    date: string;
    step: number;
    answer: string;
    submitted: boolean;
}
export type PrototypeVariant = 'A' | 'B' | 'C';
export interface PrototypeState {
    variant: PrototypeVariant;
    region: string;
    textbooks: PrototypeTextbook[];
    activeTextbooks: Record<CurriculumSubject, string>;
    libraryScope: 'current' | 'all';
    knowledge: Knowledge[];
    mothers: Mother[];
    mistakes: Mistake[];
    tasks: PlanTask[];
    artifacts: Artifact[];
    currentId: string;
    desk: 'learn' | 'plan' | 'settings';
    library: 'home' | 'textbooks' | 'knowledge' | 'mother' | 'mistake' | 'artifacts';
    subject: 'all' | CurriculumSubject;
    selected: Selection;
    artifactId: string;
    preparing: Selection | null;
    method: Method;
}
/** Resolve a knowledge-backed learning choice without changing its source records. */
export declare function learningContent(state: PrototypeState, selection: Selection): LearningContent;
/** Recommend due mistakes, weak knowledge and then unlearned knowledge from the demo evidence. */
export declare function recommendation(state: PrototypeState): Selection | undefined;
/** Declare one isolated learner's synthetic data; registration shares it without persistence. */
export declare function createLearningPrototypeStore(t: Translate): import("@deepseek-ai/dsh-client-store").EngineStoreHandle<PrototypeState, {
    changeVariant: (state: PrototypeState, variant: PrototypeVariant) => void;
    setRegion: (state: PrototypeState, region: string) => void;
    chooseTextbook: (state: PrototypeState, subject: CurriculumSubject, id: string) => void;
    addTextbook: (state: PrototypeState, book: PrototypeTextbook) => void;
    filterTextbooks: (state: PrototypeState, scope: PrototypeState["libraryScope"]) => void;
    navigate: (state: PrototypeState, desk: PrototypeState["desk"]) => void;
    browse: (state: PrototypeState, library: PrototypeState["library"], selected?: Selection) => void;
    filter: (state: PrototypeState, subject: PrototypeState["subject"]) => void;
    prepare: (state: PrototypeState, selection: Selection) => void;
    setMethod: (state: PrototypeState, method: Method) => void;
    cancelPrepare: (state: PrototypeState) => void;
    arrange: (state: PrototypeState, planned: boolean, begin: boolean, id: string, date: string) => void;
    startTask: (state: PrototypeState, taskId: string, artifactId: string, date: string) => void;
    changeTask: (state: PrototypeState, id: string, change: Partial<Pick<PlanTask, "stage" | "method" | "planned">>) => void;
    moveTask: (state: PrototypeState, id: string, direction: number) => void;
    answer: (state: PrototypeState, id: string, answer: string) => void;
    submit: (state: PrototypeState, id: string) => void;
    step: (state: PrototypeState, id: string, step: number) => void;
    inspectArtifact: (state: PrototypeState, id: string) => void;
    saveKnowledge: (state: PrototypeState, id: string, notes: string, source: string) => void;
    saveMother: (state: PrototypeState, mother: Mother) => void;
    review: (state: PrototypeState, selection: Selection) => void;
}>;
//# sourceMappingURL=learning-prototype-store.d.ts.map