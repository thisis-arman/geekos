import {
  type ApiErrorBody,
  type BootView,
  type DepartmentView,
  type SettingsView,
  type SiteView,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Activity } from '../src/modules/activity/activity.model';
import { Counter } from '../src/modules/platform/counter.model';
import { createPerson, signedInAs } from './helpers';

const code = (res: { body: unknown }) => (res.body as ApiErrorBody).error.code;

async function adminWithDepartment() {
  const { client, user } = await signedInAs({ role: 'admin' });
  const department = (await client.post('/departments', { name: 'VapeGeek', code: 'vg', color: '#7c5cff' }))
    .body as DepartmentView;
  return { client, user, department };
}

describe('company settings (ORG-01, ORG-06)', () => {
  it('lets only the Owner change settings and see the company target', async () => {
    const { client: owner } = await signedInAs({ role: 'owner' });
    const res = await owner.patch('/settings', {
      weekendDays: [5, 6],
      companyTarget: { current: 'AED 40k', target: 'AED 100k', note: 'By June' },
    });
    expect((res.body as SettingsView).weekendDays).toEqual([5, 6]);
    expect((res.body as SettingsView).companyTarget?.target).toBe('AED 100k');

    const { client: admin } = await signedInAs({ role: 'admin' });
    expect((await admin.patch('/settings', { hoursPerDay: 6 })).status).toBe(403);
    const seen = (await admin.get('/settings')).body as SettingsView;
    expect(seen.weekendDays).toEqual([5, 6]);
    expect(seen.companyTarget).toBeNull();
  });
});

describe('departments (ORG-02)', () => {
  it('stores the code in capitals and refuses a duplicate', async () => {
    const { client, department } = await adminWithDepartment();
    expect(department.code).toBe('VG');
    expect((await client.post('/departments', { name: 'Vape 2', code: 'VG', color: '#000000' })).status).toBe(
      409,
    );
  });

  it('freezes the code once the department has tasks', async () => {
    const { client, department } = await adminWithDepartment();
    expect((await client.patch(`/departments/${department.id}`, { code: 'VGK' })).status).toBe(200);
    await Counter.create({ _id: 'task:VGK', seq: 3 });
    expect((await client.patch(`/departments/${department.id}`, { code: 'VAPE' })).status).toBe(409);
  });

  it('is managed by Owners and Admins only', async () => {
    const { client } = await signedInAs({ role: 'lead' });
    expect(
      (await client.post('/departments', { name: 'HomeCore', code: 'HC', color: '#1f9d6b' })).status,
    ).toBe(403);
  });
});

describe('sites (ORG-03, BOARD-07)', () => {
  it('cleans the domain and records the change in the activity log', async () => {
    const { client, department } = await adminWithDepartment();
    const res = await client.post('/sites', {
      domain: 'https://VapeGeek.ae/shop',
      departmentId: department.id,
    });
    expect((res.body as SiteView).domain).toBe('vapegeek.ae');
    expect(await Activity.exists({ action: 'site.created' })).toBeTruthy();
  });

  it("lets a Lead change health only for their own department's sites", async () => {
    const { client: admin, department } = await adminWithDepartment();
    const other = (await admin.post('/departments', { name: 'HomeCore', code: 'HC', color: '#1f9d6b' }))
      .body as DepartmentView;
    const own = (await admin.post('/sites', { domain: 'vapegeek.ae', departmentId: department.id }))
      .body as SiteView;
    const foreign = (await admin.post('/sites', { domain: 'homecore.ae', departmentId: other.id }))
      .body as SiteView;

    const { client: lead } = await signedInAs({ role: 'lead', departmentId: own.departmentId as never });
    expect((await lead.put(`/sites/${own.id}/health`, { health: 'at_risk' })).body).toMatchObject({
      health: 'at_risk',
    });
    expect((await lead.put(`/sites/${foreign.id}/health`, { health: 'behind' })).status).toBe(403);
    expect((await lead.patch(`/sites/${own.id}`, { note: 'x' })).status).toBe(403);
  });
});

describe('holidays (ORG-04)', () => {
  it('adds holidays per group and lists them by date range', async () => {
    const { client } = await signedInAs({ role: 'admin' });
    await client.post('/holidays', { day: '2026-12-16', name: 'Victory Day', scope: 'bangladesh' });
    await client.post('/holidays', { day: '2026-12-02', name: 'UAE National Day', scope: 'uae' });
    expect(
      code(await client.post('/holidays', { day: '2026-12-16', name: 'Again', scope: 'bangladesh' })),
    ).toBe('CONFLICT');
    const list = (await client.get('/holidays?from=2026-12-10&to=2026-12-31')).body as { name: string }[];
    expect(list.map((holiday) => holiday.name)).toEqual(['Victory Day']);
  });

  it('refuses Members (A6: every write is checked on the server)', async () => {
    const { client } = await signedInAs({ role: 'member' });
    expect((await client.post('/holidays', { day: '2026-12-16', name: 'Victory Day' })).status).toBe(403);
  });
});

describe('boot (NFR-17)', () => {
  it('returns me, settings, departments, sites and people in one response', async () => {
    const { client, department } = await adminWithDepartment();
    await createPerson({ status: 'inactive', name: 'Former Colleague' });
    const boot = (await client.get('/boot')).body as BootView;
    expect(boot.me.role).toBe('admin');
    expect(boot.departments.map((item) => item.id)).toContain(department.id);
    expect(boot.people.some((person) => person.name === 'Former Colleague')).toBe(true);
    expect(boot.settings.defaultTimeZone).toBe('Asia/Dhaka');
  });
});
