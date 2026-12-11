import { addDays, toLocalDay, type DayView, type TaskView } from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { compareForDay, dayTabOf } from '../src/modules/day/day.logic';
import { Department } from '../src/modules/org/department.model';
import { signedInAs } from './helpers';

const DAY = '2026-12-14';
const open = (fields: Partial<Parameters<typeof dayTabOf>[0]>) => ({
  status: 'todo' as const,
  startDay: null,
  dueDay: null,
  doneAt: null,
  ...fields,
});

describe('My Day tabs (DAY-02)', () => {
  it('puts each task in exactly one tab', () => {
    expect(dayTabOf(open({ dueDay: '2026-12-13' }), DAY, 'Asia/Dhaka')).toBe('overdue');
    expect(dayTabOf(open({ dueDay: DAY }), DAY, 'Asia/Dhaka')).toBe('today');
    expect(dayTabOf(open({ startDay: '2026-12-10', dueDay: '2026-12-18' }), DAY, 'Asia/Dhaka')).toBe('today');
    expect(dayTabOf(open({ status: 'in_progress' }), DAY, 'Asia/Dhaka')).toBe('today');
    expect(dayTabOf(open({ dueDay: '2026-12-20' }), DAY, 'Asia/Dhaka')).toBe('week');
    expect(dayTabOf(open({ dueDay: '2026-12-21' }), DAY, 'Asia/Dhaka')).toBe('later');
    expect(dayTabOf(open({}), DAY, 'Asia/Dhaka')).toBe('later');
    expect(dayTabOf(open({ status: 'in_review', dueDay: '2026-12-01' }), DAY, 'Asia/Dhaka')).toBe('review');
  });

  it("counts done tasks on the day they were finished, in the person's time zone", () => {
    const lateEvening = new Date('2026-12-14T17:30:00Z'); // 23:30 in Dhaka
    expect(dayTabOf(open({ status: 'done', doneAt: lateEvening }), DAY, 'Asia/Dhaka')).toBe('done');
    expect(dayTabOf(open({ status: 'done', doneAt: lateEvening }), DAY, 'Asia/Dubai')).toBe('done');
    expect(
      dayTabOf(open({ status: 'done', doneAt: new Date('2026-12-14T18:30:00Z') }), DAY, 'Asia/Dhaka'),
    ).toBeNull();
  });

  it('sorts urgent first, then by due date', () => {
    const tasks = [
      { code: 'VG-3', priority: 'normal' as const, dueDay: '2026-12-14' },
      { code: 'VG-2', priority: 'urgent' as const, dueDay: null },
      { code: 'VG-1', priority: 'normal' as const, dueDay: '2026-12-12' },
    ];
    expect(tasks.sort(compareForDay).map((task) => task.code)).toEqual(['VG-2', 'VG-1', 'VG-3']);
  });
});

describe('GET /day (DAY-01, DAY-04, DAY-05, DAY-09)', () => {
  it('returns the tabs, minutes per task and the saved order', async () => {
    const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
    const { client, user } = await signedInAs({
      role: 'member',
      departmentId: department._id,
      timeZone: 'Asia/Dhaka',
    });
    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    const make = async (title: string, dueDay: string | null) =>
      (
        await client.post('/tasks', {
          title,
          departmentId: department._id.toString(),
          ownerId: user._id.toString(),
          dueDay,
        })
      ).body as TaskView;
    const late = await make('Late one', addDays(today, -2));
    const due = await make('Due today', today);
    const second = await make('Also today', today);
    await make('Next week', addDays(today, 10));
    await client.post('/time-entries', { taskId: due.id, minutes: 45, localDay: today });

    await client.put('/day/order', { day: today, taskIds: [second.id, due.id] });
    const view = (await client.get('/day')).body as DayView;
    expect(view.day).toBe(today);
    expect(view.tabs.overdue.map((task) => task.id)).toEqual([late.id]);
    expect(view.tabs.today.map((task) => task.title).sort()).toEqual(['Also today', 'Due today']);
    expect(view.tabs.later.map((task) => task.title)).toEqual(['Next week']);
    expect(view.minutesByTask[due.id]).toBe(45);
    expect(view.order).toEqual([second.id, due.id]);
    expect(view.stats).toMatchObject({ overdue: 1, minutesLogged: 45, doneToday: 0 });

    const yesterday = (await client.get(`/day?day=${addDays(today, -1)}`)).body as DayView;
    expect(yesterday.tabs.overdue.map((task) => task.id)).toEqual([late.id]);
    expect(yesterday.tabs.week.length).toBe(2);
  });
});
