import {
  toLocalDay,
  type ApiErrorBody,
  type StopTimerResult,
  type TaskView,
  type TimeEntryView,
  type TimerView,
} from '@geekos/shared';
import { type Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { Department } from '../src/modules/org/department.model';
import { TimeEntry } from '../src/modules/time/timeEntry.model';
import { Timer } from '../src/modules/time/timer.model';
import { autoStopAt, overdueStop, stopForgottenTimers } from '../src/modules/time/time.service';
import { app, signedInAs } from './helpers';
import request from 'supertest';
import { overrideEnvForTests } from '../src/config/env';

const code = (res: { body: unknown }) => (res.body as ApiErrorBody).error.code;
const MINUTE = 60_000;
let requests = 0;
const requestId = () => `req-${Date.now()}-${(requests += 1)}`;

async function memberWithTasks() {
  const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
  const member = await signedInAs({ role: 'member', departmentId: department._id, timeZone: 'Asia/Dhaka' });
  const create = async (title: string) =>
    (
      await member.client.post('/tasks', {
        title,
        departmentId: department._id.toString(),
        ownerId: member.user._id.toString(),
        subtasks: [{ title: 'Part one' }],
      })
    ).body as TaskView;
  return { member, first: await create('First task'), second: await create('Second task') };
}

/** Moves the running timer back in time, as if it had been running for `minutes`. */
async function backdateTimer(userId: Types.ObjectId, minutes: number) {
  const startedAt = new Date(Date.now() - minutes * MINUTE);
  await Timer.updateOne({ userId }, { $set: { startedAt, lastActivityAt: new Date() } });
}

describe('one running timer (TIME-01, TIME-02, TASK-03)', () => {
  it('starts on the server clock and moves the task to In progress', async () => {
    const { member, first } = await memberWithTasks();
    const timer = (await member.client.post('/timer/start', { taskId: first.id, requestId: requestId() }))
      .body as TimerView;
    expect(timer.task.code).toBe('VG-1');
    expect(Math.abs(Date.parse(timer.startedAt) - Date.now())).toBeLessThan(5000);
    expect(((await member.client.get(`/tasks/${first.id}`)).body as TaskView).status).toBe('in_progress');
    expect(((await member.client.get('/timer')).body as TimerView).id).toBe(timer.id);
  });

  it('stops and logs the first timer when another starts', async () => {
    const { member, first, second } = await memberWithTasks();
    await member.client.post('/timer/start', { taskId: first.id, requestId: requestId() });
    await backdateTimer(member.user._id, 25);
    await member.client.post('/timer/start', { taskId: second.id, requestId: requestId() });

    expect(await Timer.countDocuments({ userId: member.user._id })).toBe(1);
    const [entry] = await TimeEntry.find({ userId: member.user._id }).lean();
    expect([entry?.minutes, entry?.stopReason]).toEqual([25, 'switched']);
  });

  it('treats a repeated tap as one start', async () => {
    const { member, first } = await memberWithTasks();
    const id = requestId();
    const a = (await member.client.post('/timer/start', { taskId: first.id, requestId: id }))
      .body as TimerView;
    const b = (await member.client.post('/timer/start', { taskId: first.id, requestId: id }))
      .body as TimerView;
    expect(b.id).toBe(a.id);
  });

  it('discards runs under a minute (TIME-03)', async () => {
    const { member, first } = await memberWithTasks();
    await member.client.post('/timer/start', { taskId: first.id, requestId: requestId() });
    const stopped = (await member.client.post('/timer/stop')).body as StopTimerResult;
    expect(stopped.entry).toBeNull();
    expect(await TimeEntry.countDocuments()).toBe(0);
  });

  it('logs the minutes on stop and shows them on the task', async () => {
    const { member, first } = await memberWithTasks();
    await member.client.post('/timer/start', {
      taskId: first.id,
      subtaskId: first.subtasks[0]?.id,
      requestId: requestId(),
    });
    await backdateTimer(member.user._id, 40);
    const stopped = (await member.client.post('/timer/stop')).body as StopTimerResult;
    expect([stopped.entry?.minutes, stopped.entry?.subtaskId, stopped.entry?.task?.code]).toEqual([
      40,
      first.subtasks[0]?.id,
      'VG-1',
    ]);
    expect(((await member.client.get(`/tasks/${first.id}`)).body as TaskView).loggedMinutes).toBe(40);
  });

  it('stops the timer when its task is done', async () => {
    const { member, first } = await memberWithTasks();
    await member.client.post('/timer/start', { taskId: first.id, requestId: requestId() });
    await backdateTimer(member.user._id, 10);
    await member.client.patch(`/tasks/${first.id}/subtasks/${first.subtasks[0]?.id}`, { done: true });
    await member.client.post(`/tasks/${first.id}/actions`, { action: 'complete' });
    expect((await member.client.get('/timer')).body).toBeNull();
    expect(await TimeEntry.countDocuments()).toBe(1);
  });
});

describe('forgotten timers (defect A1, TIME-04, PLUS-04)', () => {
  it('stops at the cap or at local midnight, whichever comes first', () => {
    const morning = new Date('2026-12-11T03:00:00Z'); // 09:00 in Dhaka
    expect(autoStopAt({ startedAt: morning }, 'Asia/Dhaka', 600)).toEqual({
      at: new Date('2026-12-11T13:00:00Z'),
      reason: 'cap',
    });
    const evening = new Date('2026-12-11T15:00:00Z'); // 21:00 in Dhaka
    expect(autoStopAt({ startedAt: evening }, 'Asia/Dhaka', 600)).toEqual({
      at: new Date('2026-12-11T18:00:00Z'),
      reason: 'end_of_day',
    });
  });

  it('stops an unanswered "Still working?" timer at the last sign of activity', async () => {
    const { member, first } = await memberWithTasks();
    await member.client.post('/timer/start', { taskId: first.id, requestId: requestId() });
    const startedAt = new Date(Date.now() - 180 * MINUTE);
    await Timer.updateOne(
      { userId: member.user._id },
      { $set: { startedAt, lastActivityAt: new Date(startedAt.getTime() + 50 * MINUTE) } },
    );
    const stopped = (await member.client.post('/timer/stop', { reason: 'idle' })).body as StopTimerResult;
    expect([stopped.entry?.minutes, stopped.entry?.stopReason, stopped.entry?.needsCheck]).toEqual([
      50,
      'idle',
      true,
    ]);
    expect(overdueStop({ startedAt }, 'Asia/Dhaka', { timerCapMinutes: 600 }, new Date())).toBeNull();
  });

  it('never logs more than the cap, and asks the person to check the hours', async () => {
    const { member, first } = await memberWithTasks();
    await member.client.post('/timer/start', { taskId: first.id, requestId: requestId() });
    const startedAt = new Date(Date.now() - 61 * 60 * MINUTE); // the 61 h timer from the defect list
    await Timer.updateOne({ userId: member.user._id }, { $set: { startedAt, lastActivityAt: startedAt } });

    expect(await stopForgottenTimers()).toBe(1);
    const [entry] = (await member.client.get('/time-entries/needs-check')).body as TimeEntryView[];
    expect(entry?.minutes).toBeLessThanOrEqual(600);
    expect(entry?.localDay).toBe(toLocalDay(startedAt, 'Asia/Dhaka'));
    await member.client.post(`/time-entries/${entry?.id}/confirm`);
    expect((await member.client.get('/time-entries/needs-check')).body).toEqual([]);
  });

  it('runs from the scheduler only with the job secret', async () => {
    overrideEnvForTests({ JOB_SECRET: 'a-very-long-job-secret-for-tests' });
    expect((await request(app).post('/api/v1/jobs/tick')).status).toBe(401);
    const ok = await request(app)
      .post('/api/v1/jobs/tick')
      .set('X-Job-Secret', 'a-very-long-job-secret-for-tests');
    expect(ok.status).toBe(200);
    expect((ok.body as { ran: Record<string, unknown> }).ran['stop-forgotten-timers']).toEqual({
      stopped: 0,
    });
  });
});

describe('logging and correcting time (TIME-05, TIME-06)', () => {
  it('logs time, but never for a future day, and only once per request id', async () => {
    const { member, first } = await memberWithTasks();
    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    const body = {
      taskId: first.id,
      minutes: 30,
      localDay: today,
      source: 'quick_add',
      requestId: requestId(),
    };
    expect((await member.client.post('/time-entries', body)).status).toBe(201);
    expect((await member.client.post('/time-entries', body)).status).toBe(201);
    expect(await TimeEntry.countDocuments()).toBe(1);
    expect(
      (await member.client.post('/time-entries', { ...body, localDay: '2999-01-01', requestId: requestId() }))
        .status,
    ).toBe(400);
  });

  it('locks entries after 24 hours; an Admin corrects them with a reason', async () => {
    const { member, first } = await memberWithTasks();
    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    const entry = (
      await member.client.post('/time-entries', { taskId: first.id, minutes: 45, localDay: today })
    ).body as TimeEntryView;
    expect((await member.client.patch(`/time-entries/${entry.id}`, { minutes: 50 })).status).toBe(200);

    await TimeEntry.updateOne({ _id: entry.id }, { $set: { lockedAt: new Date(Date.now() - MINUTE) } });
    expect(code(await member.client.patch(`/time-entries/${entry.id}`, { minutes: 60 }))).toBe(
      'TIME_ENTRY_LOCKED',
    );

    const admin = await signedInAs({ role: 'admin' });
    expect((await admin.client.patch(`/time-entries/${entry.id}`, { minutes: 60 })).status).toBe(400);
    const fixed = (
      await admin.client.patch(`/time-entries/${entry.id}`, {
        minutes: 60,
        reason: 'Forgot to stop at lunch',
      })
    ).body as TimeEntryView;
    expect(fixed.minutes).toBe(60);
  });

  it('shows a Member only their own time', async () => {
    const { member } = await memberWithTasks();
    const other = await signedInAs({ role: 'member' });
    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    expect(
      (await other.client.get(`/time-entries?userId=${member.user._id.toString()}&from=${today}&to=${today}`))
        .status,
    ).toBe(404);
    expect((await member.client.get(`/time-entries?from=${today}&to=${today}`)).status).toBe(200);
  });
});
