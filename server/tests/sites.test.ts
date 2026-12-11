import {
  addDays,
  monthOf,
  toLocalDay,
  weekStartOf,
  type CsWeekView,
  type SitePageView,
  type SiteWeeksView,
  type WallView,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Notification } from '../src/modules/notifications/notification.model';
import { Department } from '../src/modules/org/department.model';
import { Site } from '../src/modules/org/site.model';
import { remindMissingSiteNumbers } from '../src/modules/sites/sites.service';
import { signedInAs } from './helpers';

const today = () => toLocalDay(new Date(), 'Asia/Dhaka');
const lastWeek = () => addDays(weekStartOf(today(), [5]), -7);

async function world() {
  const vape = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
  const admin = await signedInAs({ role: 'admin' });
  const lead = await signedInAs({ role: 'lead', departmentId: vape._id });
  const owner = await signedInAs({ role: 'member', departmentId: vape._id });
  const teammate = await signedInAs({ role: 'member', departmentId: vape._id });
  const shop = await Site.create({ domain: 'shop.test', departmentId: vape._id, ownerId: owner.user._id });
  const blog = await Site.create({ domain: 'blog.test', departmentId: vape._id, ownerId: teammate.user._id });
  return { vape, admin, lead, owner, teammate, shop, blog };
}

describe('site numbers (SITE-01–05)', () => {
  it('lets owners and Leads enter numbers, shows fill rate, change and trend', async () => {
    const { admin, lead, owner, teammate, shop } = await world();
    const id = shop._id.toString();
    expect(
      (await teammate.client.put(`/site-numbers/${id}`, { weekStartDay: lastWeek(), orders: 1 })).status,
    ).toBe(403);
    expect(
      (
        await owner.client.put(`/site-numbers/${id}`, {
          weekStartDay: addDays(lastWeek(), -7),
          sessions: 900,
          orders: 10,
          leads: 4,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await owner.client.put(`/site-numbers/${id}`, {
          weekStartDay: addDays(lastWeek(), 2),
          sessions: 1000,
          orders: 12,
          leads: 5,
        })
      ).status,
    ).toBe(204);
    expect(
      (
        await lead.client.put(`/site-numbers/${id}`, {
          weekStartDay: lastWeek(),
          sessions: 1000,
          orders: 14,
          leads: 5,
          health: 'at_risk',
        })
      ).status,
    ).toBe(204);
    expect(
      (await owner.client.put(`/site-numbers/${id}`, { weekStartDay: addDays(today(), 14), orders: 1 }))
        .status,
    ).toBe(400);

    const view = (await admin.client.get('/site-numbers')).body as SiteWeeksView;
    expect(view.weekStartDay).toBe(lastWeek());
    expect(view).toMatchObject({ filled: 1, total: 2 });
    const row = view.rows.find((candidate) => candidate.siteId === id);
    expect(row).toMatchObject({ health: 'at_risk', week: { orders: 14 }, previous: { orders: 10 } });
    expect(row?.trend).toHaveLength(12);
    expect(row?.trend.at(-1)?.orders).toBe(14);

    const page = (await owner.client.get(`/site-numbers/${id}`)).body as SitePageView;
    expect(page.history.map((week) => week.orders)).toEqual([14, 10]);
    expect(page.canEnter).toBe(true);
  });

  it('reminds owners whose numbers are missing, once per week', async () => {
    const { owner, shop } = await world();
    await owner.client.put(`/site-numbers/${shop._id.toString()}`, { weekStartDay: lastWeek(), orders: 3 });
    expect(await remindMissingSiteNumbers(true)).toBe(1);
    expect(await remindMissingSiteNumbers(true)).toBe(0);
    expect(await Notification.countDocuments({ type: 'site_numbers_missing' })).toBe(1);
  });

  it('puts the month’s numbers in the client report', async () => {
    const { admin, owner, shop } = await world();
    await owner.client.put(`/site-numbers/${shop._id.toString()}`, {
      weekStartDay: lastWeek(),
      sessions: 500,
      orders: 7,
      leads: 2,
    });
    const month = monthOf(lastWeek());
    const report = (
      await admin.client.get(`/insight/client-report?siteId=${shop._id.toString()}&month=${month}`)
    ).body as { numbers: { label: string; value: string }[] };
    expect(report.numbers).toContainEqual({ label: 'Orders', value: '7' });
  });
});

describe('customer service log (DAY-07, SITE-04)', () => {
  it('logs days, weights first reply by chats, scopes the week table, and feeds the wall', async () => {
    const { admin, lead, owner, teammate } = await world();
    await owner.client.put('/cs-log/me', {
      day: today(),
      chats: 30,
      firstReplyMinutes: 10,
      ordersConfirmed: 5,
      complaints: 1,
    });
    await owner.client.put('/cs-log/me', { day: addDays(today(), -1), chats: 10, firstReplyMinutes: 30 });
    await teammate.client.put('/cs-log/me', { day: today(), chats: 5, firstReplyMinutes: null });
    expect((await owner.client.put('/cs-log/me', { day: addDays(today(), 1), chats: 1 })).status).toBe(400);

    const week = (await lead.client.get(`/cs-log/week?weekStartDay=${today()}`)).body as CsWeekView;
    const mine = week.rows.find((row) => row.userId === owner.user._id.toString());
    expect(week.rows).toHaveLength(2);
    if (weekStartOf(addDays(today(), -1), [5]) === weekStartOf(today(), [5]))
      expect(mine).toMatchObject({ days: 2, chats: 40, averageFirstReply: 15 });
    expect(((await teammate.client.get('/cs-log/week')).body as CsWeekView).rows).toHaveLength(1);

    const wall = (await admin.client.get('/insight/wall')).body as WallView;
    expect(wall.customerService).toContainEqual({ label: 'Chats', value: '35' });
  });
});
