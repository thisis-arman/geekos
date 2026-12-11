/**
 * Formatting for people (NFR-21): dates as "Fri 11 Dec", times in the viewer's time zone,
 * durations as "7h 30m", money with its currency.
 */
import { formatMinutes, MINOR_UNITS, type Currency, type LocalDay } from '@geekos/shared';

export { formatMinutes };

/** "2026-12-11" → "Fri 11 Dec" (add the year when it is not the current one). */
export function formatDay(day: LocalDay, options: { withYear?: boolean } = {}): string {
  const date = new Date(`${day}T00:00:00Z`);
  const showYear = options.withYear ?? date.getUTCFullYear() !== new Date().getUTCFullYear();
  return date
    .toLocaleDateString('en-GB', {
      timeZone: 'UTC',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      ...(showYear ? { year: 'numeric' } : {}),
    })
    .replace(',', '');
}

/** "2026-12" → "December 2026" */
export function formatMonth(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
}

/** An instant as "14:05" in a time zone. */
export function formatTime(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' });
}

/** An instant as "Fri 11 Dec, 14:05". */
export function formatDateTime(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "3 min ago", "2 h ago", "Fri 11 Dec". */
export function formatRelative(iso: string, timeZone: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return formatDateTime(iso, timeZone);
}

export function formatMoney(amount: number, currency: Currency): string {
  const digits = MINOR_UNITS[currency] === 100 ? 0 : 2;
  return `${currency} ${amount.toLocaleString('en-US', { maximumFractionDigits: digits })}`;
}

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
