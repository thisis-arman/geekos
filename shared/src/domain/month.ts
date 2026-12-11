/** Calendar months as "YYYY-MM" strings (scorecards are monthly, GOAL-01). */
import { type LocalDay } from './localDay';

export type LocalMonth = string;

export function monthOf(day: LocalDay): LocalMonth {
  return day.slice(0, 7);
}

export function addMonths(month: LocalMonth, amount: number): LocalMonth {
  const [year = 0, mon = 1] = month.split('-').map(Number);
  const index = year * 12 + (mon - 1) + amount;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

export function isLocalMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}
