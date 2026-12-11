/**
 * People growth (PPL-02, GOAL-01–02, ONE-01–02, BDG-01).
 * Scorecards: Owner/Admin for anyone, Leads for members of their department, readable by the
 * person. 1:1 notes: written by Owner/Admin, read by the person too.
 */
import {
  addDays,
  addMonths,
  monthOf,
  startOfLocalDay,
  toLocalDay,
  type BadgeKey,
  type LocalDay,
  type OneOnOneInput,
  type OneOnOneView,
  type PersonProfile,
  type ScorecardInput,
  type ScorecardView,
} from '@geekos/shared';
import { type Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { oid, sameId } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { streakFor } from '../checkins/checkins.service';
import { Site } from '../org';
import { isOwnerOrAdmin } from '../people/people.policy';
import { User, type UserDoc } from '../people/user.model';
import { createTask, LIVE, Task } from '../tasks';
import { TimeEntry } from '../time';
import { OneOnOne, type OneOnOneDoc, ScorecardMeasure } from './growth.models';

async function personFor(actor: Actor, userId: string): Promise<UserDoc> {
  const person = await User.findById(oid(userId)).lean();
  if (!person) throw errors.notFound('This person');
  return person;
}

/** Owner/Admin: anyone. Leads: members of their department (not themselves). */
export function canEditScorecard(actor: Actor, person: Pick<UserDoc, '_id' | 'departmentId'>): boolean {
  if (isOwnerOrAdmin(actor)) return true;
  return (
    actor.role === 'lead' &&
    actor.departmentId !== null &&
    sameId(person.departmentId ?? '', actor.departmentId) &&
    !sameId(person._id, actor._id)
  );
}

function canReadScorecard(actor: Actor, person: Pick<UserDoc, '_id' | 'departmentId'>): boolean {
  return sameId(person._id, actor._id) || canEditScorecard(actor, person);
}

const canSeeOneOnOnes = (actor: Actor, userId: Types.ObjectId | string) =>
  isOwnerOrAdmin(actor) || sameId(userId, actor._id);

// ── Scorecards ──────────────────────────────────────────────────────────────

export async function getScorecard(actor: Actor, userId: string, period: string): Promise<ScorecardView> {
  const person = await personFor(actor, userId);
  if (!canReadScorecard(actor, person)) throw errors.notFound('This scorecard');
  const periods = [-3, -2, -1, 0].map((back) => addMonths(period, back));
  const rows = await ScorecardMeasure.find({ userId: person._id, period: { $in: periods } })
    .sort({ order: 1 })
    .lean();
  return {
    userId,
    period,
    measures: rows
      .filter((row) => row.period === period)
      .map((row) => ({
        name: row.name,
        target: row.target,
        actual: row.actual,
        unit: row.unit,
        status: row.status,
        note: row.note,
      })),
    canEdit: canEditScorecard(actor, person),
    history: periods.map((month) => {
      const inMonth = rows.filter((row) => row.period === month);
      return {
        period: month,
        onTrack: inMonth.filter((row) => row.status === 'on_track').length,
        total: inMonth.length,
      };
    }),
  };
}

export async function saveScorecard(
  actor: Actor,
  userId: string,
  period: string,
  input: ScorecardInput,
): Promise<ScorecardView> {
  const person = await personFor(actor, userId);
  if (!canEditScorecard(actor, person)) throw errors.forbidden('You cannot set this person’s measures.');
  await ScorecardMeasure.deleteMany({ userId: person._id, period });
  await ScorecardMeasure.insertMany(
    input.measures.map((measure, order) => ({ ...measure, userId: person._id, period, order })),
  );
  return getScorecard(actor, userId, period);
}

/** GOAL-02: last month's measures, with actuals cleared, become this month's. */
export async function copyPreviousMonth(
  actor: Actor,
  userId: string,
  period: string,
): Promise<ScorecardView> {
  const person = await personFor(actor, userId);
  if (!canEditScorecard(actor, person)) throw errors.forbidden('You cannot set this person’s measures.');
  if (await ScorecardMeasure.exists({ userId: person._id, period }))
    throw errors.conflict('This month already has measures.');
  const previous = await ScorecardMeasure.find({ userId: person._id, period: addMonths(period, -1) })
    .sort({ order: 1 })
    .lean();
  await ScorecardMeasure.insertMany(
    previous.map((row) => ({
      userId: row.userId,
      period,
      name: row.name,
      target: row.target,
      unit: row.unit,
      order: row.order,
      actual: null,
      status: 'on_track',
      note: null,
    })),
  );
  return getScorecard(actor, userId, period);
}

// ── 1:1 notes ───────────────────────────────────────────────────────────────

export function toOneOnOneView(actor: Actor, doc: OneOnOneDoc): OneOnOneView {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    authorId: doc.authorId.toString(),
    metOnDay: doc.metOnDay,
    goingWell: doc.goingWell,
    toWorkOn: doc.toWorkOn,
    actions: doc.actions.map((action) => ({ text: action.text, taskId: action.taskId?.toString() ?? null })),
    nextOnDay: doc.nextOnDay,
    canEdit: isOwnerOrAdmin(actor),
  };
}

export async function listOneOnOnes(actor: Actor, userId: string): Promise<OneOnOneDoc[]> {
  if (!canSeeOneOnOnes(actor, userId)) throw errors.notFound('These notes');
  return OneOnOne.find({ userId: oid(userId) })
    .sort({ metOnDay: -1 })
    .limit(100)
    .lean();
}

function requireOneOnOneWriter(actor: Actor): void {
  if (!isOwnerOrAdmin(actor)) throw errors.forbidden('Only the Owner and Admins write 1:1 notes.');
}

export async function saveOneOnOne(
  actor: Actor,
  id: string | null,
  input: OneOnOneInput,
): Promise<OneOnOneDoc> {
  requireOneOnOneWriter(actor);
  await personFor(actor, input.userId);
  const fields = {
    ...input,
    userId: oid(input.userId),
    actions: (input.actions ?? []).map((action) => ({
      text: action.text,
      taskId: action.taskId ? oid(action.taskId) : null,
    })),
  };
  if (!id) return (await OneOnOne.create({ ...fields, authorId: actor._id })).toObject();
  const updated = await OneOnOne.findByIdAndUpdate(oid(id), { $set: fields }, { new: true }).lean();
  if (!updated) throw errors.notFound('This 1:1');
  return updated;
}

export async function deleteOneOnOne(actor: Actor, id: string): Promise<void> {
  requireOneOnOneWriter(actor);
  await OneOnOne.deleteOne({ _id: oid(id) });
}

/** ONE-02: an agreed action becomes a task for the person. */
export async function actionToTask(actor: Actor, id: string, index: number): Promise<OneOnOneDoc> {
  requireOneOnOneWriter(actor);
  const doc = await OneOnOne.findById(oid(id)).lean();
  const action = doc?.actions[index];
  if (!doc || !action) throw errors.notFound('This action');
  if (action.taskId) return doc;
  const person = await personFor(actor, doc.userId.toString());
  if (!person.departmentId) throw errors.conflict('Give this person a department first.');
  const task = await createTask(actor, {
    title: action.text,
    departmentId: person.departmentId.toString(),
    ownerId: person._id.toString(),
    dueDay: doc.nextOnDay,
  });
  const updated = await OneOnOne.findOneAndUpdate(
    { _id: doc._id },
    { $set: { [`actions.${index}.taskId`]: task._id } },
    { new: true },
  ).lean();
  if (!updated) throw errors.notFound('This 1:1');
  return updated;
}

// ── Person profile and badges ───────────────────────────────────────────────

/** Done on or before the first due date, over tasks with a due date done in the last 90 days. */
async function onTimeShare(userId: Types.ObjectId, timeZone: string): Promise<number | null> {
  const since = new Date(Date.now() - 90 * 24 * 3_600_000);
  const done = await Task.find(
    { ...LIVE, ownerId: userId, status: 'done', doneAt: { $gte: since }, firstDueDay: { $ne: null } },
    { doneAt: 1, firstDueDay: 1 },
  ).lean();
  if (done.length < 3) return null;
  const onTime = done.filter(
    (task) => task.doneAt && task.firstDueDay && toLocalDay(task.doneAt, timeZone) <= task.firstDueDay,
  ).length;
  return Math.round((onTime / done.length) * 100);
}

const BADGE_LABELS: Record<BadgeKey, string> = {
  streak: '5+ check-ins in a row',
  on_time: '85%+ on time',
  measures: '80%+ measures on track',
};

export async function personProfile(actor: Actor, userId: string): Promise<PersonProfile> {
  const person = await personFor(actor, userId);
  const today = toLocalDay(new Date(), person.timeZone);
  const month = monthOf(today);
  const monthStart = startOfLocalDay(`${month}-01` as LocalDay, person.timeZone);
  const [sites, minutes, doneThisMonth, openTasks, onTimePct, checkinStreak, measures] = await Promise.all([
    Site.find({ ownerId: person._id }, { _id: 1 }).lean(),
    TimeEntry.aggregate<{ _id: Types.ObjectId | null; minutes: number }>([
      {
        $match: {
          userId: person._id,
          deletedAt: null,
          localDay: { $gte: `${month}-01`, $lte: addDays(`${month}-01` as LocalDay, 31) },
        },
      },
      { $group: { _id: '$siteId', minutes: { $sum: '$minutes' } } },
      { $sort: { minutes: -1 } },
    ]),
    Task.countDocuments({ ...LIVE, ownerId: person._id, status: 'done', doneAt: { $gte: monthStart } }),
    Task.countDocuments({
      ...LIVE,
      archivedAt: null,
      ownerId: person._id,
      status: { $in: ['todo', 'in_progress', 'in_review'] },
    }),
    onTimeShare(person._id, person.timeZone),
    streakFor(person, today),
    ScorecardMeasure.find({ userId: person._id, period: addMonths(month, -1) }, { status: 1 }).lean(),
  ]);
  const onTrackShare = measures.length
    ? measures.filter((row) => row.status === 'on_track').length / measures.length
    : 0;
  const earned: BadgeKey[] = [];
  if (checkinStreak >= 5) earned.push('streak');
  if (onTimePct !== null && onTimePct >= 85) earned.push('on_time');
  if (measures.length > 0 && onTrackShare >= 0.8) earned.push('measures');
  return {
    userId,
    mission: person.mission,
    responsibilities: person.responsibilities,
    sitesOwned: sites.map((site) => site._id.toString()),
    month,
    minutesBySite: minutes.map((row) => ({ siteId: row._id?.toString() ?? null, minutes: row.minutes })),
    doneThisMonth,
    openTasks,
    onTimePct,
    checkinStreak,
    badges: earned.map((key) => ({ key, label: BADGE_LABELS[key] })),
    canSeeOneOnOnes: canSeeOneOnOnes(actor, person._id),
    canEditScorecard: canEditScorecard(actor, person),
  };
}
