import { addDays, toLocalDay, type CommandCenterView } from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Department } from '../src/modules/org/department.model';
import { Task } from '../src/modules/tasks/task.model';
import { TimeEntry } from '../src/modules/time/timeEntry.model';
import { signedInAs } from './helpers';

describe('Command Center (CMD-01–02)', () => {
  it('sums hours against the plan, flags departments, and scopes Leads to their department', async () => {
    const seo = await Department.create({ name: 'SEO', code: 'SEO', color: '#000000' });
    const ops = await Department.create({ name: 'Ops', code: 'OPS', color: '#ffffff' });
    const owner = await signedInAs({ role: 'owner' });
    const lead = await signedInAs({ role: 'lead', departmentId: seo._id, workDays: [0, 1, 2, 3, 4, 5, 6] });
    const member = await signedInAs({
      role: 'member',
      departmentId: ops._id,
      workDays: [0, 1, 2, 3, 4, 5, 6],
    });
    const today = toLocalDay(new Date(), 'Asia/Dhaka');
    const task = await Task.create({
      code: 'SEO-1',
      title: 'Late',
      departmentId: seo._id,
      ownerId: lead.user._id,
      createdById: lead.user._id,
      dueDay: addDays(today, -2),
      firstDueDay: addDays(today, -2),
    });
    await TimeEntry.create({
      userId: lead.user._id,
      taskId: task._id,
      departmentId: seo._id,
      minutes: 120,
      source: 'manual',
      localDay: today,
      lockedAt: new Date(),
    });
    await TimeEntry.create({
      userId: member.user._id,
      taskId: task._id,
      departmentId: ops._id,
      minutes: 60,
      source: 'manual',
      localDay: today,
      lockedAt: new Date(),
    });

    const all = (await owner.client.get(`/insight/command-center?from=${today}&to=${today}`))
      .body as CommandCenterView;
    expect(all.totals.loggedMinutes).toBe(180);
    expect(all.totals.overdue).toBe(1);
    expect(all.hoursByDay[0]?.byDepartment[seo._id.toString()]).toBe(120);
    expect(all.hoursByDay[0]?.planMinutes).toBeGreaterThanOrEqual(2 * 8 * 60);
    expect(all.departments.find((row) => row.departmentId === seo._id.toString())?.needsAttention).toBe(true);
    expect(all.companyTarget).not.toBeUndefined();

    const mine = (await lead.client.get('/insight/command-center')).body as CommandCenterView;
    expect(mine.departmentId).toBe(seo._id.toString());
    expect(mine.hoursByDay).toHaveLength(7);
    expect(mine.totals.loggedMinutes).toBe(120);
    expect(mine.teamNow.map((row) => row.userId)).toEqual([lead.user._id.toString()]);
    expect(mine.companyTarget).toBeNull();
    expect((await lead.client.get(`/insight/command-center?departmentId=${ops._id.toString()}`)).status).toBe(
      404,
    );
    expect((await member.client.get('/insight/command-center')).status).toBe(404);
  });
});
