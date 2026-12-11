import { addDays, monthOf, toLocalDay, type ClientReportView, type ReportView } from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Department } from '../src/modules/org/department.model';
import { Site } from '../src/modules/org/site.model';
import { Compensation } from '../src/modules/people/compensation.model';
import { Task } from '../src/modules/tasks/task.model';
import { TimeEntry } from '../src/modules/time/timeEntry.model';
import { signedInAs } from './helpers';

async function world() {
  const seo = await Department.create({ name: 'SEO', code: 'SEO', color: '#000000' });
  const owner = await signedInAs({ role: 'owner' });
  const admin = await signedInAs({ role: 'admin' });
  const writer = await signedInAs({ role: 'member', departmentId: seo._id, workDays: [0, 1, 2, 3, 4, 5, 6] });
  const site = await Site.create({ domain: 'client.test', departmentId: seo._id });
  const today = toLocalDay(new Date(), 'Asia/Dhaka');
  const task = await Task.create({
    code: 'SEO-1',
    title: '=SUM(A1), "quoted"',
    departmentId: seo._id,
    siteId: site._id,
    ownerId: writer.user._id,
    createdById: writer.user._id,
    status: 'done',
    doneAt: new Date(),
    dueDay: today,
    firstDueDay: today,
  });
  for (const back of [0, 1, 20]) {
    await TimeEntry.create({
      userId: writer.user._id,
      taskId: task._id,
      departmentId: seo._id,
      siteId: site._id,
      minutes: 60,
      source: 'manual',
      localDay: addDays(today, -back),
      lockedAt: new Date(),
    });
  }
  await Compensation.create({
    userId: writer.user._id,
    salary: { amountMinor: 30_000_00, currency: 'BDT' },
  });
  return { seo, owner, admin, writer, site, today, task };
}

describe('reports (REP-01–06)', () => {
  it('groups by day for short ranges and by week for long ones, with KPIs; cost only for the Owner', async () => {
    const { owner, admin, writer, site, today } = await world();
    const week = (await owner.client.get(`/insight/report?from=${addDays(today, -6)}&to=${today}`))
      .body as ReportView;
    expect(week.buckets).toHaveLength(7);
    expect(week.timesheet[0]?.minutes.slice(-2)).toEqual([60, 60]);
    expect(week.kpis).toMatchObject({
      loggedMinutes: 120,
      done: 1,
      due: 1,
      onTimePct: 100,
      averageDayMinutes: 60,
    });
    expect(week.bySite[0]).toMatchObject({ siteId: site._id.toString(), minutes: 120 });
    expect(week.bySite[0]?.cost?.amount).toBeGreaterThan(0);

    const month = (await admin.client.get(`/insight/report?from=${addDays(today, -27)}&to=${today}`))
      .body as ReportView;
    expect(month.buckets).toHaveLength(4);
    expect(month.kpis.loggedMinutes).toBe(180);
    expect(month.bySite[0]?.cost).toBeNull();
    expect((await writer.client.get('/insight/report')).status).toBe(404);
  });

  it('exports CSV safely and builds the monthly client report', async () => {
    const { admin, site, today } = await world();
    const csv = await admin.client.get(`/insight/time-entries.csv?from=${addDays(today, -6)}&to=${today}`);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(`"'=SUM(A1), ""quoted"""`);
    expect(csv.text.trim().split('\r\n')).toHaveLength(3);

    const client = (
      await admin.client.get(`/insight/client-report?siteId=${site._id.toString()}&month=${monthOf(today)}`)
    ).body as ClientReportView;
    expect(client.done.map((task) => task.code)).toEqual(['SEO-1']);
    expect(client.minutes).toBeGreaterThanOrEqual(60);
  });
});
