import {
  addDays,
  dayOfWeek,
  toLocalDay,
  type AttendanceView,
  type FeedRow,
  type MyCheckinView,
  type TaskView,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Checkin } from '../src/modules/checkins/checkin.model';
import { checkinReminderTargets, streakFor } from '../src/modules/checkins/checkins.service';
import { Department } from '../src/modules/org/department.model';
import { Holiday } from '../src/modules/org/holiday.model';
import { User } from '../src/modules/people/user.model';
import { signedInAs } from './helpers';

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

describe('check-ins (CHK-01–04)', () => {
  it('pre-fills from yesterday and today, saves once per day, and edits the same day', async () => {
    const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
    const member = await signedInAs({ role: 'member', departmentId: department._id, workDays: ALL_DAYS });
    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    const task = (
      await member.client.post('/tasks', {
        title: 'Write FAQ',
        departmentId: department._id.toString(),
        ownerId: member.user._id.toString(),
        dueDay: today,
      })
    ).body as TaskView;
    await member.client.post('/time-entries', { taskId: task.id, minutes: 90, localDay: addDays(today, -1) });

    const draft = (await member.client.get('/checkins/me')).body as MyCheckinView;
    expect(draft.checkin).toBeNull();
    expect(draft.draft.doneText).toBe('- VG-1 Write FAQ (1h 30m)');
    expect(draft.draft.todayText).toBe('- VG-1 Write FAQ');

    expect((await member.client.put('/checkins/me', { todayText: '' })).status).toBe(400);
    await member.client.put('/checkins/me', { doneText: 'FAQ draft', todayText: 'Finish FAQ' });
    await member.client.put('/checkins/me', {
      doneText: 'FAQ draft',
      todayText: 'Finish FAQ',
      blockers: 'Need photos',
    });
    const after = (await member.client.get('/checkins/me')).body as MyCheckinView;
    expect(after.checkin?.blockers).toBe('Need photos');
    expect(after.streak).toBe(1);
    expect(await Checkin.countDocuments()).toBe(1);
  });

  it('counts the streak over working days only, skipping days off and holidays', async () => {
    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    const offDay = dayOfWeek(addDays(today, -2));
    const member = await signedInAs({ role: 'member', workDays: ALL_DAYS.filter((day) => day !== offDay) });
    await Holiday.create({ day: addDays(today, -3), name: 'Holiday', scope: 'all' });
    for (const back of [1, 4, 5])
      await Checkin.create({
        userId: member.user._id,
        day: addDays(today, -back),
        todayText: 'x',
        submittedAt: new Date(),
      });
    // Today not sent yet does not break it; day -2 is off, -3 is a holiday, -6 is missing.
    const user = await User.findById(member.user._id).lean();
    expect(await streakFor(user!, today)).toBe(3);
  });

  it('shows the team feed and finds who needs a reminder', async () => {
    const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
    const a = await signedInAs({ role: 'member', departmentId: department._id, workDays: ALL_DAYS });
    const b = await signedInAs({ role: 'member', departmentId: department._id, workDays: ALL_DAYS });
    await a.client.put('/checkins/me', { todayText: 'Plan', blockers: 'Waiting on login' });
    const rows = (await b.client.get(`/checkins/feed?departmentId=${department._id.toString()}`))
      .body as FeedRow[];
    expect(rows.map((row) => [row.userId, row.checkin?.blockers ?? null])).toEqual(
      expect.arrayContaining([
        [a.user._id.toString(), 'Waiting on login'],
        [b.user._id.toString(), null],
      ]),
    );
    const late = new Date();
    late.setUTCHours(17, 0, 0, 0); // 23:00 in Dhaka, after the 10:30 reminder time
    const targets = (await checkinReminderTargets(late)).map((target) => target.userId.toString());
    expect(targets).toContain(b.user._id.toString());
    expect(targets).not.toContain(a.user._id.toString());
  });
});

describe('attendance (ATT-01–02)', () => {
  it('shows hours per day, marks days off and missing days, and limits Members to themselves', async () => {
    const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
    const lead = await signedInAs({ role: 'lead', departmentId: department._id, workDays: ALL_DAYS });
    const weekStart = addDays(toLocalDay(new Date(), 'Asia/Dhaka'), -14);
    const offDay = dayOfWeek(addDays(weekStart, 1));
    const member = await signedInAs({
      role: 'member',
      departmentId: department._id,
      workDays: ALL_DAYS.filter((day) => day !== offDay),
      weeklyMinutes: 2400,
    });
    const task = (
      await member.client.post('/tasks', {
        title: 'Logging',
        departmentId: department._id.toString(),
        ownerId: member.user._id.toString(),
      })
    ).body as TaskView;
    await member.client.post('/time-entries', { taskId: task.id, minutes: 120, localDay: weekStart });

    const grid = (await lead.client.get(`/attendance?weekStart=${weekStart}`)).body as AttendanceView;
    expect(grid.rows).toHaveLength(2);
    const row = grid.rows.find((item) => item.userId === member.user._id.toString());
    expect(row?.days[0]).toMatchObject({ minutes: 120, missing: false });
    expect(row?.days.filter((cell) => cell.kind === 'off')).toHaveLength(1);
    expect(row?.days.filter((cell) => cell.missing)).toHaveLength(5);
    expect(row?.targetMinutes).toBe(2400);

    const own = (await member.client.get(`/attendance?weekStart=${weekStart}`)).body as AttendanceView;
    expect(own.rows.map((item) => item.userId)).toEqual([member.user._id.toString()]);
  });
});
