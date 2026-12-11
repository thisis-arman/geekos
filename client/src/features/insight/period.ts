import { addDays, monthOf, weekStartOf, type LocalDay } from '@geekos/shared';

export type PeriodKind = 'week' | 'month' | 'custom';

export function periodRange(
  kind: Exclude<PeriodKind, 'custom'>,
  anchor: LocalDay,
  weekendDays: number[],
): { from: LocalDay; to: LocalDay } {
  if (kind === 'week') {
    const from = weekStartOf(anchor, weekendDays);
    return { from, to: addDays(from, 6) };
  }
  const from = `${monthOf(anchor)}-01` as LocalDay;
  return { from, to: addDays(`${monthOf(addDays(from, 31))}-01` as LocalDay, -1) };
}

/** Moves the anchor one period back (-1) or forward (+1). */
export function shiftAnchor(kind: Exclude<PeriodKind, 'custom'>, anchor: LocalDay, step: 1 | -1): LocalDay {
  if (kind === 'week') return addDays(anchor, 7 * step);
  const from = `${monthOf(anchor)}-01` as LocalDay;
  return step === 1 ? addDays(from, 32) : addDays(from, -1);
}
