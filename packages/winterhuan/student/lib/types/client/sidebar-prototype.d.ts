import type { Dashboard } from '../dashboard.ts';
import type { DailyLearning } from '../learning/daily.ts';
import type { Translate } from './locales.ts';
interface Props {
    data: Dashboard | undefined;
    daily: DailyLearning | undefined;
    t: Translate;
    visible: boolean;
    failed: boolean;
}
/** Render read-only data with in-memory learning actions; no mutation callback enters this prototype. */
export declare function SidebarPrototype(props: Props): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=sidebar-prototype.d.ts.map