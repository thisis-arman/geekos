import {
  addDays,
  monthOf,
  toLocalDay,
  type LeadMonthView,
  type LeadView,
  type PipelineView,
} from '@geekos/shared';
import { describe, expect, it } from 'vitest';
import { overrideEnvForTests } from '../src/config/env';
import { remindLeadFollowUps } from '../src/modules/leads/leads.intake';
import { Lead } from '../src/modules/leads/leads.models';
import { Notification } from '../src/modules/notifications/notification.model';
import { Department } from '../src/modules/org/department.model';
import { Site } from '../src/modules/org/site.model';
import { anonymousClient, signedInAs } from './helpers';

const today = () => toLocalDay(new Date(), 'Asia/Dhaka');

async function world() {
  const home = await Department.create({ name: 'HomeCore', code: 'HC', color: '#00aa00' });
  const other = await Department.create({ name: 'VapeGeek', code: 'VG', color: '#aa00aa' });
  const admin = await signedInAs({ role: 'admin' });
  const lead = await signedInAs({ role: 'lead', departmentId: home._id });
  const agent = await signedInAs({ role: 'member', departmentId: home._id });
  const outsider = await signedInAs({ role: 'member', departmentId: other._id });
  const site = await Site.create({
    domain: 'homecore.test',
    departmentId: home._id,
    ownerId: agent.user._id,
  });
  return { home, other, admin, lead, agent, outsider, site };
}

const newLead = (departmentId: string, extra: Record<string, unknown> = {}) => ({
  departmentId,
  receivedDay: today(),
  customer: { name: 'Sara Khan', phone: '+971500000000', email: 'sara@example.test' },
  job: 'AC repair',
  stageKey: 'new',
  ...extra,
});

describe('leads (LEAD-01–05)', () => {
  it('keeps leads inside the department, tracks stages, and summarises the month', async () => {
    const { home, lead, agent, outsider, site } = await world();
    const deptId = home._id.toString();
    const created = (
      await agent.client.post(
        '/leads',
        newLead(deptId, {
          siteId: site._id.toString(),
          partner: 'CoolFix',
          value: { amount: 500, currency: 'AED' },
        }),
      )
    ).body as LeadView;
    expect(created.ownerId).toBe(agent.user._id.toString());
    await agent.client.post('/leads', newLead(deptId));
    expect((await outsider.client.post('/leads', newLead(deptId))).status).toBe(404);
    expect((await outsider.client.get(`/leads?departmentId=${deptId}`)).status).toBe(404);
    expect((await agent.client.post('/leads', newLead(deptId, { stageKey: 'nope' }))).status).toBe(400);

    expect(
      ((await agent.client.patch(`/leads/${created.id}`, { stageKey: 'won' })).body as LeadView).outcome,
    ).toBe('won');
    expect((await agent.client.delete(`/leads/${created.id}`)).status).toBe(403);

    const month = (await lead.client.get('/leads/month')).body as LeadMonthView;
    expect(month).toMatchObject({
      newLeads: 2,
      won: 1,
      winRate: 100,
      partnerPct: 50,
      wonValue: [{ currency: 'AED', amount: 500 }],
    });
    expect(month.byStage.find((stage) => stage.key === 'new')?.count).toBe(1);
    expect(((await agent.client.get('/leads?filter=open')).body as LeadView[]).length).toBe(1);

    // Stages: Leads can rename and add; a stage in use cannot be removed.
    const pipeline = (await lead.client.get(`/lead-pipelines/${deptId}`)).body as PipelineView;
    expect(pipeline.canEdit).toBe(true);
    expect(
      (
        await lead.client.put(`/lead-pipelines/${deptId}`, {
          stages: pipeline.stages.filter((stage) => stage.key !== 'new'),
        })
      ).status,
    ).toBe(409);
    expect((await agent.client.put(`/lead-pipelines/${deptId}`, { stages: pipeline.stages })).status).toBe(
      403,
    );
    const renamed = (
      await lead.client.put(`/lead-pipelines/${deptId}`, {
        stages: [...pipeline.stages, { key: 'visit', label: 'Site visit', outcome: 'open' }],
      })
    ).body as PipelineView;
    expect(renamed.stages.map((stage) => stage.key)).toContain('visit');
  });

  it('exports CSV with contact details only for Admins', async () => {
    const { home, admin, lead } = await world();
    await lead.client.post('/leads', newLead(home._id.toString()));
    expect((await admin.client.get('/leads/export.csv?filter=all')).text).toContain('+971500000000');
    const forLead = (await lead.client.get('/leads/export.csv?filter=all')).text;
    expect(forLead).not.toContain('+971500000000');
    expect(forLead).toContain('Sara');
  });

  it('flags stale leads and reminds owners once a day', async () => {
    const { home, agent } = await world();
    const created = (
      await agent.client.post('/leads', newLead(home._id.toString(), { followUpDay: addDays(today(), -1) }))
    ).body as LeadView;
    expect(created.followUpDue).toBe(true);
    await Lead.updateOne(
      { _id: created.id },
      { $set: { lastTouchedAt: new Date(Date.now() - 4 * 86_400_000) } },
    );
    expect(((await agent.client.get(`/leads?filter=all`)).body as LeadView[])[0]?.stale).toBe(true);
    expect(await remindLeadFollowUps()).toBe(1);
    expect(await remindLeadFollowUps()).toBe(0);
    expect(await Notification.countDocuments({ type: 'lead_follow_up' })).toBe(1);
  });
});

describe('website form webhook (LEAD-06)', () => {
  it('needs the secret, reads Elementor-style fields and lands in the site department', async () => {
    const { home, site, agent } = await world();
    overrideEnvForTests({ LEAD_WEBHOOK_SECRET: 'a-very-long-test-secret-value-123' });
    const web = await anonymousClient();
    expect(
      (await web.post('/leads/webhook?site=homecore.test&key=wrong').type('form').send({ name: 'X' })).status,
    ).toBe(404);
    const ok = await web
      .post('/leads/webhook?site=www.homecore.test&key=a-very-long-test-secret-value-123')
      .type('form')
      .send({
        'fields[name][value]': 'Omar',
        'fields[phone][value]': '0501234567',
        'fields[service][value]': 'Deep cleaning',
      });
    expect(ok.status).toBe(201);
    const stored = await Lead.findById(ok.body.id).lean();
    expect(stored).toMatchObject({
      source: 'webhook',
      stageKey: 'new',
      customer: { name: 'Omar', phone: '0501234567' },
      job: 'Deep cleaning',
    });
    expect(stored?.departmentId.toString()).toBe(home._id.toString());
    expect(stored?.ownerId?.toString()).toBe(agent.user._id.toString());
    expect(monthOf(stored?.receivedDay ?? '')).toBe(monthOf(today()));
    void site;
  });
});
