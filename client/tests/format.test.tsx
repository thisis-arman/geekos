import { describe, expect, it } from 'vitest';
import { formatDay, formatMoney } from '@/lib/format';
import { queryString } from '@/lib/api';

describe('formatting (NFR-21)', () => {
  it('shows days as "Fri 11 Dec"', () => {
    expect(formatDay('2026-12-11', { withYear: false })).toBe('Fri 11 Dec');
    expect(formatDay('2025-01-03', { withYear: true })).toBe('Fri 3 Jan 2025');
  });

  it('shows money with its currency', () => {
    expect(formatMoney(4500, 'AED')).toBe('AED 4,500');
  });
});

describe('queryString', () => {
  it('skips empty values', () => {
    expect(queryString({ a: 1, b: '', c: undefined, d: 'x y' })).toBe('?a=1&d=x+y');
    expect(queryString({})).toBe('');
  });
});
