/** Daily check-ins, team feed, streaks and the attendance grid (CHK-01–04, ATT-01–02). */
import {
  addDays,
  eachDay,
  toLocalDay,
  type AttendanceView,
  type CheckinInput,
  type CheckinView,
  type FeedRow,
  type LocalDay,
  type MyCheckinView,
  weekStartOf,
} from '@geekos/shared';
import { type QueryFilter, type Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { oid } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { getSettings, loadCalendar, type Calendar, type CalendarPerson } from '../org';
import { isOwnerOrAdmin } from '../people/people.policy';
import { User, type UserDoc } from '../people/user.model';
import { LIVE, Task } from '../tasks';
import { TimeEntry } from '../time';
import { Checkin, type CheckinDoc } from './checkin.model';

export function toCheckinView(doc: CheckinDoc): CheckinView {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    day: doc.day,
    doneText: doc.doneText,
    todayText: doc.todayText,
    blockers: doc.blockers,
    submittedAt: doc.submittedAt.toISOString(),
  };
}

async function person(actor: Actor): Promise<UserDoc> {
  const user = await User.findById(actor._id).lean();
  if (!user) throw errors.notFound('Your account');
  return user;
}

/** The working day before `day` for this person (skips weekends, holidays and leave). */
function previousWorkingDay(calendar: Calendar, user: CalendarPerson, day: LocalDay): LocalDay {
  let cursor = addDays(day, -1);
  for (let step = 0; step < 14 && calendar.kind(user, cursor) !== 'work'; step += 1)
    cursor = addDays(cursor, -1);
  return cursor;
}

/**
 * CHK-03: consecutive working days with a check-in. Days off, holidays and leave neither count
 * nor break the streak; today only counts once sent, so the morning does not show a broken streak.
 */
export async function streakFor(user: CalendarPerson, today: LocalDay): Promise<number> {
  const from = addDays(today, -400);
  const [calendar, checkins] = await Promise.all([
    loadCalendar([user], from, today),
    Checkin.find({ userId: user._id, day: { $gte: from } }, { day: 1 }).lean(),
  ]);
  const sent = new Set(checkins.map((checkin) => checkin.day));
  let streak = 0;
  for (let day = today; day >= from; day = addDays(day, -1)) {
    if (calendar.kind(user, day) !== 'work') continue;
    if (sent.has(day)) streak += 1;
    else if (day !== today) break;
  }
  return streak;
}

/** CHK-01: the draft lists yesterday's logged work and today's planned tasks. */
async function draftFor(user: UserDoc, calendar: Calendar, today: LocalDay): Promise<MyCheckinView['draft']> {
  const yesterday = previousWorkingDay(calendar, user, today);
  const [entries, tasks] = await Promise.all([
    TimeEntry.aggregate<{ _id: Types.ObjectId; minutes: number }>([
      { $match: { userId: user._id, localDay: yesterday, deletedAt: null } },
      { $group: { _id: '$taskId', minutes: { $sum: '$minutes' } } },
    ]),
    Task.find(
      {
        ...LIVE,
        archivedAt: null,
        ownerId: user._id,
        status: { $in: ['todo', 'in_progress'] },
        $or: [{ dueDay: { $lte: today } }, { startDay: { $lte: today } }, { status: 'in_progress' }],
      },
      { code: 1, title: 1 },
    )
      .limit(15)
      .lean(),
  ]);
  const titles = new Map(
    (await Task.find({ _id: { $in: entries.map((entry) => entry._id) } }, { code: 1, title: 1 }).lean()).map(
      (task) => [task._id.toString(), `${task.code} ${task.title}`],
    ),
  );
  const hours = (minutes: number) =>
    minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`;
  return {
    doneText: entries
      .map((entry) => `- ${titles.get(entry._id.toString()) ?? 'A task'} (${hours(entry.minutes)})`)
      .join('\n'),
    todayText: tasks.map((task) => `- ${task.code} ${task.title}`).join('\n'),
  };
}

export async function myCheckin(actor: Actor): Promise<MyCheckinView> {
  const user = await person(actor);
  const today = toLocalDay(new Date(), user.timeZone);
  const calendar = await loadCalendar([user], addDays(today, -14), today);
  const [checkin, streak, draft] = await Promise.all([
    Checkin.findOne({ userId: user._id, day: today }).lean(),
    streakFor(user, today),
    draftFor(user, calendar, today),
  ]);
  return {
    day: today,
    checkin: checkin ? toCheckinView(checkin) : null,
    draft,
    streak,
    dayKind: calendar.kind(user, today),
  };
}

/** Sends or edits today's check-in. Past days cannot be changed (CHK-01). */
export async function saveCheckin(actor: Actor, input: CheckinInput): Promise<CheckinDoc> {
  const today = toLocalDay(new Date(), actor.timeZone);
  const saved = await Checkin.findOneAndUpdate(
    { userId: actor._id, day: today },
    {
      $set: { doneText: input.doneText ?? '', todayText: input.todayText, blockers: input.blockers ?? '' },
      $setOnInsert: { submittedAt: new Date() },
    },
    { upsert: true, new: true },
  ).lean();
  if (!saved) throw new Error('Check-in was not saved');
  return saved;
}

/** CHK-02: the team feed for a day. Everyone can read it; it is how the team stays in sync. */
export async function feed(
  actor: Actor,
  query: { day?: LocalDay; departmentId?: string },
): Promise<FeedRow[]> {
  const day = query.day ?? toLocalDay(new Date(), actor.timeZone);
  const people = await User.find(
    { status: 'active', ...(query.departmentId ? { departmentId: oid(query.departmentId) } : {}) },
    { workDays: 1, holidayGroups: 1, name: 1 },
  )
    .sort({ name: 1 })
    .lean();
  const calendar = await loadCalendar(people, addDays(day, -14), day);
  const checkins = await Checkin.find({ day, userId: { $in: people.map((item) => item._id) } }).lean();
  const yesterdays = new Map(
    people.map((item) => [item._id.toString(), previousWorkingDay(calendar, item, day)]),
  );
  const minutes = await TimeEntry.aggregate<{
    _id: { userId: Types.ObjectId; day: string };
    minutes: number;
  }>([
    {
      $match: {
        userId: { $in: people.map((item) => item._id) },
        localDay: { $in: [...new Set(yesterdays.values())] },
        deletedAt: null,
      },
    },
    { $group: { _id: { userId: '$userId', day: '$localDay' }, minutes: { $sum: '$minutes' } } },
  ]);
  return people.map((item) => {
    const id = item._id.toString();
    const checkin = checkins.find((row) => row.userId.equals(item._id));
    return {
      userId: id,
      checkin: checkin ? toCheckinView(checkin) : null,
      dayKind: calendar.kind(item, day),
      minutesYesterday:
        minutes.find((row) => row._id.userId.equals(item._id) && row._id.day === yesterdays.get(id))
          ?.minutes ?? 0,
    };
  });
}

/** ATT-01/02: hours per person per day for one week. Members see only themselves. */
export async function attendance(
  actor: Actor,
  query: { weekStart?: LocalDay; departmentId?: string },
): Promise<AttendanceView> {
  const settings = await getSettings();
  const today = toLocalDay(new Date(), actor.timeZone);
  const weekStart = query.weekStart ?? weekStartOf(today, settings.weekendDays);
  const days = eachDay(weekStart, addDays(weekStart, 6));
  const filter: QueryFilter<UserDoc> = { status: 'active' };
  if (isOwnerOrAdmin(actor)) {
    if (query.departmentId) filter.departmentId = oid(query.departmentId);
  } else if (actor.role === 'lead' && actor.departmentId) filter.departmentId = oid(actor.departmentId);
  else filter._id = actor._id;
  const people = await User.find(filter, { name: 1, workDays: 1, holidayGroups: 1, weeklyMinutes: 1 })
    .sort({ name: 1 })
    .lean();
  const ids = people.map((item) => item._id);
  const [calendar, minutes, tasks] = await Promise.all([
    loadCalendar(people, weekStart, addDays(weekStart, 6)),
    TimeEntry.aggregate<{ _id: { userId: Types.ObjectId; day: string }; minutes: number }>([
      {
        $match: {
          userId: { $in: ids },
          localDay: { $gte: weekStart, $lte: addDays(weekStart, 6) },
          deletedAt: null,
        },
      },
      { $group: { _id: { userId: '$userId', day: '$localDay' }, minutes: { $sum: '$minutes' } } },
    ]),
    Task.find(
      { ...LIVE, ownerId: { $in: ids }, dueDay: { $gte: weekStart, $lte: addDays(weekStart, 6) } },
      { ownerId: 1, status: 1 },
    ).lean(),
  ]);
  return {
    weekStart,
    days,
    today,
    rows: people.map((item) => {
      const cells = days.map((day) => {
        const logged =
          minutes.find((row) => row._id.userId.equals(item._id) && row._id.day === day)?.minutes ?? 0;
        const kind = calendar.kind(item, day);
        return { day, minutes: logged, kind, missing: kind === 'work' && day < today && logged === 0 };
      });
      const mine = tasks.filter((task) => task.ownerId.equals(item._id));
      return {
        userId: item._id.toString(),
        days: cells,
        totalMinutes: cells.reduce((sum, cell) => sum + cell.minutes, 0),
        targetMinutes: item.weeklyMinutes,
        dueThisWeek: mine.length,
        doneThisWeek: mine.filter((task) => task.status === 'done').length,
      };
    }),
  };
}

/** CHK-04: a reminder at the company's set local time to anyone who has not checked in. */
export async function checkinReminderTargets(
  now = new Date(),
): Promise<{ userId: Types.ObjectId; day: LocalDay }[]> {
  const settings = await getSettings();
  const people = await User.find({ status: 'active' }, { timeZone: 1, workDays: 1, holidayGroups: 1 }).lean();
  const due: { userId: Types.ObjectId; day: LocalDay }[] = [];
  for (const item of people) {
    const day = toLocalDay(now, item.timeZone);
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: item.timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    if (time < settings.checkinReminderTime) continue;
    const calendar = await loadCalendar([item], day, day);
    if (calendar.kind(item, day) !== 'work') continue;
    if (await Checkin.exists({ userId: item._id, day })) continue;
    due.push({ userId: item._id, day });
  }
  return due;
}
