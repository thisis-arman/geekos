import { describe, expect, it } from 'vitest';
import { formatMinutes, toDecimalHours } from '../src';

describe('formatMinutes', () => {
  it.each([
    [0, '0m'],
    [45, '45m'],
    [60, '1h'],
    [450, '7h 30m'],
    [-90, '-1h 30m'],
  ])('formats %i minutes as %s', (minutes, expected) => {
    expect(formatMinutes(minutes)).toBe(expected);
  });
});

describe('toDecimalHours', () => {
  it('turns minutes into hours with two decimals', () => {
    expect(toDecimalHours(450)).toBe(7.5);
    expect(toDecimalHours(20)).toBe(0.33);
  });
});
