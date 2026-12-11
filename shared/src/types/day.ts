import { type LocalDay } from '../domain/localDay';
import { type TaskSummary } from './tasks';

export const DAY_TABS = ['today', 'week', 'overdue', 'review', 'later', 'done'] as const;
export type DayTab = (typeof DAY_TABS)[number];

export const DAY_TAB_LABELS: Record<DayTab, string> = {
  today: 'Today',
  week: 'This week',
  overdue: 'Overdue',
  review: 'Waiting for review',
  later: 'Later',
  done: 'Done',
};

/** GET /day?day=… : everything My Day shows for one person and one day (DAY-01–05, DAY-09). */
export interface DayView {
  day: LocalDay;
  /** Today in the person's time zone, for the "Today" button. */
  today: LocalDay;
  tabs: Record<DayTab, TaskSummary[]>;
  /** The person's own order for the Today tab (DAY-09); tasks not in it come after. */
  order: string[];
  /** Minutes the person logged on the day, per task id (DAY-04). */
  minutesByTask: Record<string, number>;
  stats: {
    doneToday: number;
    overdue: number;
    minutesLogged: number;
    /** Days in a row with a check-in; null until check-ins exist (checkpoint 10). */
    checkinStreak: number | null;
  };
}
