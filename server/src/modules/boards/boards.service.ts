/** Department boards (BOARD-01–08). Everyone sees the tasks they may see (visibility filter). */
import {
  addDays,
  toLocalDay,
  type BoardDepartmentCount,
  type BoardView,
  type LocalDay,
  type TaskStatus,
} from '@geekos/shared';
import { Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { oid } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { Department } from '../org/department.model';
import { Holiday } from '../org/holiday.model';
import { getSettings } from '../org/settings.service';
import { LIVE, Task, toTaskSummary, visibilityFilter } from '../tasks';
import { TimeEntry } from '../time';

const OPEN: TaskStatus[] = ['todo', 'in_progress', 'in_review'];
const DAY_MS = 24 * 3_600_000;

export async function departmentCounts(actor: Actor): Promise<BoardDepartmentCount[]> {
  const rows = await Task.aggregate<{ _id: Types.ObjectId; open: number }>([
    { $match: { ...LIVE, archivedAt: null, status: { $in: OPEN }, ...visibilityFilter(actor) } },
    { $group: { _id: '$departmentId', open: { $sum: 1 } } },
  ]);
  return rows.map((row) => ({ departmentId: row._id.toString(), open: row.open }));
}

export async function getBoard(
  actor: Actor,
  departmentId: string,
  window: { from?: LocalDay; to?: LocalDay },
): Promise<BoardView> {
  if (!Types.ObjectId.isValid(departmentId) || !(await Department.exists({ _id: departmentId })))
    throw errors.notFound('This department');
  const today = toLocalDay(new Date(), actor.timeZone);
  const from = window.from ?? addDays(today, -3);
  const to = window.to ?? addDays(from, 13);
  const since = new Date(Date.now() - 30 * DAY_MS);
  const department = oid(departmentId);

  const [tasks, minutes, settings, holidays] = await Promise.all([
    Task.find({
      ...LIVE,
      archivedAt: null,
      departmentId: department,
      $and: [visibilityFilter(actor), { $or: [{ status: { $in: OPEN } }, { doneAt: { $gte: since } }] }],
    })
      .limit(2000)
      .lean(),
    TimeEntry.aggregate<{ total: number }>([
      {
        $match: {
          departmentId: department,
          deletedAt: null,
          localDay: { $gte: toLocalDay(since, actor.timeZone) },
        },
      },
      { $group: { _id: null, total: { $sum: '$minutes' } } },
    ]),
    getSettings(),
    Holiday.find({ day: { $gte: from, $lte: to }, scope: 'all' }).lean(),
  ]);

  const open = tasks.filter((task) => OPEN.includes(task.status));
  return {
    departmentId,
    today,
    tasks: tasks.map(toTaskSummary),
    summary: {
      open: open.length,
      waiting: open.filter((task) => task.status === 'in_review').length,
      overdue: open.filter(
        (task) => task.dueDay != null && task.dueDay < today && task.status !== 'in_review',
      ).length,
      doneLast30Days: tasks.length - open.length,
      minutesLast30Days: minutes[0]?.total ?? 0,
      openEstimateMinutes: open.reduce((sum, task) => sum + (task.estimateMinutes ?? 0), 0),
    },
    weekendDays: settings.weekendDays,
    holidays: holidays.map((holiday) => ({ day: holiday.day, name: holiday.name })),
  };
}
