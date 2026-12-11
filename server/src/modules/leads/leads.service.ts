/**
 * Leads (LEAD-01–06). Everyone in a department works its leads; Owner and Admins see all.
 * Leads and the Owner/Admin can delete leads and change stages; customer details stay out of
 * CSV exports unless the person exporting is Owner or Admin (personal data).
 */
import {
  addDays,
  addMonths,
  monthOf,
  toLocalDay,
  type LeadFilter,
  type LeadInput,
  type LeadMonthView,
  type LeadView,
  type ListLeadsQuery,
  type LocalDay,
  type PipelineView,
  type UpdateLeadInput,
} from '@geekos/shared';
import { type Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { oid, sameId } from '../../lib/ids';
import { escapeRegex } from '../../lib/text';
import { type Actor } from '../../types/actor';
import { recordActivity } from '../activity/activity.service';
import { Department, getSettings, Site } from '../org';
import { isOwnerOrAdmin } from '../people/people.policy';
import { DEFAULT_STAGES, Lead, type LeadDoc, LeadPipeline, type PipelineDoc } from './leads.models';

const STALE_MS = 3 * 24 * 3_600_000;

function canSeeDepartment(actor: Actor, departmentId: Types.ObjectId | string): boolean {
  return isOwnerOrAdmin(actor) || (actor.departmentId !== null && sameId(departmentId, actor.departmentId));
}

function canManageDepartment(actor: Actor, departmentId: Types.ObjectId | string): boolean {
  return isOwnerOrAdmin(actor) || (actor.role === 'lead' && canSeeDepartment(actor, departmentId));
}

export async function pipelineDoc(departmentId: Types.ObjectId): Promise<PipelineDoc> {
  const existing = await LeadPipeline.findOne({ departmentId }).lean();
  if (existing) return existing;
  return (await LeadPipeline.findOneAndUpdate(
    { departmentId },
    { $setOnInsert: { stages: DEFAULT_STAGES.map((stage, order) => ({ ...stage, order })) } },
    { upsert: true, new: true },
  ).lean()) as PipelineDoc;
}

export async function getPipeline(actor: Actor, departmentId: string): Promise<PipelineView> {
  if (!canSeeDepartment(actor, departmentId)) throw errors.notFound('This pipeline');
  if (!(await Department.exists({ _id: oid(departmentId) }))) throw errors.notFound('This department');
  const pipeline = await pipelineDoc(oid(departmentId));
  return {
    departmentId,
    stages: pipeline.stages.map(({ key, label, outcome }) => ({ key, label, outcome })),
    canEdit: canManageDepartment(actor, departmentId),
  };
}

export async function savePipeline(
  actor: Actor,
  departmentId: string,
  stages: PipelineView['stages'],
): Promise<PipelineView> {
  if (!canSeeDepartment(actor, departmentId)) throw errors.notFound('This pipeline');
  if (!canManageDepartment(actor, departmentId))
    throw errors.forbidden('Only the Lead, Admins and the Owner change stages.');
  const current = await pipelineDoc(oid(departmentId));
  const removed = current.stages
    .filter((stage) => !stages.some((next) => next.key === stage.key))
    .map((stage) => stage.key);
  if (
    removed.length &&
    (await Lead.exists({ departmentId: oid(departmentId), stageKey: { $in: removed }, deletedAt: null }))
  )
    throw errors.conflict('Move the leads out of a stage before removing it.');
  await LeadPipeline.updateOne(
    { departmentId: oid(departmentId) },
    { $set: { stages: stages.map((stage, order) => ({ ...stage, order })) } },
  );
  await recordActivity({
    actorId: actor._id,
    action: 'lead_pipeline.updated',
    entityType: 'leadPipeline',
    entityId: current._id,
    departmentId: oid(departmentId),
    summary: 'Changed the lead stages',
  });
  return getPipeline(actor, departmentId);
}

export function toLeadView(lead: LeadDoc, pipeline: PipelineDoc, today: LocalDay): LeadView {
  const outcome = pipeline.stages.find((stage) => stage.key === lead.stageKey)?.outcome ?? 'open';
  return {
    id: lead._id.toString(),
    departmentId: lead.departmentId.toString(),
    siteId: lead.siteId?.toString() ?? null,
    receivedDay: lead.receivedDay,
    customer: lead.customer,
    area: lead.area,
    job: lead.job,
    value: lead.value,
    partner: lead.partner,
    stageKey: lead.stageKey,
    outcome,
    ownerId: lead.ownerId?.toString() ?? null,
    followUpDay: lead.followUpDay,
    lastTouchedAt: lead.lastTouchedAt.toISOString(),
    source: lead.source,
    note: lead.note,
    stale: outcome === 'open' && Date.now() - lead.lastTouchedAt.getTime() > STALE_MS,
    followUpDue: outcome === 'open' && lead.followUpDay !== null && lead.followUpDay <= today,
  };
}

async function today(): Promise<LocalDay> {
  return toLocalDay(new Date(), (await getSettings()).defaultTimeZone);
}

function monthBounds(month: string): { first: LocalDay; last: LocalDay } {
  const first = `${month}-01` as LocalDay;
  return { first, last: addDays(`${addMonths(month, 1)}-01` as LocalDay, -1) };
}

async function departmentsInScope(actor: Actor, departmentId?: string): Promise<Types.ObjectId[]> {
  if (departmentId) {
    if (!canSeeDepartment(actor, departmentId)) throw errors.notFound('This department');
    return [oid(departmentId)];
  }
  if (isOwnerOrAdmin(actor)) return (await Department.find({}, { _id: 1 }).lean()).map((row) => row._id);
  if (!actor.departmentId) return [];
  return [oid(actor.departmentId)];
}

function stageKeysFor(pipelines: PipelineDoc[], outcome: 'open' | 'won' | 'lost'): string[] {
  return [
    ...new Set(
      pipelines.flatMap((pipeline) =>
        pipeline.stages.filter((stage) => stage.outcome === outcome).map((stage) => stage.key),
      ),
    ),
  ];
}

/** Leads matching a filter; stage outcomes come from each department's own pipeline. */
async function findLeads(actor: Actor, query: ListLeadsQuery) {
  const departments = await departmentsInScope(actor, query.departmentId);
  const pipelines = await Promise.all(departments.map((id) => pipelineDoc(id)));
  const now = await today();
  const month = query.month ?? monthOf(now);
  const filters: Record<LeadFilter, Record<string, unknown>> = {
    month: { receivedDay: { $gte: monthBounds(month).first, $lte: monthBounds(month).last } },
    open: { stageKey: { $in: stageKeysFor(pipelines, 'open') } },
    won: { stageKey: { $in: stageKeysFor(pipelines, 'won') } },
    lost: { stageKey: { $in: stageKeysFor(pipelines, 'lost') } },
    all: {},
  };
  const search = query.q
    ? {
        $or: ['customer.name', 'customer.phone', 'area', 'job', 'partner'].map((field) => ({
          [field]: { $regex: escapeRegex(query.q ?? ''), $options: 'i' },
        })),
      }
    : {};
  const leads = await Lead.find({
    deletedAt: null,
    departmentId: { $in: departments },
    ...filters[query.filter],
    ...search,
  })
    .sort({ receivedDay: -1, createdAt: -1 })
    .limit(1000)
    .lean();
  return { leads, pipelines, now };
}

export async function listLeads(actor: Actor, query: ListLeadsQuery): Promise<LeadView[]> {
  const { leads, pipelines, now } = await findLeads(actor, query);
  const byDept = new Map(pipelines.map((pipeline) => [pipeline.departmentId.toString(), pipeline]));
  return leads.map((lead) => toLeadView(lead, byDept.get(lead.departmentId.toString()) as PipelineDoc, now));
}

async function checkStage(departmentId: Types.ObjectId, stageKey: string): Promise<PipelineDoc> {
  const pipeline = await pipelineDoc(departmentId);
  if (!pipeline.stages.some((stage) => stage.key === stageKey))
    throw errors.validation([{ field: 'stageKey', message: 'Pick a stage from this pipeline.' }]);
  return pipeline;
}

async function checkSite(departmentId: Types.ObjectId, siteId: string | null | undefined): Promise<void> {
  if (siteId && !(await Site.exists({ _id: oid(siteId), departmentId })))
    throw errors.validation([{ field: 'siteId', message: 'Pick a site of this department.' }]);
}

export async function createLead(actor: Actor, input: LeadInput): Promise<LeadView> {
  const departmentId = oid(input.departmentId);
  if (!canSeeDepartment(actor, departmentId)) throw errors.notFound('This department');
  const pipeline = await checkStage(departmentId, input.stageKey);
  await checkSite(departmentId, input.siteId);
  const lead = await Lead.create({
    ...input,
    departmentId,
    siteId: input.siteId ? oid(input.siteId) : null,
    ownerId: input.ownerId ? oid(input.ownerId) : actor._id,
    source: 'manual',
  });
  await recordActivity({
    actorId: actor._id,
    action: 'lead.created',
    entityType: 'lead',
    entityId: lead._id,
    departmentId,
    summary: `Added lead ${lead.customer.name}`,
  });
  return toLeadView(lead.toObject(), pipeline, await today());
}

async function leadFor(actor: Actor, id: string): Promise<LeadDoc> {
  const lead = await Lead.findOne({ _id: oid(id), deletedAt: null }).lean();
  if (!lead || !canSeeDepartment(actor, lead.departmentId)) throw errors.notFound('This lead');
  return lead;
}

export async function updateLead(actor: Actor, id: string, input: UpdateLeadInput): Promise<LeadView> {
  const lead = await leadFor(actor, id);
  const mine = lead.ownerId === null || sameId(lead.ownerId, actor._id);
  if (!canManageDepartment(actor, lead.departmentId) && !mine)
    throw errors.forbidden('This lead belongs to someone else.');
  const pipeline = input.stageKey
    ? await checkStage(lead.departmentId, input.stageKey)
    : await pipelineDoc(lead.departmentId);
  await checkSite(lead.departmentId, input.siteId);
  const set: Record<string, unknown> = { ...input, lastTouchedAt: new Date() };
  if (input.siteId !== undefined) set.siteId = input.siteId ? oid(input.siteId) : null;
  if (input.ownerId !== undefined) set.ownerId = input.ownerId ? oid(input.ownerId) : null;
  const updated = (await Lead.findByIdAndUpdate(lead._id, { $set: set }, { new: true }).lean()) as LeadDoc;
  await recordActivity({
    actorId: actor._id,
    action: input.stageKey && input.stageKey !== lead.stageKey ? 'lead.stage_changed' : 'lead.updated',
    entityType: 'lead',
    entityId: lead._id,
    departmentId: lead.departmentId,
    summary: `Updated lead ${updated.customer.name}`,
    before: { stageKey: lead.stageKey },
    after: { stageKey: updated.stageKey },
  });
  return toLeadView(updated, pipeline, await today());
}

export async function deleteLead(actor: Actor, id: string): Promise<void> {
  const lead = await leadFor(actor, id);
  if (!canManageDepartment(actor, lead.departmentId))
    throw errors.forbidden('Only the Lead, Admins and the Owner delete leads.');
  await Lead.updateOne({ _id: lead._id }, { $set: { deletedAt: new Date() } });
  await recordActivity({
    actorId: actor._id,
    action: 'lead.deleted',
    entityType: 'lead',
    entityId: lead._id,
    departmentId: lead.departmentId,
    summary: `Deleted lead ${lead.customer.name}`,
  });
}

/** LEAD-03 */
export async function leadMonth(
  actor: Actor,
  departmentId: string | undefined,
  month: string | undefined,
): Promise<LeadMonthView> {
  const now = await today();
  const period = month ?? monthOf(now);
  const [current, previous] = await Promise.all([
    findLeads(actor, { departmentId, filter: 'month', month: period }),
    findLeads(actor, { departmentId, filter: 'month', month: addMonths(period, -1) }),
  ]);
  const byDept = new Map(current.pipelines.map((pipeline) => [pipeline.departmentId.toString(), pipeline]));
  const views = current.leads.map((lead) =>
    toLeadView(lead, byDept.get(lead.departmentId.toString()) as PipelineDoc, now),
  );
  const won = views.filter((lead) => lead.outcome === 'won');
  const closed = views.filter((lead) => lead.outcome !== 'open').length;
  const wonValue = new Map<string, number>();
  for (const lead of won)
    if (lead.value)
      wonValue.set(lead.value.currency, (wonValue.get(lead.value.currency) ?? 0) + lead.value.amount);
  // Stage bar: one pipeline's stages when filtered to a department, else stages merged by key.
  const stages = new Map<
    string,
    { key: string; label: string; outcome: LeadView['outcome']; count: number }
  >();
  for (const pipeline of current.pipelines)
    for (const stage of pipeline.stages)
      if (!stages.has(stage.key))
        stages.set(stage.key, { key: stage.key, label: stage.label, outcome: stage.outcome, count: 0 });
  for (const lead of views) {
    const row = stages.get(lead.stageKey);
    if (row) row.count += 1;
  }
  const bySite = new Map<string | null, number>();
  for (const lead of views) bySite.set(lead.siteId, (bySite.get(lead.siteId) ?? 0) + 1);
  return {
    month: period,
    newLeads: views.length,
    newLastMonth: previous.leads.length,
    partnerPct: views.length
      ? Math.round((views.filter((lead) => lead.partner).length / views.length) * 100)
      : null,
    won: won.length,
    wonValue: [...wonValue.entries()].map(([currency, amount]) => ({
      currency: currency as 'AED' | 'BDT',
      amount,
    })),
    winRate: closed ? Math.round((won.length / closed) * 100) : null,
    byStage: [...stages.values()],
    bySite: [...bySite.entries()]
      .map(([siteId, count]) => ({ siteId, count }))
      .sort((a, b) => b.count - a.count),
  };
}

const csvCell = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** LEAD-04: CSV of the current filter. Customer contact details for Owner and Admins only. */
export async function leadsCsv(
  actor: Actor,
  query: ListLeadsQuery,
): Promise<{ filename: string; body: string }> {
  const leads = await listLeads(actor, query);
  const [departments, sites] = await Promise.all([
    Department.find({}, { name: 1 }).lean(),
    Site.find({}, { domain: 1 }).lean(),
  ]);
  const deptName = new Map(departments.map((row) => [row._id.toString(), row.name]));
  const siteName = new Map(sites.map((row) => [row._id.toString(), row.domain]));
  const personal = isOwnerOrAdmin(actor);
  const header = [
    'Received',
    'Department',
    'Site',
    'Customer',
    ...(personal ? ['Phone', 'Email'] : []),
    'Area',
    'Job',
    'Value',
    'Currency',
    'Partner',
    'Stage',
    'Follow-up',
    'Source',
  ];
  const lines = [header.join(',')];
  for (const lead of leads) {
    lines.push(
      [
        lead.receivedDay,
        deptName.get(lead.departmentId),
        lead.siteId ? siteName.get(lead.siteId) : '',
        personal ? lead.customer.name : lead.customer.name.split(/\s+/)[0],
        ...(personal ? [lead.customer.phone, lead.customer.email] : []),
        lead.area,
        lead.job,
        lead.value?.amount,
        lead.value?.currency,
        lead.partner,
        lead.stageKey,
        lead.followUpDay,
        lead.source,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  const body = `${String.fromCharCode(0xfeff)}${lines.join('\r\n')}\r\n`;
  return { filename: `geekos-leads-${query.filter}.csv`, body };
}
