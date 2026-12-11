/**
 * End-to-end journeys through the HTTP API, the way the app uses it (NFR-24): real password
 * sign-in, CSRF, cookies, then whole flows across modules. Browser-level tests can drive the
 * same flows later; these keep the contracts between screens and server honest.
 */
import {
  addDays,
  toLocalDay,
  type LeaveBalance,
  type LeaveView,
  type ReviewItem,
  type TaskView,
  type CommandCenterView,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Department } from '../src/modules/org/department.model';
import { createPerson, signIn } from './helpers';

const today = () => toLocalDay(new Date(), 'Asia/Dhaka');
const everyDay = [0, 1, 2, 3, 4, 5, 6];

async function team() {
  const seo = await Department.create({ name: 'SEO', code: 'SEO', color: '#123456' });
  const people = {
    owner: await createPerson({ role: 'owner' }),
    admin: await createPerson({ role: 'admin' }),
    lead: await createPerson({ role: 'lead', departmentId: seo._id, workDays: everyDay }),
    writer: await createPerson({
      role: 'member',
      departmentId: seo._id,
      workDays: everyDay,
      annualLeaveDays: 14,
    }),
  };
  return { seo, ...people };
}

describe('journeys (NFR-24)', () => {
  it('task flow: plan → timer → send for review → approve, visible on the Command Center', async () => {
    const { seo, owner, lead, writer } = await team();
    const ownerApp = await signIn(owner.email);
    const writerApp = await signIn(writer.email);
    const leadApp = await signIn(lead.email);

    const created = await ownerApp.post('/tasks', {
      title: 'Write the pillar page',
      departmentId: seo._id.toString(),
      ownerId: writer._id.toString(),
      reviewerId: lead._id.toString(),
      dueDay: today(),
    });
    expect(created.status).toBe(201);
    const taskId = (created.body as TaskView).id;

    expect((await writerApp.post('/timer/start', { taskId, requestId: 'journey-start-1' })).status).toBe(200);
    expect((await writerApp.get('/timer')).body).toMatchObject({ taskId });
    expect((await writerApp.post('/timer/stop', {})).status).toBe(200);
    expect((await writerApp.post('/time-entries', { taskId, minutes: 45, localDay: today() })).status).toBe(
      201,
    );

    // Starting the timer already moved the task to In progress.
    expect(((await writerApp.get(`/tasks/${taskId}`)).body as TaskView).status).toBe('in_progress');
    expect(
      ((await writerApp.post(`/tasks/${taskId}/actions`, { action: 'complete' })).body as TaskView).status,
    ).toBe('in_review');
    const inbox = (await leadApp.get('/review')).body as ReviewItem[];
    expect(inbox.some((item) => item.kind === 'task' && item.task.id === taskId)).toBe(true);
    expect(
      ((await leadApp.post(`/tasks/${taskId}/actions`, { action: 'approve' })).body as TaskView).status,
    ).toBe('done');

    const command = (await ownerApp.get(`/insight/command-center?from=${today()}&to=${today()}`))
      .body as CommandCenterView;
    expect(command.totals.loggedMinutes).toBeGreaterThanOrEqual(45);
    expect(command.totals.done).toBe(1);

    expect((await writerApp.post('/auth/logout')).status).toBeLessThan(300);
    expect((await writerApp.get('/boot')).status).toBe(401);
  });

  it('leave: request → shows in the review inbox → approve → balance drops', async () => {
    const { admin, writer } = await team();
    const writerApp = await signIn(writer.email);
    const adminApp = await signIn(admin.email);
    const start = addDays(today(), 10);
    const requested = await writerApp.post('/leave', {
      startDay: start,
      endDay: addDays(start, 1),
      kind: 'annual',
    });
    expect(requested.status).toBe(201);
    const leave = requested.body as LeaveView;
    expect(leave.status).toBe('pending');
    const inbox = (await adminApp.get('/review')).body as ReviewItem[];
    expect(inbox.some((item) => item.kind === 'leave' && item.leave.id === leave.id)).toBe(true);
    expect(
      ((await adminApp.post(`/leave/${leave.id}/decision`, { decision: 'approve' })).body as LeaveView)
        .status,
    ).toBe('approved');
    const balance = (await writerApp.get('/leave/balance')).body as LeaveBalance;
    expect(balance.used).toBe(2);
  });
});
