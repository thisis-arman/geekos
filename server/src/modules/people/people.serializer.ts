/** Response shapes for people. Only whitelisted fields leave the server. */
import {
  MINOR_UNITS,
  type CompensationView,
  type MeView,
  type PersonSummary,
  type PersonView,
} from '@geekos/shared';
import { idString } from '../../lib/ids';
import { type CompensationDoc, type StoredMoney } from './compensation.model';
import { type UserDoc } from './user.model';

export function toPersonSummary(user: UserDoc): PersonSummary {
  return {
    id: user._id.toString(),
    name: user.name,
    initials: user.initials,
    role: user.role,
    title: user.title,
    departmentId: idString(user.departmentId),
    status: user.status,
  };
}

export function toPersonView(user: UserDoc): PersonView {
  return {
    ...toPersonSummary(user),
    email: user.email,
    timeZone: user.timeZone,
    weeklyMinutes: user.weeklyMinutes,
    workDays: user.workDays,
    annualLeaveDays: user.annualLeaveDays,
    holidayGroups: user.holidayGroups,
    mission: user.mission,
    responsibilities: user.responsibilities,
    mfaEnabled: user.mfa.enabled,
    lastSeenAt: user.lastSeenAt?.toISOString() ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toMeView(user: UserDoc, setupRequired: 'password' | 'mfa' | null): MeView {
  return {
    ...toPersonView(user),
    mustChangePassword: setupRequired === 'password' || user.mustChangePassword,
    mustSetUpMfa: setupRequired === 'mfa',
    notificationPrefs: user.notificationPrefs ?? {},
  };
}

function toMoney(money: StoredMoney | null) {
  return money ? { amount: money.amountMinor / MINOR_UNITS[money.currency], currency: money.currency } : null;
}

export function toCompensationView(userId: string, doc: CompensationDoc | null): CompensationView {
  return {
    userId,
    salary: toMoney(doc?.salary ?? null),
    salaryCap: toMoney(doc?.salaryCap ?? null),
    capByDay: doc?.capByDay ?? null,
    growthNote: doc?.growthNote ?? null,
  };
}
