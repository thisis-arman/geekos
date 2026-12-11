/** Daily reminder for overdue tasks (PLUS-01). Each task reminds its owner once per due date. */
import { toLocalDay } from '@geekos/shared';
import { getSettings } from '../org/settings.service';
import { LIVE, Task } from '../tasks';
import { notify } from './notifications.service';

export async function notifyOverdueTasks(now = new Date()): Promise<number> {
  const settings = await getSettings();
  const today = toLocalDay(now, settings.defaultTimeZone);
  const tasks = await Task.find(
    { ...LIVE, archivedAt: null, status: { $in: ['todo', 'in_progress'] }, dueDay: { $lt: today } },
    { code: 1, title: 1, ownerId: 1, dueDay: 1 },
  )
    .limit(5000)
    .lean();
  let sent = 0;
  for (const task of tasks) {
    sent += await notify({
      userIds: [task.ownerId],
      type: 'task_overdue',
      title: `${task.code} is overdue`,
      body: task.title,
      link: `/tasks/${task._id.toString()}`,
      dedupeKey: `task_overdue:${task._id.toString()}:${task.dueDay ?? ''}`,
    });
  }
  return sent;
}
