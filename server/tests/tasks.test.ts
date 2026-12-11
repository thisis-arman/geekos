import {
  type ActivityView,
  type ApiErrorBody,
  type BulkResult,
  type Page,
  type TaskSummary,
  type TaskView,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Department } from '../src/modules/org/department.model';
import { Site } from '../src/modules/org/site.model';
import { type Client, signedInAs } from './helpers';

const code = (res: { body: unknown }) => (res.body as ApiErrorBody).error.code;

/** A department with a Lead, a Member and an Admin, all signed in. */
async function team() {
  const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
  const other = await Department.create({ name: 'HomeCore', code: 'HC', color: '#1f9d6b' });
  const admin = await signedInAs({ role: 'admin' });
  const lead = await signedInAs({ role: 'lead', departmentId: department._id });
  const member = await signedInAs({ role: 'member', departmentId: department._id });
  return { department, other, admin, lead, member };
}

async function newTask(client: Client, body: Record<string, unknown>): Promise<TaskView> {
  const res = await client.post('/tasks', body);
  expect(res.status, JSON.stringify(res.body)).toBe(201);
  return res.body as TaskView;
}

describe('creating tasks (TASK-01, TASK-02)', () => {
  it('gives each department its own codes that never repeat', async () => {
    const { department, other, admin } = await team();
    const base = { title: 'Write meta titles', ownerId: admin.user._id.toString() };
    const first = await newTask(admin.client, { ...base, departmentId: department._id.toString() });
    const second = await newTask(admin.client, { ...base, departmentId: department._id.toString() });
    const homecore = await newTask(admin.client, { ...base, departmentId: other._id.toString() });
    expect([first.code, second.code, homecore.code]).toEqual(['VG-1', 'VG-2', 'HC-1']);

    await admin.client.delete(`/tasks/${second.id}`, { confirm: 'DELETE' }); // Admin cannot delete…
    const third = await newTask(admin.client, { ...base, departmentId: department._id.toString() });
    expect(third.code).toBe('VG-3');
  });

  it('creates subtasks and checks the site belongs to the department', async () => {
    const { department, other, lead } = await team();
    const site = await Site.create({ domain: 'homecore.ae', departmentId: other._id });
    const bad = await lead.client.post('/tasks', {
      title: 'Fix',
      departmentId: department._id.toString(),
      ownerId: lead.user._id.toString(),
      siteId: site._id.toString(),
    });
    expect(bad.status).toBe(400);
    expect((bad.body as ApiErrorBody).error.field).toBe('siteId');

    const task = await newTask(lead.client, {
      title: 'Launch page',
      departmentId: department._id.toString(),
      ownerId: lead.user._id.toString(),
      estimateMinutes: 120,
      subtasks: [{ title: 'Copy' }, { title: 'Design', required: true }],
    });
    expect(task.subtasks.map((subtask) => [subtask.title, subtask.required, subtask.order])).toEqual([
      ['Copy', false, 0],
      ['Design', true, 1],
    ]);
  });

  it('lets a Member create tasks only for themselves', async () => {
    const { department, member, lead } = await team();
    const forLead = await member.client.post('/tasks', {
      title: 'Do it',
      departmentId: department._id.toString(),
      ownerId: lead.user._id.toString(),
    });
    expect(forLead.status).toBe(403);
    await newTask(member.client, {
      title: 'Do it',
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
    });
  });
});

describe('who sees which task (docs/04-permissions.md)', () => {
  it("hides other people's tasks from Members with a 404", async () => {
    const { department, other, admin, lead, member } = await team();
    const leadsTask = await newTask(admin.client, {
      title: 'Lead work',
      departmentId: department._id.toString(),
      ownerId: lead.user._id.toString(),
    });
    const elsewhere = await newTask(admin.client, {
      title: 'HomeCore work',
      departmentId: other._id.toString(),
      ownerId: admin.user._id.toString(),
    });

    expect((await member.client.get(`/tasks/${leadsTask.id}`)).status).toBe(404);
    expect((await lead.client.get(`/tasks/${leadsTask.id}`)).status).toBe(200);
    expect((await lead.client.get(`/tasks/${elsewhere.id}`)).status).toBe(404);

    const listed = (await lead.client.get('/tasks')).body as Page<TaskSummary>;
    expect(listed.items.map((task) => task.title)).toEqual(['Lead work']);
  });

  it('shows a Member a task once they own a subtask on it', async () => {
    const { department, admin, member } = await team();
    const task = await newTask(admin.client, {
      title: 'Shared',
      departmentId: department._id.toString(),
      ownerId: admin.user._id.toString(),
    });
    await admin.client.post(`/tasks/${task.id}/subtasks`, {
      title: 'Your part',
      ownerId: member.user._id.toString(),
    });
    const mine = (await member.client.get('/tasks?scope=mine')).body as Page<TaskSummary>;
    expect(mine.items.map((item) => item.id)).toEqual([task.id]);
  });
});

describe('status changes (TASK-03, TASK-04, TASK-06)', () => {
  it("sends a Member's work to the reviewer and lets the reviewer approve", async () => {
    const { department, lead, member } = await team();
    const task = await newTask(member.client, {
      title: 'Article',
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
      reviewerId: lead.user._id.toString(),
    });
    expect(task.permissions.actions).toEqual(['start', 'complete']);

    const done = (await member.client.post(`/tasks/${task.id}/actions`, { action: 'complete' }))
      .body as TaskView;
    expect(done.status).toBe('in_review');
    expect((await member.client.post(`/tasks/${task.id}/actions`, { action: 'approve' })).status).toBe(409);

    const noNote = await lead.client.post(`/tasks/${task.id}/actions`, { action: 'send_back' });
    expect(noNote.status).toBe(400);
    const approved = (await lead.client.post(`/tasks/${task.id}/actions`, { action: 'approve' }))
      .body as TaskView;
    expect(approved.status).toBe('done');
    expect(approved.doneAt).not.toBeNull();
  });

  it('refuses done while a required subtask is open', async () => {
    const { department, member } = await team();
    const task = await newTask(member.client, {
      title: 'Page',
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
      subtasks: [{ title: 'Check links', required: true }],
    });
    const blocked = await member.client.post(`/tasks/${task.id}/actions`, { action: 'complete' });
    expect(code(blocked)).toBe('REQUIRED_SUBTASKS_OPEN');

    const subtaskId = task.subtasks[0]?.id;
    await member.client.patch(`/tasks/${task.id}/subtasks/${subtaskId}`, { done: true });
    expect(
      ((await member.client.post(`/tasks/${task.id}/actions`, { action: 'complete' })).body as TaskView)
        .status,
    ).toBe('done');
    expect(code(await member.client.post(`/tasks/${task.id}/actions`, { action: 'complete' }))).toBe(
      'TASK_TRANSITION_NOT_ALLOWED',
    );
  });
});

describe('due dates (TASK-07, TASK-08)', () => {
  it('keeps the first due date and marks later moves', async () => {
    const { department, member } = await team();
    const task = await newTask(member.client, {
      title: 'Report',
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
      dueDay: '2026-12-14',
    });
    expect(task.moved).toBe(false);
    const moved = (await member.client.patch(`/tasks/${task.id}`, { dueDay: '2026-12-16' })).body as TaskView;
    expect([moved.firstDueDay, moved.dueDay, moved.moved]).toEqual(['2026-12-14', '2026-12-16', true]);

    const tomorrow = (await member.client.post(`/tasks/${task.id}/move-to-tomorrow`)).body as TaskView;
    expect(tomorrow.dueDay).not.toBe('2026-12-16');
    expect(tomorrow.firstDueDay).toBe('2026-12-14');
  });
});

describe('archive, delete, history and bulk (TASK-10, TASK-11, TASK-14)', () => {
  it('archives and restores; only the Owner deletes, after typing DELETE', async () => {
    const { department, admin, member } = await team();
    const task = await newTask(member.client, {
      title: 'Old',
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
    });
    expect(((await member.client.post(`/tasks/${task.id}/archive`)).body as TaskView).archived).toBe(true);
    expect((await member.client.patch(`/tasks/${task.id}`, { title: 'Renamed' })).status).toBe(409);
    expect(((await member.client.get('/tasks')).body as Page<TaskSummary>).items).toHaveLength(0);
    expect(((await member.client.get('/tasks?archived=true')).body as Page<TaskSummary>).items).toHaveLength(
      1,
    );
    await member.client.post(`/tasks/${task.id}/restore`);

    expect((await admin.client.delete(`/tasks/${task.id}`, { confirm: 'DELETE' })).status).toBe(403);
    const owner = await signedInAs({ role: 'owner' });
    expect((await owner.client.delete(`/tasks/${task.id}`, { confirm: 'delete' })).status).toBe(400);
    expect((await owner.client.delete(`/tasks/${task.id}`, { confirm: 'DELETE' })).status).toBe(204);
    expect((await member.client.get(`/tasks/${task.id}`)).status).toBe(404);
  });

  it('records who changed what', async () => {
    const { department, member } = await team();
    const task = await newTask(member.client, {
      title: 'Draft',
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
    });
    await member.client.patch(`/tasks/${task.id}`, { title: 'Final', priority: 'high' });
    await member.client.post(`/tasks/${task.id}/actions`, { action: 'start' });
    const history = (await member.client.get(`/tasks/${task.id}/history`)).body as ActivityView[];
    expect(history.map((entry) => entry.action)).toEqual(['task.created', 'task.updated', 'task.start']);
    expect(history[1]?.after).toEqual({ title: 'Final', priority: 'high' });
  });

  it('changes several tasks at once and reports the ones it could not change', async () => {
    const { department, other, lead, admin } = await team();
    const mine = await newTask(lead.client, {
      title: 'Alpha',
      departmentId: department._id.toString(),
      ownerId: lead.user._id.toString(),
    });
    const notMine = await newTask(admin.client, {
      title: 'Beta',
      departmentId: other._id.toString(),
      ownerId: admin.user._id.toString(),
    });
    const result = (
      await lead.client.post('/tasks/bulk', {
        taskIds: [mine.id, notMine.id],
        set: { dueDay: '2026-12-20', action: 'start' },
      })
    ).body as BulkResult;
    expect(result.updated).toEqual([mine.id]);
    expect(result.failed.map((failure) => failure.id)).toEqual([notMine.id]);
  });
});

describe('links and blockers (TASK-13, TASK-15)', () => {
  it('accepts only https links and refuses a task blocking itself', async () => {
    const { department, member } = await team();
    const base = {
      title: 'Linked',
      departmentId: department._id.toString(),
      ownerId: member.user._id.toString(),
    };
    expect(
      (await member.client.post('/tasks', { ...base, links: [{ title: 'Doc', url: 'http://example.com' }] }))
        .status,
    ).toBe(400);
    const task = await newTask(member.client, {
      ...base,
      links: [{ title: 'Doc', url: 'https://docs.google.com/x' }],
    });
    expect((await member.client.patch(`/tasks/${task.id}`, { blockedByTaskId: task.id })).status).toBe(400);
    const other = await newTask(member.client, { ...base, blockedByTaskId: task.id });
    expect(((await member.client.get(`/tasks/${other.id}`)).body as TaskView).blockedBy?.code).toBe(
      task.code,
    );
  });
});
