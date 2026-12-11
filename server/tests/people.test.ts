import {
  type ApiErrorBody,
  type CompensationView,
  type PersonSummary,
  type PersonView,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { Session } from '../src/modules/auth/session.model';
import { Department } from '../src/modules/org/department.model';
import { anonymousClient, createPerson, signIn, signedInAs, TEST_PASSWORD } from './helpers';

const code = (res: { body: unknown }) => (res.body as ApiErrorBody).error.code;

const newPerson = (overrides: object = {}) => ({
  name: 'Fuad Sazid',
  email: 'fuad@adgeek.test',
  role: 'lead',
  temporaryPassword: 'welcome-to-geekos-1',
  ...overrides,
});

describe('adding people (AUTH-05)', () => {
  it('lets an Admin add a Member who must change the temporary password', async () => {
    const { client } = await signedInAs({ role: 'admin' });
    const res = await client.post('/people', newPerson({ role: 'member' }));
    expect(res.status).toBe(201);
    expect((res.body as PersonView).timeZone).toBe('Asia/Dhaka');
    const newcomer = await signIn('fuad@adgeek.test', 'welcome-to-geekos-1');
    expect((await newcomer.get('/auth/me')).body).toMatchObject({ mustChangePassword: true });
  });

  it('allows only the Owner to add Owners and Admins', async () => {
    const { client: admin } = await signedInAs({ role: 'admin' });
    expect((await admin.post('/people', newPerson({ role: 'admin' }))).status).toBe(403);
    const { client: owner } = await signedInAs({ role: 'owner' });
    expect((await owner.post('/people', newPerson({ role: 'admin' }))).status).toBe(201);
  });

  it('refuses Leads and Members', async () => {
    for (const role of ['lead', 'member'] as const) {
      const { client } = await signedInAs({ role });
      expect((await client.post('/people', newPerson({ email: `${role}@x.test` }))).status).toBe(403);
    }
  });

  it('refuses a duplicate email and an unknown department', async () => {
    const existing = await createPerson();
    const { client } = await signedInAs({ role: 'admin' });
    expect(code(await client.post('/people', newPerson({ email: existing.email })))).toBe('EMAIL_TAKEN');
    expect(
      (await client.post('/people', newPerson({ departmentId: '64b000000000000000000000' }))).status,
    ).toBe(400);
  });
});

describe('roles and the last Owner', () => {
  it('stops an Admin from promoting someone to Admin', async () => {
    const member = await createPerson();
    const { client } = await signedInAs({ role: 'admin' });
    expect((await client.patch(`/people/${member._id}`, { role: 'admin' })).status).toBe(403);
    expect((await client.patch(`/people/${member._id}`, { role: 'lead' })).status).toBe(200);
  });

  it('never leaves the company without an active Owner', async () => {
    const { user: owner, client } = await signedInAs({ role: 'owner' });
    expect(code(await client.patch(`/people/${owner._id}`, { role: 'admin' }))).toBe('LAST_OWNER');
    expect(code(await client.post(`/people/${owner._id}/deactivate`))).toBe('LAST_OWNER');
    await createPerson({ role: 'owner' });
    expect((await client.patch(`/people/${owner._id}`, { role: 'admin' })).status).toBe(200);
  });
});

describe('deactivating (AUTH-08)', () => {
  it('blocks sign-in and ends every session, but keeps the person in the directory', async () => {
    const member = await createPerson();
    const memberClient = await signIn(member.email);
    const { client: admin } = await signedInAs({ role: 'admin' });
    await admin.post(`/people/${member._id}/deactivate`);
    expect((await memberClient.get('/auth/me')).status).toBe(401);
    expect(await Session.countDocuments({ userId: member._id })).toBe(0);
    const login = await (
      await anonymousClient()
    ).post('/auth/login', { email: member.email, password: TEST_PASSWORD });
    expect(login.status).toBe(401);
    const all = (await admin.get('/people?status=all')).body as PersonSummary[];
    expect(all.find((person) => person.id === member._id.toString())?.status).toBe('inactive');
  });
});

describe('per-person settings (ORG-05)', () => {
  it('stores time zone, weekly minutes, work days and leave days', async () => {
    const department = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#7c5cff' });
    const member = await createPerson();
    const { client } = await signedInAs({ role: 'admin' });
    const res = await client.patch(`/people/${member._id}`, {
      timeZone: 'Asia/Dubai',
      weeklyMinutes: 1200,
      workDays: [1, 2, 3],
      annualLeaveDays: 20,
      departmentId: department._id.toString(),
    });
    expect(res.body).toMatchObject({
      timeZone: 'Asia/Dubai',
      weeklyMinutes: 1200,
      workDays: [1, 2, 3],
      annualLeaveDays: 20,
    });
  });

  it('rejects an unknown time zone', async () => {
    const member = await createPerson();
    const { client } = await signedInAs({ role: 'admin' });
    expect((await client.patch(`/people/${member._id}`, { timeZone: 'Mars/Base' })).status).toBe(400);
  });
});

describe('pay data (GRW-01, NFR-14)', () => {
  it('is set by the Owner and seen only by the Owner and the person', async () => {
    const member = await createPerson();
    const { client: owner } = await signedInAs({ role: 'owner' });
    const saved = await owner.put(`/people/${member._id}/compensation`, {
      salary: { amount: 45000, currency: 'BDT' },
      salaryCap: { amount: 60000, currency: 'BDT' },
      capByDay: '2027-06-30',
      growthNote: 'Own the VapeGeek SEO roadmap',
    });
    expect((saved.body as CompensationView).salary).toEqual({ amount: 45000, currency: 'BDT' });

    const self = await signIn(member.email);
    expect(
      ((await self.get(`/people/${member._id}/compensation`)).body as CompensationView).salaryCap?.amount,
    ).toBe(60000);

    for (const role of ['admin', 'lead', 'member'] as const) {
      const { client } = await signedInAs({ role });
      const res = await client.get(`/people/${member._id}/compensation`);
      expect(res.status).toBe(404);
      expect(
        (
          await client.put(`/people/${member._id}/compensation`, {
            salary: null,
            salaryCap: null,
            capByDay: null,
            growthNote: null,
          })
        ).status,
      ).toBe(404);
    }
  });

  it('never appears in the directory or person responses', async () => {
    const member = await createPerson();
    const { client: owner } = await signedInAs({ role: 'owner' });
    await owner.put(`/people/${member._id}/compensation`, {
      salary: { amount: 45000, currency: 'BDT' },
      salaryCap: null,
      capByDay: null,
      growthNote: null,
    });
    const text = JSON.stringify([
      (await owner.get('/people')).body,
      (await owner.get(`/people/${member._id}`)).body,
    ]);
    expect(text).not.toMatch(/salary|45000/);
  });
});
