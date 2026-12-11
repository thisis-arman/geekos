import { type WallView } from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Department } from '../src/modules/org/department.model';
import { Task } from '../src/modules/tasks/task.model';
import { Timer } from '../src/modules/time/timer.model';
import { anonymousClient, signedInAs } from './helpers';

describe('wall screen (WALL-01–02)', () => {
  it('shows live timers and alerts, and works from a revocable read-only link', async () => {
    const seo = await Department.create({ name: 'SEO', code: 'SEO', color: '#123456' });
    const admin = await signedInAs({ role: 'admin' });
    const member = await signedInAs({ role: 'member', departmentId: seo._id });
    const task = await Task.create({
      code: 'SEO-1',
      title: 'Write',
      departmentId: seo._id,
      ownerId: member.user._id,
      createdById: member.user._id,
      status: 'in_progress',
      dueDay: '2020-01-01',
      firstDueDay: '2020-01-01',
    });
    await Timer.create({
      userId: member.user._id,
      taskId: task._id,
      startedAt: new Date(),
      lastActivityAt: new Date(),
      startRequestId: 'wall-test',
    });

    const wall = (await admin.client.get('/insight/wall')).body as WallView;
    expect(wall.working.map((row) => row.code)).toEqual(['SEO-1']);
    expect(wall.alerts.map((alert) => alert.kind)).toContain('overdue');
    expect((await member.client.get('/insight/wall')).status).toBe(404);

    const tv = await anonymousClient();
    expect((await tv.get('/wall/not-a-real-token')).status).toBe(404);
    expect((await member.client.post('/insight/wall-link')).status).toBe(403);
    const { token } = (await admin.client.post('/insight/wall-link')).body as { token: string };
    expect(((await tv.get(`/wall/${token}`)).body as WallView).working).toHaveLength(1);

    const { token: second } = (await admin.client.post('/insight/wall-link')).body as { token: string };
    expect((await tv.get(`/wall/${token}`)).status).toBe(404);
    await admin.client.delete('/insight/wall-link');
    expect((await tv.get(`/wall/${second}`)).status).toBe(404);
  });
});
