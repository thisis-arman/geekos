import { type DepartmentView, type HolidayView, type SettingsView, type SiteView } from '@geekos/shared';
import { idString } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { type DepartmentDoc } from './department.model';
import { type HolidayDoc } from './holiday.model';
import { type SettingsDoc } from './settings.model';
import { type SiteDoc } from './site.model';

export function toSettingsView(settings: SettingsDoc, actor: Pick<Actor, 'role'>): SettingsView {
  return {
    name: settings.name,
    logoUrl: settings.logoUrl,
    defaultTimeZone: settings.defaultTimeZone,
    weekendDays: settings.weekendDays,
    hoursPerDay: settings.hoursPerDay,
    monthlyCostHours: settings.monthlyCostHours,
    leadCurrency: settings.leadCurrency,
    payrollCurrency: settings.payrollCurrency,
    timerCapMinutes: settings.timerCapMinutes,
    idlePromptMinutes: settings.idlePromptMinutes,
    timeEntryLockHours: settings.timeEntryLockHours,
    checkinReminderTime: settings.checkinReminderTime,
    digestTime: settings.digestTime,
    leaveCarryOverDays: settings.leaveCarryOverDays,
    // ORG-06: the company target is for the Owner only.
    companyTarget: actor.role === 'owner' ? settings.companyTarget : null,
  };
}

export function toDepartmentView(department: DepartmentDoc): DepartmentView {
  return {
    id: department._id.toString(),
    name: department.name,
    code: department.code,
    color: department.color,
    leadId: idString(department.leadId),
    order: department.order,
    archived: department.archivedAt !== null,
  };
}

export function toSiteView(site: SiteDoc): SiteView {
  return {
    id: site._id.toString(),
    domain: site.domain,
    departmentId: site.departmentId.toString(),
    ownerId: idString(site.ownerId),
    isClient: site.isClient,
    clientName: site.clientName,
    health: site.health,
    note: site.note,
    active: site.active,
  };
}

export function toHolidayView(holiday: HolidayDoc): HolidayView {
  return { id: holiday._id.toString(), day: holiday.day, name: holiday.name, scope: holiday.scope };
}
