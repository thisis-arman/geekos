import { type Currency } from '../constants/money';
import { type NotificationChannel, type NotificationType } from '../constants/notifications';
import { type Role, type UserStatus } from '../constants/roles';
import { type LocalDay } from '../domain/localDay';

export type NotificationPrefs = Partial<Record<NotificationType, Record<NotificationChannel, boolean>>>;

/** A person as anyone signed in may see them (directory, pickers, avatars). */
export interface PersonSummary {
  id: string;
  name: string;
  initials: string;
  role: Role;
  title: string | null;
  departmentId: string | null;
  status: UserStatus;
}

/** A person with the work settings Owners, Admins and the person themselves can see. */
export interface PersonView extends PersonSummary {
  email: string;
  timeZone: string;
  weeklyMinutes: number;
  workDays: number[];
  annualLeaveDays: number;
  holidayGroups: string[];
  mission: string | null;
  responsibilities: string[];
  mfaEnabled: boolean;
  lastSeenAt: string | null;
  createdAt: string;
}

/** The signed-in person, returned by /auth/me and after sign-in. */
export interface MeView extends PersonView {
  mustChangePassword: boolean;
  /** The Owner must turn on two-step sign-in before using the app (AUTH-07). */
  mustSetUpMfa: boolean;
  notificationPrefs: NotificationPrefs;
}

export interface MoneyView {
  amount: number;
  currency: Currency;
}

/** GRW-01: only the Owner and the person see this. */
export interface CompensationView {
  userId: string;
  salary: MoneyView | null;
  salaryCap: MoneyView | null;
  capByDay: LocalDay | null;
  growthNote: string | null;
}

export type LoginResult = { status: 'signed_in'; me: MeView } | { status: 'mfa_required' };

export interface MfaSetupView {
  secret: string;
  otpauthUrl: string;
  /** QR code to scan with an authenticator app, as an SVG string. */
  qrSvg: string;
}

export interface SessionView {
  id: string;
  userAgent: string | null;
  lastUsedAt: string;
  createdAt: string;
  current: boolean;
}
