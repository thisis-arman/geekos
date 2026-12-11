/**
 * Durations are stored as whole minutes. These helpers format them the two ways the
 * requirements ask for: "7h 30m" on cards and 7.5 in tables and CSV files.
 */

/** 450 → "7h 30m", 45 → "45m", 120 → "2h", 0 → "0m". */
export function formatMinutes(totalMinutes: number): string {
  const sign = totalMinutes < 0 ? '-' : '';
  const minutes = Math.abs(Math.round(totalMinutes));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${sign}${rest}m`;
  if (rest === 0) return `${sign}${hours}h`;
  return `${sign}${hours}h ${rest}m`;
}

/** 450 → 7.5, rounded to two decimals for tables and CSV. */
export function toDecimalHours(totalMinutes: number): number {
  return Math.round((totalMinutes / 60) * 100) / 100;
}
