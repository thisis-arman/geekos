import { type LocalDay } from '../domain/localDay';
import { type TaskSummary } from './tasks';

/** BOARD-01: department switcher with open-task counts. */
export interface BoardDepartmentCount {
  departmentId: string;
  open: number;
}

/** BOARD-05 */
export interface BoardSummary {
  open: number;
  waiting: number;
  overdue: number;
  doneLast30Days: number;
  minutesLast30Days: number;
  openEstimateMinutes: number;
}

/** GET /boards/:departmentId */
export interface BoardView {
  departmentId: string;
  today: LocalDay;
  /** Open tasks, plus tasks finished in the last 30 days. */
  tasks: TaskSummary[];
  summary: BoardSummary;
  /** For shading days off on the timeline (BOARD-02). */
  weekendDays: number[];
  holidays: { day: LocalDay; name: string }[];
}
