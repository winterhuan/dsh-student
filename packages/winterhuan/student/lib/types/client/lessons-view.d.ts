import { type UnitCourse } from '../courses.ts';
import type { LessonGenerationStatus } from '../openmaic/playback.ts';
import type { Dashboard } from '../dashboard.ts';
import type { Translate } from './locales.ts';
type Lesson = Dashboard['interactiveLessons']['lessons'][number];
/** http(s) URL without credentials, or undefined when the desk must not offer it. */
export declare function classroomUrl(value: string | undefined): string | undefined;
export declare function openClassroom(url: string): void;
/** Lessons for the open subject. A row with no subject stays visible; a row for another subject does not. */
export declare function lessonsForSubject<T extends {
    subject?: 'chinese' | 'math' | 'english' | undefined;
}>(lessons: readonly T[], subject: 'chinese' | 'math' | 'english'): T[];
/** Recent OpenMAIC lessons: open or copy the URL, and ask the tutor to generate, retry or review. */
export declare function LessonsPanel({ lessons, error, disabled, running, t, onGenerate, onOpen, onQuery, onRetry, onReview, courses, miniLessons, progress, onCourse, onPrepare }: {
    courses?: UnitCourse[];
    miniLessons?: NonNullable<Dashboard['interactiveLessons']['miniLessons']>;
    progress?: Record<string, LessonGenerationStatus>;
    onCourse?: (action: string, courseId?: string, sectionId?: string) => void;
    onPrepare?: (lessonId: string) => void;
    lessons: Lesson[];
    error?: string;
    disabled: boolean;
    running: boolean;
    t: Translate;
    onOpen?: (lessonId: string) => void;
    onGenerate?: () => void;
    onQuery: (lessonId: string) => void;
    onRetry: (runId: string) => void;
    onReview: (classroomId: string) => void;
}): import("react/jsx-runtime").JSX.Element;
/** Render retained component HTML in the isolated classroom frame. */
export declare function MiniLessonPlayer({ html, title }: {
    html: string;
    title: string;
}): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=lessons-view.d.ts.map