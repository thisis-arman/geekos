/**
 * Who sees the insight screens (CMD, REP): Owner and Admins see every department; a Lead sees
 * their own; members do not see them at all (404).
 */
import { addDays, toLocalDay, type InsightQuery, type LocalDay } from '@geekos/shared';
import { type Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { oid, sameId } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { getSettings } from '../org';
import { isOwnerOrAdmin } from '../people/people.policy';

export interface InsightScope {
  from: LocalDay;
  to: LocalDay;
  today: LocalDay;
  timeZone: string;
  /** null = every department. */
  departmentId: Types.ObjectId | null;
}

export async function insightScope(
  actor: Actor,
  query: InsightQuery,
  defaultDays = 7,
): Promise<InsightScope> {
  if (!isOwnerOrAdmin(actor) && actor.role !== 'lead') throw errors.notFound('This page');
  const settings = await getSettings();
  const timeZone = settings.defaultTimeZone;
  const today = toLocalDay(new Date(), timeZone);
  const to = query.to ?? today;
  const from = query.from ?? addDays(to, -(defaultDays - 1));
  if (addDays(from, 366) < to)
    throw errors.validation([{ field: 'from', message: 'Pick a range of a year or less.' }]);
  let departmentId = query.departmentId ? oid(query.departmentId) : null;
  if (actor.role === 'lead') {
    if (!actor.departmentId) throw errors.notFound('This page');
    if (departmentId && !sameId(departmentId, actor.departmentId)) throw errors.notFound('This department');
    departmentId = oid(actor.departmentId);
  }
  return { from, to, today, timeZone, departmentId };
}

/** Every day from `from` to `to`, inclusive. */
export function daysBetween(from: LocalDay, to: LocalDay): LocalDay[] {
  const days: LocalDay[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}
