/**
 * Sorts a person's tasks into the My Day tabs (DAY-02). Pure, so every rule is easy to test:
 *
 * - Overdue: open and due before the day.
 * - Today: open and due on the day, or started and not yet due, or in progress with no due date.
 * - This week: open and due in the six days after the day.
 * - Later: every other open task.
 * - Waiting for review: in review.
 * - Done: finished on the day.
 */
import { addDays, toLocalDay, type DayTab, type LocalDay } from '@geekos/shared';

export interface DayTask {
  status: 'todo' | 'in_progress' | 'in_review' | 'done';
  startDay: LocalDay | null;
  dueDay: LocalDay | null;
  doneAt: Date | null;
}

export function dayTabOf(task: DayTask, day: LocalDay, timeZone: string): DayTab | null {
  if (task.status === 'done') return task.doneAt && toLocalDay(task.doneAt, timeZone) === day ? 'done' : null;
  if (task.status === 'in_review') return 'review';
  const { startDay, dueDay } = task;
  if (dueDay && dueDay < day) return 'overdue';
  if (dueDay === day) return 'today';
  if (startDay && startDay <= day) return 'today';
  if (!dueDay && task.status === 'in_progress') return 'today';
  if (dueDay && dueDay <= addDays(day, 6)) return 'week';
  return 'later';
}

const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 } as const;

/** Most urgent first, then the earliest due date, then the oldest. */
export function compareForDay<
  T extends { priority: keyof typeof PRIORITY_RANK; dueDay: string | null; code: string },
>(a: T, b: T): number {
  return (
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    (a.dueDay ?? '9999').localeCompare(b.dueDay ?? '9999') ||
    a.code.localeCompare(b.code, undefined, { numeric: true })
  );
}
