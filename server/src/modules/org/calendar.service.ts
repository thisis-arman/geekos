/**
 * The work calendar: for each person and day, is it a working day, a day off, a holiday, or
 * leave? Streaks (CHK-03), the attendance grid (ATT-01) and leave day counts (LEAVE-01) use it.
 * Leave lives in its own module and plugs in through setLeaveSource.
 */
import { dayOfWeek, eachDay, type DayKind, type LocalDay } from '@geekos/shared';
import { type Types } from 'mongoose';
import { Holiday } from './holiday.model';

export interface CalendarPerson {
  _id: Types.ObjectId;
  workDays: number[];
  holidayGroups: string[];
}

/** Approved leave days per person id. */
type LeaveSource = (
  userIds: Types.ObjectId[],
  from: LocalDay,
  to: LocalDay,
) => Promise<Map<string, Set<LocalDay>>>;
let leaveSource: LeaveSource = async () => new Map();
export function setLeaveSource(source: LeaveSource): void {
  leaveSource = source;
}

export interface Calendar {
  kind(person: CalendarPerson, day: LocalDay): DayKind;
  holidayName(person: CalendarPerson, day: LocalDay): string | null;
}

/** Loads holidays and leave for a range once, then answers per person and day. */
export async function loadCalendar(
  people: CalendarPerson[],
  from: LocalDay,
  to: LocalDay,
): Promise<Calendar> {
  const [holidays, leave] = await Promise.all([
    Holiday.find({ day: { $gte: from, $lte: to } }).lean(),
    leaveSource(
      people.map((person) => person._id),
      from,
      to,
    ),
  ]);
  const holidayName = (person: CalendarPerson, day: LocalDay) =>
    holidays.find(
      (holiday) =>
        holiday.day === day && (holiday.scope === 'all' || person.holidayGroups.includes(holiday.scope)),
    )?.name ?? null;
  return {
    holidayName,
    kind(person, day) {
      if (!person.workDays.includes(dayOfWeek(day))) return 'off';
      if (holidayName(person, day)) return 'holiday';
      if (leave.get(person._id.toString())?.has(day)) return 'leave';
      return 'work';
    },
  };
}

/** Working days between two days, inclusive, for one person (used to count leave). */
export async function workingDays(person: CalendarPerson, from: LocalDay, to: LocalDay): Promise<LocalDay[]> {
  const holidays = await Holiday.find({ day: { $gte: from, $lte: to } }).lean();
  return eachDay(from, to).filter(
    (day) =>
      person.workDays.includes(dayOfWeek(day)) &&
      !holidays.some(
        (holiday) =>
          holiday.day === day && (holiday.scope === 'all' || person.holidayGroups.includes(holiday.scope)),
      ),
  );
}
