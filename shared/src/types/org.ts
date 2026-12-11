import { type SiteHealth } from '../constants/growth';
import { type Currency } from '../constants/money';
import { type LocalDay } from '../domain/localDay';
import { type MeView, type PersonSummary } from './people';

export interface SettingsView {
  name: string;
  logoUrl: string | null;
  defaultTimeZone: string;
  weekendDays: number[];
  hoursPerDay: number;
  monthlyCostHours: number;
  leadCurrency: Currency;
  payrollCurrency: Currency;
  timerCapMinutes: number;
  idlePromptMinutes: number;
  timeEntryLockHours: number;
  checkinReminderTime: string;
  digestTime: string;
  leaveCarryOverDays: number;
  /** Owner only (ORG-06); null for everyone else. */
  companyTarget: { current: string; target: string; note: string } | null;
}

export interface DepartmentView {
  id: string;
  name: string;
  code: string;
  color: string;
  leadId: string | null;
  order: number;
  archived: boolean;
}

export interface SiteView {
  id: string;
  domain: string;
  departmentId: string;
  ownerId: string | null;
  isClient: boolean;
  clientName: string | null;
  health: SiteHealth;
  note: string | null;
  active: boolean;
}

export interface HolidayView {
  id: string;
  day: LocalDay;
  name: string;
  scope: string;
}

/** GET /boot: everything the app shell needs, in one request (NFR-17). */
export interface BootView {
  me: MeView;
  settings: SettingsView;
  departments: DepartmentView[];
  sites: SiteView[];
  people: PersonSummary[];
}
