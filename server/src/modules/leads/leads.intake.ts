/**
 * Website forms (LEAD-06) and follow-up reminders (LEAD-05).
 *
 * Webhook: POST /api/v1/leads/webhook?key=<LEAD_WEBHOOK_SECRET>&site=<domain>
 * Works with Elementor and WordPress form plugins, which post form fields (urlencoded or JSON)
 * and cannot set custom headers; the `X-Lead-Secret` header is accepted too. Field names are
 * matched loosely ("Your Name", "phone_number", "Service"...). The site decides the department.
 */
import { toLocalDay } from '@geekos/shared';
import { env } from '../../config/env';
import { errors } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { safeEqual } from '../../lib/tokens';
import { getSettings, Site } from '../org';
import { notify } from '../notifications';
import { User } from '../people/user.model';
import { Lead, type LeadDoc } from './leads.models';
import { pipelineDoc } from './leads.service';

const FIELD_PATTERNS: [keyof Fields, RegExp][] = [
  ['email', /e-?mail/],
  ['phone', /phone|mobile|whats ?app|tel/],
  ['area', /area|location|city|address|community/],
  ['job', /service|job|message|details|request|project|description/],
  ['name', /name/],
];
interface Fields {
  name?: string;
  phone?: string;
  email?: string;
  area?: string;
  job?: string;
}

/** Elementor sends `fields[name][value]`-style or flat keys; both end up as label → value here. */
export function readFormFields(body: unknown): Fields {
  const flat: [string, string][] = [];
  const walk = (value: unknown, key: string) => {
    if (typeof value === 'string' || typeof value === 'number')
      flat.push([key.toLowerCase(), String(value).trim()]);
    else if (value && typeof value === 'object')
      for (const [inner, child] of Object.entries(value))
        walk(child, inner === 'value' ? key : `${key} ${inner}`);
  };
  walk(body, '');
  const fields: Fields = {};
  for (const [key, value] of flat) {
    if (!value) continue;
    const match = FIELD_PATTERNS.find(([, pattern]) => pattern.test(key));
    if (match && !fields[match[0]]) fields[match[0]] = value.slice(0, match[0] === 'job' ? 300 : 120);
  }
  return fields;
}

export function checkWebhookSecret(given: string | undefined): void {
  const secret = env().LEAD_WEBHOOK_SECRET;
  if (!secret || !given || !safeEqual(given, secret)) throw errors.notFound('This page');
}

export async function intakeLead(siteDomain: string, body: unknown): Promise<LeadDoc> {
  const site = await Site.findOne({ domain: siteDomain.toLowerCase().replace(/^www\./, '') }).lean();
  if (!site) throw errors.validation([{ field: 'site', message: 'Unknown site.' }]);
  const fields = readFormFields(body);
  if (!fields.name && !fields.phone && !fields.email)
    throw errors.validation([{ field: 'name', message: 'The form sent no name, phone or email.' }]);
  const pipeline = await pipelineDoc(site.departmentId);
  const firstOpen = pipeline.stages.find((stage) => stage.outcome === 'open')?.key ?? 'new';
  const settings = await getSettings();
  const email = fields.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(fields.email) ? fields.email : null;
  const lead = await Lead.create({
    departmentId: site.departmentId,
    siteId: site._id,
    receivedDay: toLocalDay(new Date(), settings.defaultTimeZone),
    customer: {
      name: fields.name ?? fields.phone ?? fields.email ?? 'Website visitor',
      phone: fields.phone ?? null,
      email,
    },
    area: fields.area ?? null,
    job: fields.job ?? null,
    stageKey: firstOpen,
    ownerId: site.ownerId ?? null,
    source: 'webhook',
  });
  logger.info({ leadId: lead._id.toString(), site: site.domain }, 'lead received from website');
  const recipients = site.ownerId
    ? [site.ownerId]
    : (
        await User.find(
          { status: 'active', role: 'lead', departmentId: site.departmentId },
          { _id: 1 },
        ).lean()
      ).map((user) => user._id);
  await notify({
    userIds: recipients,
    type: 'lead_follow_up',
    title: `New lead from ${site.domain}`,
    body: lead.customer.name,
    link: '/leads',
  });
  return lead.toObject();
}

/** LEAD-05: remind owners of follow-ups due today and leads untouched for 3 days. Once a day each. */
export async function remindLeadFollowUps(): Promise<number> {
  const settings = await getSettings();
  const today = toLocalDay(new Date(), settings.defaultTimeZone);
  const staleSince = new Date(Date.now() - 3 * 24 * 3_600_000);
  const leads = await Lead.find({
    deletedAt: null,
    ownerId: { $ne: null },
    $or: [{ followUpDay: { $lte: today } }, { lastTouchedAt: { $lt: staleSince } }],
  }).lean();
  let sent = 0;
  for (const lead of leads) {
    const pipeline = await pipelineDoc(lead.departmentId);
    if (pipeline.stages.find((stage) => stage.key === lead.stageKey)?.outcome !== 'open' || !lead.ownerId)
      continue;
    const due = lead.followUpDay !== null && lead.followUpDay <= today;
    sent += await notify({
      userIds: [lead.ownerId],
      type: 'lead_follow_up',
      title: due ? `Follow up with ${lead.customer.name}` : `${lead.customer.name} has waited 3 days`,
      body: lead.job ?? '',
      link: '/leads',
      dedupeKey: `lead-follow-up:${lead._id.toString()}:${today}`,
    });
  }
  return sent;
}
