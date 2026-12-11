/**
 * Command Center (CMD-01–02): one read that answers "how is the team doing this week?".
 * Every number respects the scope: a Lead sees their department only.
 */
import { SITE_HEALTH, type CommandCenterView, type SiteHealth } from '@geekos/shared';
import { type Types } from 'mongoose';
import { type Actor } from '../../types/actor';
import { Checkin } from '../checkins/checkin.model';
import { Department, getSettings, loadCalendar, Site } from '../org';
import { User } from '../people/user.model';
import { LIVE, staleReviewCount, Task } from '../tasks';
import { TimeEntry, Timer } from '../time';
import { daysBetween, insightScope } from './insight.scope';

const OPEN = ['todo', 'in_progress', 'in_review'] as const;
const UNDER_PLAN = 0.7;

export async function commandCenter(
  actor: Actor,
  query: Parameters<typeof insightScope>[1],
): Promise<CommandCenterView> {
  const scope = await insightScope(actor, query);
  const settings = await getSettings();
  const inDept = scope.departmentId ? { departmentId: scope.departmentId } : {};
  const days = daysBetween(scope.from, scope.to);

  const [
    people,
    departments,
    entries,
    doneCount,
    dueCount,
    openTasks,
    sites,
    timers,
    checkins,
    todayEntries,
    stale,
  ] = await Promise.all([
    User.find({ status: 'active', ...inDept }, { workDays: 1, holidayGroups: 1, departmentId: 1 }).lean(),
    Department.find(scope.departmentId ? { _id: scope.departmentId } : {}, { _id: 1 }).lean(),
    TimeEntry.aggregate<{ _id: { day: string; dept: Types.ObjectId }; minutes: number }>([
      { $match: { deletedAt: null, localDay: { $gte: scope.from, $lte: scope.to }, ...inDept } },
      { $group: { _id: { day: '$localDay', dept: '$departmentId' }, minutes: { $sum: '$minutes' } } },
    ]),
    Task.countDocuments({
      ...LIVE,
      ...inDept,
      status: 'done',
      doneAt: { $ne: null },
      firstDueDay: { $gte: scope.from, $lte: scope.to },
    }),
    Task.countDocuments({
      ...LIVE,
      ...inDept,
      archivedAt: null,
      firstDueDay: { $gte: scope.from, $lte: scope.to },
    }),
    Task.find(
      { ...LIVE, ...inDept, archivedAt: null, status: { $in: OPEN } },
      { departmentId: 1, dueDay: 1, status: 1 },
    ).lean(),
    Site.find(scope.departmentId ? { departmentId: scope.departmentId } : {}, { health: 1 }).lean(),
    Timer.find({}).lean(),
    Checkin.find({ day: scope.today }, { userId: 1 }).lean(),
    TimeEntry.aggregate<{ _id: Types.ObjectId; minutes: number }>([
      { $match: { deletedAt: null, localDay: scope.today, ...inDept } },
      { $group: { _id: '$userId', minutes: { $sum: '$minutes' } } },
    ]),
    staleReviewCount(),
  ]);

  // The team plan: hours per day for every person on each of their working days.
  const calendar = await loadCalendar(people, scope.from, scope.to > scope.today ? scope.to : scope.today);
  const planPerDay = (day: string, deptId?: string) =>
    people.filter(
      (person) =>
        (!deptId || person.departmentId?.toString() === deptId) && calendar.kind(person, day) === 'work',
    ).length *
    settings.hoursPerDay *
    60;

  const hoursByDay = days.map((day) => {
    const byDepartment: Record<string, number> = {};
    for (const row of entries.filter((entry) => entry._id.day === day))
      byDepartment[row._id.dept.toString()] = row.minutes;
    return { day, byDepartment, planMinutes: planPerDay(day) };
  });

  const overdueTasks = openTasks.filter((task) => task.dueDay !== null && task.dueDay < scope.today);
  const reviewTasks = openTasks.filter((task) => task.status === 'in_review');
  const deptRows = departments.map((department) => {
    const id = department._id.toString();
    const logged = entries
      .filter((entry) => entry._id.dept.toString() === id)
      .reduce((sum, entry) => sum + entry.minutes, 0);
    const plan = days.reduce((sum, day) => sum + planPerDay(day, id), 0);
    const overdue = overdueTasks.filter((task) => task.departmentId.toString() === id).length;
    const reasons: string[] = [];
    if (overdue > 0) reasons.push(`${overdue} overdue`);
    if (plan > 0 && logged < plan * UNDER_PLAN)
      reasons.push(`${Math.round((logged / plan) * 100)}% of planned hours`);
    return {
      departmentId: id,
      loggedMinutes: logged,
      planMinutes: plan,
      open: openTasks.filter((task) => task.departmentId.toString() === id).length,
      overdue,
      waitingReview: reviewTasks.filter((task) => task.departmentId.toString() === id).length,
      needsAttention: reasons.length > 0,
      reasons,
    };
  });

  const timerTasks = await Task.find(
    { _id: { $in: timers.map((timer) => timer.taskId) } },
    { code: 1, title: 1 },
  ).lean();
  const minutesToday = new Map(todayEntries.map((row) => [row._id.toString(), row.minutes]));
  const checkedIn = new Set(checkins.map((row) => row.userId.toString()));
  const teamNow = people.map((person) => {
    const timer = timers.find((row) => row.userId.toString() === person._id.toString());
    const task = timer && timerTasks.find((row) => row._id.toString() === timer.taskId.toString());
    return {
      userId: person._id.toString(),
      dayKind: calendar.kind(person, scope.today),
      checkedIn: checkedIn.has(person._id.toString()),
      todayMinutes: minutesToday.get(person._id.toString()) ?? 0,
      timer:
        timer && task
          ? {
              taskId: task._id.toString(),
              code: task.code,
              title: task.title,
              startedAt: timer.startedAt.toISOString(),
            }
          : null,
    };
  });

  const siteCounts = Object.fromEntries(SITE_HEALTH.map((health) => [health, 0])) as Record<
    SiteHealth,
    number
  >;
  for (const site of sites) siteCounts[site.health] += 1;

  return {
    from: scope.from,
    to: scope.to,
    departmentId: scope.departmentId?.toString() ?? null,
    hoursByDay,
    totals: {
      loggedMinutes: entries.reduce((sum, entry) => sum + entry.minutes, 0),
      planMinutes: hoursByDay.reduce((sum, day) => sum + day.planMinutes, 0),
      done: doneCount,
      due: dueCount,
      overdue: overdueTasks.length,
      waitingReview: reviewTasks.length,
      staleReview: stale,
    },
    sites: siteCounts,
    teamNow,
    departments: deptRows,
    companyTarget: actor.role === 'owner' ? settings.companyTarget : null,
  };
}
