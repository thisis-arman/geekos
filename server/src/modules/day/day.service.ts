/** My Day (DAY-01–05, DAY-09): one request returns everything the screen shows. */
import {
  addDays,
  DAY_TABS,
  startOfLocalDay,
  toLocalDay,
  type DayTab,
  type DayView,
  type LocalDay,
} from '@geekos/shared';
import { oid } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { LIVE, Task, toTaskSummary } from '../tasks';
import { TimeEntry } from '../time';
import { compareForDay, dayTabOf } from './day.logic';
import { DayOrder } from './dayOrder.model';

/** Extra numbers other modules add to My Day (e.g. the check-in streak from checkpoint 10). */
type StreakSource = (actor: Actor, day: LocalDay) => Promise<number | null>;
let checkinStreak: StreakSource = async () => null;
export function setCheckinStreakSource(source: StreakSource): void {
  checkinStreak = source;
}

export async function getDay(actor: Actor, requestedDay?: LocalDay): Promise<DayView> {
  const today = toLocalDay(new Date(), actor.timeZone);
  const day = requestedDay ?? today;
  const dayStart = startOfLocalDay(day, actor.timeZone);
  const dayEnd = startOfLocalDay(addDays(day, 1), actor.timeZone);

  const [tasks, entries, order, streak] = await Promise.all([
    Task.find({
      ...LIVE,
      archivedAt: null,
      $and: [
        { $or: [{ ownerId: actor._id }, { 'subtasks.ownerId': actor._id }] },
        { $or: [{ status: { $ne: 'done' } }, { doneAt: { $gte: dayStart, $lt: dayEnd } }] },
      ],
    })
      .limit(1000)
      .lean(),
    TimeEntry.find({ userId: actor._id, localDay: day, deletedAt: null }, { taskId: 1, minutes: 1 }).lean(),
    DayOrder.findOne({ userId: actor._id, day }).lean(),
    checkinStreak(actor, day),
  ]);

  const tabs = Object.fromEntries(DAY_TABS.map((tab) => [tab, []])) as unknown as Record<
    DayTab,
    ReturnType<typeof toTaskSummary>[]
  >;
  for (const task of [...tasks].sort(compareForDay)) {
    const tab = dayTabOf(task, day, actor.timeZone);
    if (tab) tabs[tab].push(toTaskSummary(task));
  }
  const minutesByTask: Record<string, number> = {};
  for (const entry of entries)
    minutesByTask[entry.taskId.toString()] = (minutesByTask[entry.taskId.toString()] ?? 0) + entry.minutes;

  return {
    day,
    today,
    tabs,
    order: order?.taskIds.map(String) ?? [],
    minutesByTask,
    stats: {
      doneToday: tabs.done.length,
      overdue: tabs.overdue.length,
      minutesLogged: entries.reduce((sum, entry) => sum + entry.minutes, 0),
      checkinStreak: streak,
    },
  };
}

export async function saveOrder(actor: Actor, day: LocalDay, taskIds: string[]): Promise<void> {
  await DayOrder.updateOne(
    { userId: actor._id, day },
    { $set: { taskIds: taskIds.map(oid) } },
    { upsert: true },
  );
}
