import {
  addDays,
  toLocalDay,
  type BoardDepartmentCount,
  type BoardView,
  type TaskView,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Department } from '../src/modules/org/department.model';
import { Holiday } from '../src/modules/org/holiday.model';
import { signedInAs } from './helpers';

describe('department boards (BOARD-01, BOARD-02, BOARD-05)', () => {
  it('counts open tasks per department and summarises the board', async () => {
    const vape = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
    const home = await Department.create({ name: 'HomeCore', code: 'HC', color: '#1f9d6b' });
    const admin = await signedInAs({ role: 'admin', timeZone: 'Asia/Dhaka' });
    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    const make = async (departmentId: string, title: string, extra: Record<string, unknown> = {}) =>
      (
        await admin.client.post('/tasks', {
          title,
          departmentId,
          ownerId: admin.user._id.toString(),
          ...extra,
        })
      ).body as TaskView;

    await make(vape._id.toString(), 'Late', { dueDay: addDays(today, -1), estimateMinutes: 60 });
    const done = await make(vape._id.toString(), 'Finished');
    await admin.client.post(`/tasks/${done.id}/actions`, { action: 'complete' });
    await make(home._id.toString(), 'Other board');
    await admin.client.post('/time-entries', { taskId: done.id, minutes: 90, localDay: today });
    await Holiday.create({ day: addDays(today, 1), name: 'Victory Day', scope: 'all' });

    const counts = (await admin.client.get('/boards')).body as BoardDepartmentCount[];
    expect(counts.sort((a, b) => a.open - b.open).map((count) => count.open)).toEqual([1, 1]);

    const board = (await admin.client.get(`/boards/${vape._id.toString()}`)).body as BoardView;
    expect(board.tasks.map((task) => task.title).sort()).toEqual(['Finished', 'Late']);
    expect(board.summary).toEqual({
      open: 1,
      waiting: 0,
      overdue: 1,
      doneLast30Days: 1,
      minutesLast30Days: 90,
      openEstimateMinutes: 60,
    });
    expect(board.holidays).toEqual([{ day: addDays(today, 1), name: 'Victory Day' }]);
  });

  it('shows a Member only the tasks they may see', async () => {
    const vape = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
    const admin = await signedInAs({ role: 'admin' });
    const member = await signedInAs({ role: 'member', departmentId: vape._id });
    await admin.client.post('/tasks', {
      title: 'Not theirs',
      departmentId: vape._id.toString(),
      ownerId: admin.user._id.toString(),
    });
    await member.client.post('/tasks', {
      title: 'Theirs',
      departmentId: vape._id.toString(),
      ownerId: member.user._id.toString(),
    });
    const board = (await member.client.get(`/boards/${vape._id.toString()}`)).body as BoardView;
    expect(board.tasks.map((task) => task.title)).toEqual(['Theirs']);
  });
});
