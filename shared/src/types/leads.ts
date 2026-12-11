import { type LeadSource, type LeadStageOutcome } from '../constants/growth';
import { type Currency } from '../constants/money';
import { type LocalDay } from '../domain/localDay';

export interface LeadStageView {
  key: string;
  label: string;
  outcome: LeadStageOutcome;
}

export interface PipelineView {
  departmentId: string;
  stages: LeadStageView[];
  canEdit: boolean;
}

export interface LeadView {
  id: string;
  departmentId: string;
  siteId: string | null;
  receivedDay: LocalDay;
  customer: { name: string; phone: string | null; email: string | null };
  area: string | null;
  job: string | null;
  value: { amount: number; currency: Currency } | null;
  partner: string | null;
  stageKey: string;
  outcome: LeadStageOutcome;
  ownerId: string | null;
  followUpDay: LocalDay | null;
  lastTouchedAt: string;
  source: LeadSource;
  note: string | null;
  /** LEAD-05: open and untouched for 3 days. */
  stale: boolean;
  followUpDue: boolean;
}

/** LEAD-03: one month at a glance. */
export interface LeadMonthView {
  month: string;
  newLeads: number;
  newLastMonth: number;
  partnerPct: number | null;
  won: number;
  wonValue: { amount: number; currency: Currency }[];
  winRate: number | null;
  byStage: { key: string; label: string; outcome: LeadStageOutcome; count: number }[];
  bySite: { siteId: string | null; count: number }[];
}
