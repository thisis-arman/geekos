/**
 * Calendar days as 'YYYY-MM-DD' strings (ADR 0003).
 *
 * A LocalDay is a day on a wall calendar, not a moment in time: "due on 14 Dec" means the
 * whole of 14 Dec in the owner's time zone. Plain strings sort and compare correctly, so
 * "is it overdue?" is `dueDay < today`.
 *
 * All arithmetic here works on the calendar date alone (via UTC midnight), so it never shifts
 * with the server's or the browser's time zone.
 */

/** A calendar day, formatted 'YYYY-MM-DD'. */
export type LocalDay = string;

const LOCAL_DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** True when the value is a real calendar day in 'YYYY-MM-DD' form (rejects 2026-02-30). */
export function isLocalDay(value: string): value is LocalDay {
  const match = LOCAL_DAY_PATTERN.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number) as [number, number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** True when the runtime knows this IANA time zone, e.g. 'Asia/Dhaka'. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The calendar day an instant falls on in a time zone. */
export function toLocalDay(instant: Date, timeZone: string): LocalDay {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function toUtcMidnight(day: LocalDay): Date {
  if (!isLocalDay(day)) throw new RangeError(`Not a calendar day: "${day}"`);
  return new Date(`${day}T00:00:00Z`);
}

function fromUtcMidnight(date: Date): LocalDay {
  return date.toISOString().slice(0, 10);
}

/** The day `amount` days after (or before, if negative) `day`. */
export function addDays(day: LocalDay, amount: number): LocalDay {
  return fromUtcMidnight(new Date(toUtcMidnight(day).getTime() + amount * MS_PER_DAY));
}

/** Day of the week: 0 = Sunday … 6 = Saturday (same numbering as `settings.weekendDays`). */
export function dayOfWeek(day: LocalDay): number {
  return toUtcMidnight(day).getUTCDay();
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: LocalDay, to: LocalDay): number {
  return Math.round((toUtcMidnight(to).getTime() - toUtcMidnight(from).getTime()) / MS_PER_DAY);
}

/** Every day from `from` to `to`, both included. Empty when `to` is before `from`. */
export function eachDay(from: LocalDay, to: LocalDay): LocalDay[] {
  const count = daysBetween(from, to);
  return Array.from({ length: Math.max(count + 1, 0) }, (_, index) => addDays(from, index));
}

/** How far a time zone's wall clock is ahead of UTC at an instant, in milliseconds. */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const wall = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    value('hour'),
    value('minute'),
    value('second'),
  );
  return wall - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The instant a calendar day starts (local midnight) in a time zone. */
export function startOfLocalDay(day: LocalDay, timeZone: string): Date {
  const utcMidnight = toUtcMidnight(day).getTime();
  const firstGuess = utcMidnight - zoneOffsetMs(new Date(utcMidnight), timeZone);
  // A second pass corrects days on which the offset changes (daylight saving).
  return new Date(utcMidnight - zoneOffsetMs(new Date(firstGuess), timeZone));
}

/** The company week starts the day after its last weekend day (Saturday when Friday is off). */
export function weekStartOf(day: LocalDay, weekendDays: number[]): LocalDay {
  const start = (Math.max(...weekendDays, 0) + 1) % 7;
  return addDays(day, -((dayOfWeek(day) - start + 7) % 7));
}
