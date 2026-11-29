/** Library chrome; textbook excerpts keep their source language. */
export declare const NS: "studentKnowledge";
export declare const zh: {
    title: string;
    subtitle: string;
    workspace: string;
    noWorkspace: string;
    library: string;
    knowledge: string;
    source: string;
    math: string;
    chinese: string;
    english: string;
    search: string;
    searchEmpty: string;
    searchResults: string;
    clear: string;
    catalog: string;
    read: string;
    original: string;
    page: string;
    associated: string;
    noAssociation: string;
    definition: string;
    example: string;
    relations: string;
    viewSource: string;
    associationNote: string;
    overview: string;
    knowledgeMap: string;
    books: string;
    related: string;
    selected: string;
    basis: string;
    shelfHelp: string;
    guidedReading: string;
    libraryView: string;
    currentLocation: string;
    exploreMap: string;
    bookConcepts: string;
    conceptEntryHelp: string;
    lessonMapHelp: string;
    lessons: string;
    unitCount: string;
    previousLesson: string;
    nextLesson: string;
    continuous: string;
    sourcePages: string;
    pronunciation: string;
    supplements: string;
    selectBook: string;
    viewLesson: string;
    linkedLessons: string;
    mode: string;
    loading: string;
    retry: string;
    refresh: string;
    failed: string;
    empty: string;
    noText: string;
    missing: string;
    stale: string;
    unreviewed: string;
    invalid: string;
    sourceArchive: string;
    manage: string;
    progress: string;
    managementHelp: string;
    copy: string;
    copied: string;
};
export declare const en: Record<keyof typeof zh, string>;
export type Translate = (key: keyof typeof zh) => string;
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface LocaleNamespaceMap {
        studentKnowledge: keyof typeof zh;
    }
}
//# sourceMappingURL=copy.d.ts.map