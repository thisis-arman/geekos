/**
 * Leave (LEAVE-01–05). People ask; the Owner or an Admin decides. Owners and Admins can book
 * leave for someone else, which is approved at once. Nobody decides their own request.
 */
import {
  eachDay,
  type LeaveBalance,
  type LeaveView,
  type LocalDay,
  type RequestLeaveInput,
  type LeaveStatus,
} from '@geekos/shared';
import { type QueryFilter, type Types } from 'mongoose';
import { AppError, errors } from '../../lib/errors';
import { emit } from '../../lib/events';
import { oid, sameId } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { recordActivity } from '../activity/activity.service';
import { getSettings, workingDays } from '../org';
import { isOwnerOrAdmin } from '../people/people.policy';
import { User } from '../people/user.model';
import { Leave, type LeaveDoc } from './leave.model';

const ACTIVE = ['pending', 'approved'] as const;

export function canDecide(actor: Actor, leave: Pick<LeaveDoc, 'userId' | 'status'>): boolean {
  return leave.status === 'pending' && isOwnerOrAdmin(actor) && !sameId(leave.userId, actor._id);
}

export function canCancel(actor: Actor, leave: Pick<LeaveDoc, 'userId' | 'status'>): boolean {
  if (leave.status === 'declined' || leave.status === 'cancelled') return false;
  if (isOwnerOrAdmin(actor)) return true;
  return sameId(leave.userId, actor._id) && leave.status === 'pending';
}

export function toLeaveView(actor: Actor, leave: LeaveDoc): LeaveView {
  return {
    id: leave._id.toString(),
    userId: leave.userId.toString(),
    requestedById: leave.requestedById.toString(),
    startDay: leave.startDay,
    endDay: leave.endDay,
    kind: leave.kind,
    workingDays: leave.workingDays,
    status: leave.status,
    note: leave.note,
    decidedById: leave.decidedById?.toString() ?? null,
    decidedAt: leave.decidedAt?.toISOString() ?? null,
    decisionNote: leave.decisionNote,
    createdAt: leave.createdAt.toISOString(),
    canCancel: canCancel(actor, leave),
    canDecide: canDecide(actor, leave),
  };
}

async function personFor(id: Types.ObjectId) {
  const person = await User.findOne(
    { _id: id, status: 'active' },
    { name: 1, workDays: 1, holidayGroups: 1, annualLeaveDays: 1 },
  ).lean();
  if (!person) throw errors.notFound('This person');
  return person;
}

export async function requestLeave(actor: Actor, input: RequestLeaveInput): Promise<LeaveDoc> {
  const forSomeoneElse = input.userId !== undefined && !sameId(input.userId, actor._id);
  if (forSomeoneElse && !isOwnerOrAdmin(actor))
    throw errors.forbidden('Only the Owner or an Admin can book leave for someone else.');
  const person = await personFor(forSomeoneElse ? oid(input.userId ?? '') : actor._id);
  const days = await workingDays(person, input.startDay, input.endDay);
  if (days.length === 0)
    throw new AppError(400, 'VALIDATION_FAILED', 'Those days are all days off or holidays.');
  const overlap = await Leave.exists({
    userId: person._id,
    status: { $in: ACTIVE },
    startDay: { $lte: input.endDay },
    endDay: { $gte: input.startDay },
  });
  if (overlap) throw new AppError(409, 'CONFLICT', 'There is already leave booked on some of these days.');

  const approvedAtOnce = forSomeoneElse || actor.role === 'owner';
  const leave = await Leave.create({
    userId: person._id,
    requestedById: actor._id,
    startDay: input.startDay,
    endDay: input.endDay,
    kind: input.kind,
    workingDays: days.length,
    note: input.note ?? null,
    status: approvedAtOnce ? 'approved' : 'pending',
    ...(approvedAtOnce ? { decidedById: actor._id, decidedAt: new Date() } : {}),
  });
  await recordActivity({
    actorId: actor._id,
    action: 'leave.requested',
    entityType: 'leave',
    entityId: leave._id,
    summary: `${actor.name}: leave ${input.startDay} – ${input.endDay} for ${person.name}`,
    after: { status: leave.status, workingDays: days.length },
  });
  if (!approvedAtOnce)
    await emit('leave.requested', {
      leaveId: leave._id,
      userId: person._id,
      userName: person.name,
      startDay: leave.startDay,
      endDay: leave.endDay,
      workingDays: days.length,
    });
  return leave.toObject();
}

async function visibleLeave(actor: Actor, id: string): Promise<LeaveDoc> {
  const leave = await Leave.findById(oid(id)).lean();
  if (!leave || (!isOwnerOrAdmin(actor) && !sameId(leave.userId, actor._id)))
    throw errors.notFound('This leave request');
  return leave;
}

export async function decideLeave(
  actor: Actor,
  id: string,
  decision: 'approve' | 'decline',
  note?: string,
): Promise<LeaveDoc> {
  const leave = await visibleLeave(actor, id);
  if (!canDecide(actor, leave)) throw errors.forbidden('You cannot decide this request.');
  const status = decision === 'approve' ? 'approved' : 'declined';
  const updated = await Leave.findOneAndUpdate(
    { _id: leave._id, status: 'pending' },
    { $set: { status, decidedById: actor._id, decidedAt: new Date(), decisionNote: note ?? null } },
    { new: true },
  ).lean();
  if (!updated) throw new AppError(409, 'CONFLICT', 'Someone else decided this request a moment ago.');
  await recordActivity({
    actorId: actor._id,
    action: `leave.${status}`,
    entityType: 'leave',
    entityId: leave._id,
    summary: `${actor.name} ${status} leave ${leave.startDay} – ${leave.endDay}`,
    before: { status: 'pending' },
    after: { status },
  });
  await emit('leave.decided', {
    leaveId: leave._id,
    userId: leave.userId,
    actorId: actor._id,
    actorName: actor.name,
    decision: status,
    startDay: leave.startDay,
    endDay: leave.endDay,
    ...(note ? { note } : {}),
  });
  return updated;
}

/** LEAVE-04: cancel your own pending request; Owner/Admin can remove any. */
export async function cancelLeave(actor: Actor, id: string): Promise<void> {
  const leave = await visibleLeave(actor, id);
  if (!canCancel(actor, leave)) throw errors.forbidden('You cannot cancel this leave.');
  await Leave.updateOne({ _id: leave._id }, { $set: { status: 'cancelled' } });
  await recordActivity({
    actorId: actor._id,
    action: 'leave.cancelled',
    entityType: 'leave',
    entityId: leave._id,
    summary: `${actor.name} cancelled leave ${leave.startDay} – ${leave.endDay}`,
    before: { status: leave.status },
    after: { status: 'cancelled' },
  });
}

/**
 * Lists leave. Everyone sees approved leave (so the team knows who is away, LEAVE-05);
 * pending and declined requests are seen by the person and by Owner/Admin.
 */
export async function listLeave(
  actor: Actor,
  query: { from?: LocalDay; to?: LocalDay; userId?: string; status?: LeaveStatus },
): Promise<LeaveDoc[]> {
  const filter: QueryFilter<LeaveDoc> = {};
  if (query.from) filter.endDay = { $gte: query.from };
  if (query.to) filter.startDay = { $lte: query.to };
  if (query.userId) filter.userId = oid(query.userId);
  if (query.status) filter.status = query.status;
  if (!isOwnerOrAdmin(actor)) filter.$or = [{ userId: actor._id }, { status: 'approved' }];
  return Leave.find(filter).sort({ startDay: -1 }).limit(500).lean();
}

/** LEAVE-03: annual days for a calendar year, with unused days carried over (capped). */
export async function leaveBalance(
  actor: Actor,
  userId: string | undefined,
  year: number,
): Promise<LeaveBalance> {
  const id = userId ? oid(userId) : actor._id;
  if (!sameId(id, actor._id) && !isOwnerOrAdmin(actor)) throw errors.notFound('This person');
  const [person, settings] = await Promise.all([personFor(id), getSettings()]);
  const usedIn = async (inYear: number, statuses: LeaveStatus[]) => {
    const start = `${inYear}-01-01`;
    const end = `${inYear}-12-31`;
    const rows = await Leave.find({
      userId: id,
      kind: 'annual',
      status: { $in: statuses },
      startDay: { $lte: end },
      endDay: { $gte: start },
    }).lean();
    let total = 0;
    for (const row of rows) {
      total +=
        row.startDay >= start && row.endDay <= end
          ? row.workingDays
          : (
              await workingDays(
                person,
                row.startDay < start ? start : row.startDay,
                row.endDay > end ? end : row.endDay,
              )
            ).length;
    }
    return total;
  };
  const [lastYear, used, pending] = await Promise.all([
    usedIn(year - 1, ['approved']),
    usedIn(year, ['approved']),
    usedIn(year, ['pending']),
  ]);
  const carriedOver = Math.min(settings.leaveCarryOverDays, Math.max(0, person.annualLeaveDays - lastYear));
  const allowance = person.annualLeaveDays + carriedOver;
  return { year, allowance, carriedOver, used, pending, left: allowance - used - pending };
}

/** Approved leave days per person, for the work calendar (attendance, streaks, feed). */
export async function approvedLeaveDays(
  userIds: Types.ObjectId[],
  from: LocalDay,
  to: LocalDay,
): Promise<Map<string, Set<LocalDay>>> {
  const rows = await Leave.find({
    userId: { $in: userIds },
    status: 'approved',
    startDay: { $lte: to },
    endDay: { $gte: from },
  }).lean();
  const result = new Map<string, Set<LocalDay>>();
  for (const row of rows) {
    const set = result.get(row.userId.toString()) ?? new Set<LocalDay>();
    for (const day of eachDay(row.startDay < from ? from : row.startDay, row.endDay > to ? to : row.endDay))
      set.add(day);
    result.set(row.userId.toString(), set);
  }
  return result;
}

export async function pendingForDecision(actor: Actor): Promise<LeaveDoc[]> {
  if (!isOwnerOrAdmin(actor)) return [];
  return Leave.find({ status: 'pending', userId: { $ne: actor._id } })
    .sort({ createdAt: 1 })
    .limit(200)
    .lean();
}
