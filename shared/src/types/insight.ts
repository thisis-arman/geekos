import { type SiteHealth } from '../constants/growth';
import { type LocalDay } from '../domain/localDay';

/** CMD-01: the Command Center. */
export interface CommandCenterView {
  from: LocalDay;
  to: LocalDay;
  departmentId: string | null;
  /** Minutes per department per day, against the team plan (hours per working day × people). */
  hoursByDay: { day: LocalDay; byDepartment: Record<string, number>; planMinutes: number }[];
  totals: {
    loggedMinutes: number;
    planMinutes: number;
    done: number;
    due: number;
    overdue: number;
    waitingReview: number;
    staleReview: number;
  };
  sites: Record<SiteHealth, number>;
  teamNow: {
    userId: string;
    dayKind: 'work' | 'off' | 'holiday' | 'leave';
    checkedIn: boolean;
    todayMinutes: number;
    timer: { taskId: string; code: string; title: string; startedAt: string } | null;
  }[];
  departments: {
    departmentId: string;
    loggedMinutes: number;
    planMinutes: number;
    open: number;
    overdue: number;
    waitingReview: number;
    needsAttention: boolean;
    reasons: string[];
  }[];
  companyTarget: { current: string; target: string; note: string } | null;
}

/** REP-01–04: one report for a range. */
export interface ReportView {
  from: LocalDay;
  to: LocalDay;
  departmentId: string | null;
  /** REP-02: per day, or per week when the range is over 14 days. */
  buckets: { label: string; from: LocalDay; to: LocalDay }[];
  timesheet: { userId: string; minutes: number[]; total: number }[];
  byDepartment: { departmentId: string; minutes: number }[];
  byPerson: { userId: string; minutes: number }[];
  /** `cost` is only filled for the Owner: each person's salary ÷ their monthly hours. */
  bySite: { siteId: string | null; minutes: number; cost: { amount: number; currency: string } | null }[];
  kpis: {
    loggedMinutes: number;
    capacityMinutes: number;
    done: number;
    due: number;
    onTimePct: number | null;
    averageDayMinutes: number | null;
  };
}

/** REP-06: a month's work on one client site. */
export interface ClientReportView {
  siteId: string;
  month: string;
  minutes: number;
  byPerson: { userId: string; minutes: number }[];
  done: { id: string; code: string; title: string; doneDay: LocalDay }[];
  numbers: { label: string; value: string }[];
}

/** WALL-01: the TV screen. Names only, no pay or private notes. */
export interface WallView {
  day: LocalDay;
  generatedAt: string;
  working: {
    userId: string;
    name: string;
    initials: string;
    departmentId: string | null;
    code: string;
    title: string;
    startedAt: string;
  }[];
  departments: { departmentId: string; name: string; color: string; minutes: number; done: number }[];
  alerts: { kind: 'overdue' | 'stale_review' | 'site_behind' | 'no_checkin'; text: string }[];
  /** Customer service today (SITE-*); empty until the CS log is filled. */
  customerService: { label: string; value: string }[];
}

export interface WallLinkStatus {
  active: boolean;
  createdAt: string | null;
}
