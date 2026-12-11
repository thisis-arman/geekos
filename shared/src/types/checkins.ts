import { type LocalDay } from '../domain/localDay';

/** How a day counts for one person (ATT-01, CHK-03). */
export type DayKind = 'work' | 'off' | 'holiday' | 'leave';

export interface CheckinView {
  id: string;
  userId: string;
  day: LocalDay;
  doneText: string;
  todayText: string;
  blockers: string;
  submittedAt: string;
}

/** GET /checkins/me: today's check-in, or a draft pre-filled from yesterday and today (CHK-01). */
export interface MyCheckinView {
  day: LocalDay;
  checkin: CheckinView | null;
  draft: { doneText: string; todayText: string };
  streak: number;
  dayKind: DayKind;
}

/** CHK-02: one row of the team feed. */
export interface FeedRow {
  userId: string;
  checkin: CheckinView | null;
  dayKind: DayKind;
  /** Minutes logged on the previous working day. */
  minutesYesterday: number;
}

/** ATT-01/02: one person's week. */
export interface AttendanceRow {
  userId: string;
  days: { day: LocalDay; minutes: number; kind: DayKind; missing: boolean }[];
  totalMinutes: number;
  targetMinutes: number;
  dueThisWeek: number;
  doneThisWeek: number;
}

export interface AttendanceView {
  weekStart: LocalDay;
  days: LocalDay[];
  today: LocalDay;
  rows: AttendanceRow[];
}
