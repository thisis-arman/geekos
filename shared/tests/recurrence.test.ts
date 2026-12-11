import { describe, expect, it } from 'vitest';
import { firstRunOnOrAfter, nextRunAfter } from '../src/domain/recurrence';

// 2026-12-11 is a Friday (weekday 5).
describe('recurrence (TPL-01)', () => {
  it('skips weekend days for "every work day"', () => {
    expect(firstRunOnOrAfter({ kind: 'workdays' }, '2026-12-11', [5])).toBe('2026-12-12');
    expect(nextRunAfter({ kind: 'workdays' }, '2026-12-10', [5])).toBe('2026-12-12');
  });
  it('finds the next weekday and month day', () => {
    expect(firstRunOnOrAfter({ kind: 'weekly', weekday: 0 }, '2026-12-11', [5])).toBe('2026-12-13');
    expect(nextRunAfter({ kind: 'weekly', weekday: 0 }, '2026-12-13', [5])).toBe('2026-12-20');
    expect(firstRunOnOrAfter({ kind: 'monthly', monthDay: 5 }, '2026-12-11', [5])).toBe('2027-01-05');
    expect(firstRunOnOrAfter({ kind: 'none' }, '2026-12-11', [5])).toBeNull();
  });
});
