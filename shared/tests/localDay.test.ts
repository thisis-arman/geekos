import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayOfWeek,
  daysBetween,
  eachDay,
  isLocalDay,
  isValidTimeZone,
  startOfLocalDay,
  toLocalDay,
} from '../src';

describe('isLocalDay', () => {
  it('accepts real calendar days', () => {
    expect(isLocalDay('2026-12-14')).toBe(true);
    expect(isLocalDay('2028-02-29')).toBe(true);
  });

  it('rejects impossible days and other formats', () => {
    expect(isLocalDay('2026-02-30')).toBe(false);
    expect(isLocalDay('2026-2-3')).toBe(false);
    expect(isLocalDay('14/12/2026')).toBe(false);
    expect(isLocalDay('')).toBe(false);
  });
});

describe('toLocalDay', () => {
  // 20:30 UTC on 10 Dec is already 11 Dec in Dhaka (UTC+6) but still 10 Dec in Dubai (UTC+4)
  // until 20:00 UTC; this is defect A2 in the requirements.
  const instant = new Date('2026-12-10T20:30:00Z');

  it('uses the given time zone, not the machine one', () => {
    expect(toLocalDay(instant, 'Asia/Dhaka')).toBe('2026-12-11');
    expect(toLocalDay(instant, 'Asia/Dubai')).toBe('2026-12-11');
    expect(toLocalDay(new Date('2026-12-10T19:30:00Z'), 'Asia/Dubai')).toBe('2026-12-10');
    expect(toLocalDay(instant, 'UTC')).toBe('2026-12-10');
  });
});

describe('day arithmetic', () => {
  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('counts days between two dates', () => {
    expect(daysBetween('2026-12-01', '2026-12-11')).toBe(10);
    expect(daysBetween('2026-12-11', '2026-12-01')).toBe(-10);
  });

  it('lists every day in a range, both ends included', () => {
    expect(eachDay('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(eachDay('2026-12-02', '2026-12-01')).toEqual([]);
  });

  it('numbers weekdays from Sunday = 0', () => {
    expect(dayOfWeek('2026-12-11')).toBe(5); // a Friday
  });

  it('refuses to do arithmetic on something that is not a day', () => {
    expect(() => addDays('2026-13-01', 1)).toThrow(RangeError);
  });
});

describe('isValidTimeZone', () => {
  it('knows IANA zones and rejects made-up ones', () => {
    expect(isValidTimeZone('Asia/Dhaka')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });
});

describe('startOfLocalDay', () => {
  it('finds local midnight', () => {
    expect(startOfLocalDay('2026-12-11', 'Asia/Dhaka').toISOString()).toBe('2026-12-10T18:00:00.000Z');
    expect(startOfLocalDay('2026-12-11', 'Asia/Dubai').toISOString()).toBe('2026-12-10T20:00:00.000Z');
    expect(startOfLocalDay('2026-07-01', 'Europe/London').toISOString()).toBe('2026-06-30T23:00:00.000Z');
  });
});
