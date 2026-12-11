import { type ScorecardStatus } from '../constants/growth';
import { type LocalDay } from '../domain/localDay';

export interface MeasureView {
  name: string;
  target: string;
  actual: string | null;
  unit: string | null;
  status: ScorecardStatus;
  note: string | null;
}

export interface ScorecardView {
  userId: string;
  period: string;
  measures: MeasureView[];
  canEdit: boolean;
  /** GOAL-01: the last 4 months, oldest first. */
  history: { period: string; onTrack: number; total: number }[];
}

export interface OneOnOneView {
  id: string;
  userId: string;
  authorId: string;
  metOnDay: LocalDay;
  goingWell: string;
  toWorkOn: string;
  actions: { text: string; taskId: string | null }[];
  nextOnDay: LocalDay | null;
  canEdit: boolean;
}

export type BadgeKey = 'streak' | 'on_time' | 'measures';

/** PPL-02 and BDG-01. */
export interface PersonProfile {
  userId: string;
  mission: string | null;
  responsibilities: string[];
  sitesOwned: string[];
  month: string;
  minutesBySite: { siteId: string | null; minutes: number }[];
  doneThisMonth: number;
  openTasks: number;
  /** Share of tasks with a due date done on or before their first due date, last 90 days; null when too few. */
  onTimePct: number | null;
  checkinStreak: number;
  badges: { key: BadgeKey; label: string }[];
  canSeeOneOnOnes: boolean;
  canEditScorecard: boolean;
}
