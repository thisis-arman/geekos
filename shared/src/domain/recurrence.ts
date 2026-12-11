/**
 * When a recurring template runs next (TPL-01). All days are company-local calendar days.
 * Pure functions, so the server and tests agree on every date.
 */
import { addDays, dayOfWeek, type LocalDay } from './localDay';
import { type Recurrence } from '../schemas/library';

/** The first run day on or after `from`, or null for templates that do not repeat. */
export function firstRunOnOrAfter(
  recurrence: Recurrence,
  from: LocalDay,
  weekendDays: number[],
): LocalDay | null {
  if (recurrence.kind === 'none') return null;
  for (let day = from, step = 0; step < 62; day = addDays(day, 1), step += 1) {
    if (recurrence.kind === 'workdays' && !weekendDays.includes(dayOfWeek(day))) return day;
    if (recurrence.kind === 'weekly' && dayOfWeek(day) === recurrence.weekday) return day;
    if (recurrence.kind === 'monthly' && Number(day.slice(8)) === recurrence.monthDay) return day;
  }
  return null;
}

/** The run day after `runDay`. */
export function nextRunAfter(
  recurrence: Recurrence,
  runDay: LocalDay,
  weekendDays: number[],
): LocalDay | null {
  return firstRunOnOrAfter(recurrence, addDays(runDay, 1), weekendDays);
}
