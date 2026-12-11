import { type SiteHealth } from '../constants/growth';
import { type LocalDay } from '../domain/localDay';

export interface SiteWeekNumbers {
  weekStartDay: LocalDay;
  sessions: number | null;
  orders: number | null;
  leads: number | null;
  note: string | null;
}

/** SITE-01–03: every site in scope for one week. */
export interface SiteWeeksView {
  weekStartDay: LocalDay;
  filled: number;
  total: number;
  rows: {
    siteId: string;
    health: SiteHealth;
    canEnter: boolean;
    week: SiteWeekNumbers | null;
    previous: SiteWeekNumbers | null;
    /** SITE-02: the last 12 weeks, oldest first (null where not filled). */
    trend: { weekStartDay: LocalDay; orders: number | null; leads: number | null }[];
  }[];
}

/** SITE-05 */
export interface SitePageView {
  siteId: string;
  health: SiteHealth;
  canEnter: boolean;
  history: SiteWeekNumbers[];
  minutesByWeek: { weekStartDay: LocalDay; minutes: number }[];
  openTasks: { id: string; code: string; title: string; status: string; dueDay: LocalDay | null }[];
  doneTasks: { id: string; code: string; title: string; doneAt: string }[];
}

export interface CsLogView {
  day: LocalDay;
  chats: number;
  firstReplyMinutes: number | null;
  ordersConfirmed: number;
  complaints: number;
}

/** SITE-04: the team's customer service for a week. */
export interface CsWeekView {
  weekStartDay: LocalDay;
  rows: {
    userId: string;
    days: number;
    chats: number;
    averageFirstReply: number | null;
    ordersConfirmed: number;
    complaints: number;
  }[];
}
