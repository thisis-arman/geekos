/**
 * People: directory, accounts, per-person settings and private pay data
 * (AUTH-05, AUTH-08, ORG-05, PPL-01, GRW-01).
 */
import {
  MINOR_UNITS,
  type CompensationInput,
  type CreatePersonInput,
  type UpdateMeInput,
  type UpdatePersonInput,
} from '@geekos/shared';
import { type ClientSession, type Types } from 'mongoose';
import { AppError, errors } from '../../lib/errors';
import { oid } from '../../lib/ids';
import { withTransaction } from '../../lib/transaction';
import { type Actor } from '../../types/actor';
import { diff, recordActivity } from '../activity/activity.service';
import { assertStrongPassword, hashPassword } from '../auth/passwords';
import { Session } from '../auth/session.model';
import { Department } from '../org/department.model';
import { getSettings } from '../org/settings.service';
import { Compensation } from './compensation.model';
import {
  canAdministerPerson,
  canAssignRole,
  canEditCompensation,
  canManagePeople,
  canSeeCompensation,
  isOwnerOrAdmin,
} from './people.policy';
import { User, type UserDoc } from './user.model';

/**
 * Other modules react to a deactivation inside the same transaction (the time module stops
 * the person's timer). Registering a hook avoids people depending on every other module.
 */
type DeactivationHook = (userId: Types.ObjectId, session: ClientSession) => Promise<void>;
const deactivationHooks: DeactivationHook[] = [];
export function onUserDeactivated(hook: DeactivationHook): void {
  deactivationHooks.push(hook);
}

async function findPersonOr404(id: string): Promise<UserDoc> {
  const user = await User.findById(id).lean();
  if (!user) throw errors.notFound('This person');
  return user;
}

async function assertDepartmentExists(departmentId: string | null | undefined): Promise<void> {
  if (!departmentId) return;
  if (!(await Department.exists({ _id: departmentId }))) {
    throw new AppError(400, 'VALIDATION_FAILED', 'This department does not exist.', {
      field: 'departmentId',
    });
  }
}

/** Refuses a change that would leave no active Owner. */
async function assertAnotherActiveOwner(userId: Types.ObjectId, session?: ClientSession): Promise<void> {
  const others = await User.countDocuments({ role: 'owner', status: 'active', _id: { $ne: userId } }).session(
    session ?? null,
  );
  if (others === 0) throw new AppError(409, 'LAST_OWNER', 'GeekOS needs at least one active Owner.');
}

export async function listPeople(
  actor: Actor,
  query: { status: 'active' | 'inactive' | 'all'; departmentId?: string | undefined },
): Promise<UserDoc[]> {
  const status = isOwnerOrAdmin(actor) ? query.status : 'active';
  return User.find({
    ...(status === 'all' ? {} : { status }),
    ...(query.departmentId ? { departmentId: oid(query.departmentId) } : {}),
  })
    .sort({ name: 1 })
    .lean();
}

export async function getPerson(_actor: Actor, id: string): Promise<UserDoc> {
  return findPersonOr404(id);
}

export async function getMe(actor: Actor): Promise<UserDoc> {
  return findPersonOr404(actor.id);
}

/** AUTH-05: the person must choose their own password at first sign-in. */
export async function createPerson(actor: Actor, input: CreatePersonInput): Promise<UserDoc> {
  if (!canManagePeople(actor)) throw errors.forbidden();
  if (!canAssignRole(actor, null, input.role))
    throw errors.forbidden('Only the Owner can add Owners or Admins.');
  if (await User.exists({ email: input.email })) {
    throw new AppError(409, 'EMAIL_TAKEN', 'Someone already uses this email.', { field: 'email' });
  }
  await assertDepartmentExists(input.departmentId);
  assertStrongPassword(input.temporaryPassword, input);
  const settings = await getSettings();
  const { temporaryPassword, departmentId, ...fields } = input;
  const passwordHash = await hashPassword(temporaryPassword);

  return withTransaction(async (session) => {
    const [user] = await User.create(
      [
        {
          ...fields,
          departmentId: departmentId ? oid(departmentId) : null,
          timeZone: fields.timeZone ?? settings.defaultTimeZone,
          workDays:
            fields.workDays ?? [0, 1, 2, 3, 4, 5, 6].filter((day) => !settings.weekendDays.includes(day)),
          passwordHash,
          mustChangePassword: true,
        },
      ],
      { session },
    );
    if (!user) throw new Error('User was not created');
    await recordActivity(
      {
        actorId: actor._id,
        action: 'person.created',
        entityType: 'user',
        entityId: user._id,
        departmentId: user.departmentId,
        summary: `${actor.name} added ${user.name} as ${user.role}`,
      },
      session,
    );
    return user.toObject();
  });
}

export async function updatePerson(actor: Actor, id: string, input: UpdatePersonInput): Promise<UserDoc> {
  const target = await findPersonOr404(id);
  if (!canAdministerPerson(actor, { id, role: target.role })) throw errors.forbidden();
  if (input.role && input.role !== target.role && !canAssignRole(actor, target.role, input.role)) {
    throw errors.forbidden('Only the Owner can give or take away the Owner and Admin roles.');
  }
  if (input.email && input.email !== target.email && (await User.exists({ email: input.email }))) {
    throw new AppError(409, 'EMAIL_TAKEN', 'Someone already uses this email.', { field: 'email' });
  }
  await assertDepartmentExists(input.departmentId);
  const { departmentId, ...fields } = input;
  const changes = {
    ...fields,
    ...(departmentId !== undefined ? { departmentId: departmentId ? oid(departmentId) : null } : {}),
  };

  return withTransaction(async (session) => {
    if (target.role === 'owner' && input.role && input.role !== 'owner')
      await assertAnotherActiveOwner(target._id, session);
    const updated = await User.findByIdAndUpdate(
      target._id,
      { $set: changes },
      { new: true, runValidators: true, session },
    ).lean();
    if (!updated) throw errors.notFound('This person');
    const change = diff(target as unknown as Record<string, unknown>, changes as Record<string, unknown>);
    await recordActivity(
      {
        actorId: actor._id,
        action: 'person.updated',
        entityType: 'user',
        entityId: target._id,
        departmentId: updated.departmentId,
        summary: `${actor.name} updated ${updated.name}`,
        ...change,
      },
      session,
    );
    return updated;
  });
}

/** AUTH-08: blocks sign-in, ends sessions and (through hooks) stops the timer; history stays. */
export async function deactivatePerson(actor: Actor, id: string): Promise<UserDoc> {
  const target = await findPersonOr404(id);
  if (!canAdministerPerson(actor, { id, role: target.role })) throw errors.forbidden();
  if (target.status === 'inactive') return target;

  return withTransaction(async (session) => {
    if (target.role === 'owner') await assertAnotherActiveOwner(target._id, session);
    const updated = await User.findByIdAndUpdate(
      target._id,
      { $set: { status: 'inactive' } },
      { new: true, session },
    ).lean();
    await Session.deleteMany({ userId: target._id }, { session });
    for (const hook of deactivationHooks) await hook(target._id, session);
    await recordActivity(
      {
        actorId: actor._id,
        action: 'person.deactivated',
        entityType: 'user',
        entityId: target._id,
        departmentId: target.departmentId,
        summary: `${actor.name} deactivated ${target.name}`,
      },
      session,
    );
    if (!updated) throw errors.notFound('This person');
    return updated;
  });
}

export async function reactivatePerson(actor: Actor, id: string): Promise<UserDoc> {
  const target = await findPersonOr404(id);
  if (!canAdministerPerson(actor, { id, role: target.role })) throw errors.forbidden();
  const updated = await User.findByIdAndUpdate(
    target._id,
    { $set: { status: 'active', failedLoginCount: 0, lockedUntil: null } },
    { new: true },
  ).lean();
  await recordActivity({
    actorId: actor._id,
    action: 'person.reactivated',
    entityType: 'user',
    entityId: target._id,
    departmentId: target.departmentId,
    summary: `${actor.name} reactivated ${target.name}`,
  });
  if (!updated) throw errors.notFound('This person');
  return updated;
}

/** An admin sets a temporary password; the person must change it at the next sign-in. */
export async function setTemporaryPassword(
  actor: Actor,
  id: string,
  temporaryPassword: string,
): Promise<void> {
  const target = await findPersonOr404(id);
  if (actor.id === id || !canAdministerPerson(actor, { id, role: target.role })) throw errors.forbidden();
  assertStrongPassword(temporaryPassword, target);
  const passwordHash = await hashPassword(temporaryPassword);
  await withTransaction(async (session) => {
    await User.updateOne(
      { _id: target._id },
      { $set: { passwordHash, mustChangePassword: true, failedLoginCount: 0, lockedUntil: null } },
      { session },
    );
    await Session.deleteMany({ userId: target._id }, { session });
    await recordActivity(
      {
        actorId: actor._id,
        action: 'person.password_set',
        entityType: 'user',
        entityId: target._id,
        departmentId: target.departmentId,
        summary: `${actor.name} set a temporary password for ${target.name}`,
      },
      session,
    );
  });
}

export async function updateMe(actor: Actor, input: UpdateMeInput): Promise<UserDoc> {
  const set: Record<string, unknown> = {};
  if (input.timeZone) set.timeZone = input.timeZone;
  for (const [type, prefs] of Object.entries(input.notificationPrefs ?? {}))
    set[`notificationPrefs.${type}`] = prefs;
  const updated = await User.findByIdAndUpdate(actor._id, { $set: set }, { new: true }).lean();
  if (!updated) throw errors.notFound('This person');
  return updated;
}

/** GRW-01: 404 for anyone else, so it does not reveal whether pay data exists. */
export async function getCompensation(actor: Actor, userId: string) {
  if (!canSeeCompensation(actor, userId)) throw errors.notFound('This page');
  await findPersonOr404(userId);
  return Compensation.findOne({ userId: oid(userId) }).lean();
}

export async function setCompensation(actor: Actor, userId: string, input: CompensationInput) {
  if (!canEditCompensation(actor)) throw errors.notFound('This page');
  const person = await findPersonOr404(userId);
  const toMinor = (money: CompensationInput['salary']) =>
    money
      ? { amountMinor: Math.round(money.amount * MINOR_UNITS[money.currency]), currency: money.currency }
      : null;
  const doc = await Compensation.findOneAndUpdate(
    { userId: person._id },
    {
      $set: {
        salary: toMinor(input.salary),
        salaryCap: toMinor(input.salaryCap),
        capByDay: input.capByDay,
        growthNote: input.growthNote,
      },
    },
    { upsert: true, new: true, runValidators: true },
  ).lean();
  // Amounts are private: the log records that pay changed, not the numbers.
  await recordActivity({
    actorId: actor._id,
    action: 'compensation.updated',
    entityType: 'user',
    entityId: person._id,
    summary: `${actor.name} updated ${person.name}'s growth path`,
  });
  return doc;
}

/** Everyone, active or not, for showing names next to history (an inactive person's past work still has an author). */
export async function listAllPeopleForDisplay(): Promise<UserDoc[]> {
  return User.find().sort({ name: 1 }).lean();
}
