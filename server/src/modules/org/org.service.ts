/** Company setup: settings, departments, sites and holidays (ORG-01–06, BOARD-07). */
import {
  type DepartmentInput,
  type HolidayInput,
  type SiteHealth,
  type SiteInput,
  type UpdateSettingsInput,
} from '@geekos/shared';
import { AppError, errors } from '../../lib/errors';
import { oid, oidOrNull } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { diff, recordActivity } from '../activity/activity.service';
import { User } from '../people/user.model';
import { Counter } from '../platform/counter.model';
import { Department, type DepartmentDoc } from './department.model';
import { Holiday, type HolidayDoc } from './holiday.model';
import { canEditCompanySettings, canManageOrg, canSetSiteHealth } from './org.policy';
import { COMPANY_SETTINGS_ID, Settings, type SettingsDoc } from './settings.model';
import { clearSettingsCache, getSettings } from './settings.service';
import { Site, type SiteDoc } from './site.model';
import { Types } from 'mongoose';

const COMPANY_ENTITY_ID = new Types.ObjectId('000000000000000000000001');

export async function updateSettings(actor: Actor, input: UpdateSettingsInput): Promise<SettingsDoc> {
  if (!canEditCompanySettings(actor)) throw errors.forbidden('Only the Owner can change company settings.');
  const before = await getSettings();
  const updated = await Settings.findOneAndUpdate(
    { _id: COMPANY_SETTINGS_ID },
    { $set: input },
    { new: true, upsert: true, runValidators: true },
  ).lean();
  clearSettingsCache();
  if (!updated) throw new Error('Settings were not saved');
  await recordActivity({
    actorId: actor._id,
    action: 'settings.updated',
    entityType: 'settings',
    entityId: COMPANY_ENTITY_ID,
    summary: `${actor.name} changed company settings`,
    ...diff(before as unknown as Record<string, unknown>, input as Record<string, unknown>),
  });
  return updated;
}

async function assertActivePerson(id: string | null | undefined, field: string): Promise<void> {
  if (id && !(await User.exists({ _id: id, status: 'active' }))) {
    throw new AppError(400, 'VALIDATION_FAILED', 'Choose an active person.', { field });
  }
}

async function assertDepartment(id: string, field = 'departmentId'): Promise<DepartmentDoc> {
  const department = await Department.findById(id).lean();
  if (!department) throw new AppError(400, 'VALIDATION_FAILED', 'This department does not exist.', { field });
  return department;
}

// ── Departments (ORG-02) ────────────────────────────────────────────────────

export async function listDepartments(): Promise<DepartmentDoc[]> {
  return Department.find().sort({ order: 1, name: 1 }).lean();
}

export async function createDepartment(actor: Actor, input: DepartmentInput): Promise<DepartmentDoc> {
  if (!canManageOrg(actor)) throw errors.forbidden();
  if (await Department.exists({ code: input.code })) {
    throw new AppError(409, 'CONFLICT', `Code ${input.code} is already used.`, { field: 'code' });
  }
  await assertActivePerson(input.leadId, 'leadId');
  const department = await Department.create({ ...input, leadId: oidOrNull(input.leadId) });
  await recordActivity({
    actorId: actor._id,
    action: 'department.created',
    entityType: 'department',
    entityId: department._id,
    departmentId: department._id,
    summary: `${actor.name} added the ${department.name} department`,
  });
  return department.toObject();
}

export async function updateDepartment(
  actor: Actor,
  id: string,
  input: Partial<DepartmentInput>,
): Promise<DepartmentDoc> {
  if (!canManageOrg(actor)) throw errors.forbidden();
  const department = await Department.findById(id).lean();
  if (!department) throw errors.notFound('This department');
  if (input.code && input.code !== department.code) {
    // Task codes such as VG-12 must stay meaningful (TASK-02).
    if (await Counter.exists({ _id: `task:${department.code}`, seq: { $gt: 0 } })) {
      throw new AppError(409, 'CONFLICT', 'The code cannot change once the department has tasks.', {
        field: 'code',
      });
    }
    if (await Department.exists({ code: input.code }))
      throw new AppError(409, 'CONFLICT', `Code ${input.code} is already used.`, { field: 'code' });
  }
  await assertActivePerson(input.leadId, 'leadId');
  const changes = { ...input, ...(input.leadId !== undefined ? { leadId: oidOrNull(input.leadId) } : {}) };
  const updated = await Department.findByIdAndUpdate(id, { $set: changes }, { new: true }).lean();
  if (!updated) throw errors.notFound('This department');
  await recordActivity({
    actorId: actor._id,
    action: 'department.updated',
    entityType: 'department',
    entityId: department._id,
    departmentId: department._id,
    summary: `${actor.name} updated the ${updated.name} department`,
    ...diff(department as unknown as Record<string, unknown>, changes as Record<string, unknown>),
  });
  return updated;
}

export async function setDepartmentArchived(
  actor: Actor,
  id: string,
  archived: boolean,
): Promise<DepartmentDoc> {
  if (!canManageOrg(actor)) throw errors.forbidden();
  const updated = await Department.findByIdAndUpdate(
    id,
    { $set: { archivedAt: archived ? new Date() : null } },
    { new: true },
  ).lean();
  if (!updated) throw errors.notFound('This department');
  await recordActivity({
    actorId: actor._id,
    action: archived ? 'department.archived' : 'department.restored',
    entityType: 'department',
    entityId: updated._id,
    departmentId: updated._id,
    summary: `${actor.name} ${archived ? 'archived' : 'restored'} the ${updated.name} department`,
  });
  return updated;
}

// ── Sites (ORG-03) ──────────────────────────────────────────────────────────

export async function listSites(): Promise<SiteDoc[]> {
  return Site.find().sort({ domain: 1 }).lean();
}

export async function getSite(id: string): Promise<SiteDoc> {
  const site = await Site.findById(id).lean();
  if (!site) throw errors.notFound('This site');
  return site;
}

export async function createSite(actor: Actor, input: SiteInput): Promise<SiteDoc> {
  if (!canManageOrg(actor)) throw errors.forbidden();
  if (await Site.exists({ domain: input.domain }))
    throw new AppError(409, 'CONFLICT', 'This site is already listed.', { field: 'domain' });
  await assertDepartment(input.departmentId);
  await assertActivePerson(input.ownerId, 'ownerId');
  const site = await Site.create({
    ...input,
    departmentId: oid(input.departmentId),
    ownerId: oidOrNull(input.ownerId),
  });
  await recordActivity({
    actorId: actor._id,
    action: 'site.created',
    entityType: 'site',
    entityId: site._id,
    departmentId: site.departmentId,
    summary: `${actor.name} added ${site.domain}`,
  });
  return site.toObject();
}

export async function updateSite(actor: Actor, id: string, input: Partial<SiteInput>): Promise<SiteDoc> {
  if (!canManageOrg(actor)) throw errors.forbidden();
  const site = await getSite(id);
  if (input.domain && input.domain !== site.domain && (await Site.exists({ domain: input.domain }))) {
    throw new AppError(409, 'CONFLICT', 'This site is already listed.', { field: 'domain' });
  }
  if (input.departmentId) await assertDepartment(input.departmentId);
  await assertActivePerson(input.ownerId, 'ownerId');
  const changes: Record<string, unknown> = { ...input };
  if (input.departmentId) changes.departmentId = oid(input.departmentId);
  if (input.ownerId !== undefined) changes.ownerId = oidOrNull(input.ownerId);
  const updated = await Site.findByIdAndUpdate(id, { $set: changes }, { new: true }).lean();
  if (!updated) throw errors.notFound('This site');
  await recordActivity({
    actorId: actor._id,
    action: 'site.updated',
    entityType: 'site',
    entityId: site._id,
    departmentId: updated.departmentId,
    summary: `${actor.name} updated ${updated.domain}`,
    ...diff(site as unknown as Record<string, unknown>, input as Record<string, unknown>),
  });
  return updated;
}

export async function setSiteHealth(actor: Actor, id: string, health: SiteHealth): Promise<SiteDoc> {
  const site = await getSite(id);
  if (!canSetSiteHealth(actor, { departmentId: site.departmentId.toString() })) throw errors.forbidden();
  const updated = await Site.findByIdAndUpdate(id, { $set: { health } }, { new: true }).lean();
  if (!updated) throw errors.notFound('This site');
  await recordActivity({
    actorId: actor._id,
    action: 'site.health_changed',
    entityType: 'site',
    entityId: site._id,
    departmentId: site.departmentId,
    summary: `${actor.name} marked ${site.domain} as ${health.replace('_', ' ')}`,
    before: { health: site.health },
    after: { health },
  });
  return updated;
}

// ── Holidays (ORG-04) ───────────────────────────────────────────────────────

export async function listHolidays(range: { from: string; to: string }): Promise<HolidayDoc[]> {
  return Holiday.find({ day: { $gte: range.from, $lte: range.to } })
    .sort({ day: 1 })
    .lean();
}

export async function createHoliday(actor: Actor, input: HolidayInput): Promise<HolidayDoc> {
  if (!canManageOrg(actor)) throw errors.forbidden();
  if (await Holiday.exists({ day: input.day, scope: input.scope })) {
    throw new AppError(409, 'CONFLICT', 'There is already a holiday on this day for this group.', {
      field: 'day',
    });
  }
  const holiday = await Holiday.create(input);
  await recordActivity({
    actorId: actor._id,
    action: 'holiday.created',
    entityType: 'holiday',
    entityId: holiday._id,
    summary: `${actor.name} added the holiday ${holiday.name} on ${holiday.day}`,
  });
  return holiday.toObject();
}

export async function deleteHoliday(actor: Actor, id: string): Promise<void> {
  if (!canManageOrg(actor)) throw errors.forbidden();
  const holiday = await Holiday.findByIdAndDelete(id).lean();
  if (!holiday) throw errors.notFound('This holiday');
  await recordActivity({
    actorId: actor._id,
    action: 'holiday.deleted',
    entityType: 'holiday',
    entityId: holiday._id,
    summary: `${actor.name} removed the holiday ${holiday.name} on ${holiday.day}`,
    before: { day: holiday.day, name: holiday.name, scope: holiday.scope },
  });
}
