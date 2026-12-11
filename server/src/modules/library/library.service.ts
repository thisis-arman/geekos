/**
 * Library (SOP-01–03, TPL-01–03, NOTE-01–02). Owner, Admin and Leads write SOPs and templates;
 * everyone can read and use them. Notes are shared with the team; authors edit their own.
 */
import {
  firstRunOnOrAfter,
  nextRunAfter,
  toLocalDay,
  type LocalDay,
  type NoteInput,
  type SopInput,
  type SopView,
  type TemplateInput,
  type TemplateView,
  type UseSopInput,
} from '@geekos/shared';
import { type QueryFilter, Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { oid, sameId } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { recordActivity } from '../activity/activity.service';
import { getSettings } from '../org';
import { isOwnerOrAdmin } from '../people/people.policy';
import { User } from '../people/user.model';
import { createTask, type TaskDoc } from '../tasks';
import {
  Note,
  type NoteDoc,
  Sop,
  type SopDoc,
  SopVersion,
  TaskTemplate,
  type TemplateDoc,
} from './library.models';

// ── Permissions ─────────────────────────────────────────────────────────────

export const canWriteLibrary = (actor: Actor) => isOwnerOrAdmin(actor) || actor.role === 'lead';
const canDeleteSop = (actor: Actor) => isOwnerOrAdmin(actor);
const canEditNote = (actor: Actor, note: Pick<NoteDoc, 'authorId'>) =>
  sameId(note.authorId, actor._id) || isOwnerOrAdmin(actor);

function requireWriter(actor: Actor): void {
  if (!canWriteLibrary(actor))
    throw errors.forbidden('Only Leads, Admins and the Owner can change the library.');
}

// ── SOPs ────────────────────────────────────────────────────────────────────

/** Drafts are visible to writers only; everyone sees live SOPs. */
function sopFilter(actor: Actor): QueryFilter<SopDoc> {
  return canWriteLibrary(actor) ? { deletedAt: null } : { deletedAt: null, status: 'live' };
}

/** The list leaves out the body; open one SOP to read it. */
export async function listSops(actor: Actor): Promise<Omit<SopDoc, 'body'>[]> {
  return Sop.find(sopFilter(actor), { body: 0 }).sort({ category: 1, title: 1 }).limit(500).lean();
}

async function visibleSop(actor: Actor, id: string): Promise<SopDoc> {
  const sop = await Sop.findOne({ ...sopFilter(actor), _id: oid(id) }).lean();
  if (!sop) throw errors.notFound('This SOP');
  return sop;
}

export async function getSop(actor: Actor, id: string): Promise<SopView> {
  const sop = await visibleSop(actor, id);
  const versions = await SopVersion.find({ sopId: sop._id }, { version: 1, editedById: 1, createdAt: 1 })
    .sort({ version: -1 })
    .lean();
  return {
    ...toSopSummary(sop),
    body: sop.body,
    steps: sop.steps,
    canEdit: canWriteLibrary(actor),
    canDelete: canDeleteSop(actor),
    versions: versions.map((row) => ({
      version: row.version,
      editedById: row.editedById.toString(),
      createdAt: row.createdAt.toISOString(),
    })),
  };
}

export function toSopSummary(sop: Omit<SopDoc, 'body'>) {
  return {
    id: sop._id.toString(),
    title: sop.title,
    category: sop.category,
    version: sop.version,
    ownerId: sop.ownerId.toString(),
    departmentId: sop.departmentId?.toString() ?? null,
    status: sop.status,
    summary: sop.summary,
    stepCount: sop.steps.length,
    usedCount: sop.usedCount,
    updatedAt: sop.updatedAt.toISOString(),
  };
}

const normalSteps = (steps: SopInput['steps']) =>
  (steps ?? []).map((step) => ({
    title: step.title,
    required: step.required ?? false,
    estimateMinutes: step.estimateMinutes ?? null,
  }));

export async function createSop(actor: Actor, input: SopInput): Promise<SopDoc> {
  requireWriter(actor);
  const sop = await Sop.create({
    ...input,
    steps: normalSteps(input.steps),
    departmentId: input.departmentId ? oid(input.departmentId) : null,
    ownerId: actor._id,
  });
  await recordActivity({
    actorId: actor._id,
    action: 'sop.created',
    entityType: 'sop',
    entityId: sop._id,
    summary: `${actor.name} wrote the SOP "${sop.title}"`,
  });
  return sop.toObject();
}

/** SOP-03: saving a live SOP first keeps the old content as a version. */
export async function updateSop(actor: Actor, id: string, input: SopInput): Promise<SopDoc> {
  requireWriter(actor);
  const sop = await visibleSop(actor, id);
  const changed =
    sop.title !== input.title ||
    sop.body !== (input.body ?? '') ||
    JSON.stringify(sop.steps) !== JSON.stringify(normalSteps(input.steps));
  const keepVersion = sop.status === 'live' && changed;
  if (keepVersion) {
    await SopVersion.create({
      sopId: sop._id,
      version: sop.version,
      title: sop.title,
      body: sop.body,
      steps: sop.steps,
      editedById: actor._id,
    });
  }
  const updated = await Sop.findByIdAndUpdate(
    sop._id,
    {
      $set: {
        ...input,
        steps: normalSteps(input.steps),
        departmentId: input.departmentId ? oid(input.departmentId) : null,
      },
      ...(keepVersion ? { $inc: { version: 1 } } : {}),
    },
    { new: true },
  ).lean();
  if (!updated) throw errors.notFound('This SOP');
  await recordActivity({
    actorId: actor._id,
    action: 'sop.updated',
    entityType: 'sop',
    entityId: sop._id,
    summary: `${actor.name} edited the SOP "${updated.title}"`,
    before: { version: sop.version },
    after: { version: updated.version },
  });
  return updated;
}

export async function sopVersion(actor: Actor, id: string, version: number) {
  const sop = await visibleSop(actor, id);
  const row = await SopVersion.findOne({ sopId: sop._id, version }).lean();
  if (!row) throw errors.notFound('This version');
  return {
    version: row.version,
    title: row.title,
    body: row.body,
    steps: row.steps,
    editedById: row.editedById.toString(),
    createdAt: row.createdAt.toISOString(),
  };
}

export async function deleteSop(actor: Actor, id: string): Promise<void> {
  if (!canDeleteSop(actor)) throw errors.forbidden('Only Admins and the Owner can delete SOPs.');
  const sop = await visibleSop(actor, id);
  await Sop.updateOne({ _id: sop._id }, { $set: { deletedAt: new Date() } });
  await recordActivity({
    actorId: actor._id,
    action: 'sop.deleted',
    entityType: 'sop',
    entityId: sop._id,
    summary: `${actor.name} deleted the SOP "${sop.title}"`,
  });
}

/** SOP-02: a task whose subtasks are the SOP's steps. */
export async function useSop(actor: Actor, id: string, input: UseSopInput): Promise<TaskDoc> {
  const sop = await visibleSop(actor, id);
  const task = await createTask(actor, {
    title: sop.title,
    description: sop.summary || null,
    departmentId: input.departmentId,
    siteId: input.siteId ?? null,
    ownerId: input.ownerId ?? actor.id,
    dueDay: input.dueDay ?? null,
    estimateMinutes: sop.steps.reduce((sum, step) => sum + (step.estimateMinutes ?? 0), 0) || null,
    subtasks: sop.steps.map((step) => ({
      title: step.title,
      required: step.required,
      estimateMinutes: step.estimateMinutes,
    })),
    sopId: sop._id.toString(),
  });
  await Sop.updateOne({ _id: sop._id }, { $inc: { usedCount: 1 } });
  return task;
}

// ── Templates and recurring tasks ───────────────────────────────────────────

export function toTemplateView(actor: Actor, template: TemplateDoc): TemplateView {
  return {
    id: template._id.toString(),
    title: template.title,
    sopId: template.sopId?.toString() ?? null,
    steps: template.steps,
    departmentId: template.departmentId.toString(),
    siteId: template.siteId?.toString() ?? null,
    ownerId: template.ownerId.toString(),
    reviewerId: template.reviewerId?.toString() ?? null,
    priority: template.priority,
    estimateMinutes: template.estimateMinutes,
    recurrence: {
      kind: template.recurrence.kind,
      ...(template.recurrence.weekday !== undefined ? { weekday: template.recurrence.weekday } : {}),
      ...(template.recurrence.monthDay !== undefined ? { monthDay: template.recurrence.monthDay } : {}),
    },
    nextRunDay: template.nextRunDay,
    active: template.active,
    canEdit: canWriteLibrary(actor),
  };
}

export async function listTemplates(): Promise<TemplateDoc[]> {
  return TaskTemplate.find({ deletedAt: null }).sort({ title: 1 }).limit(500).lean();
}

async function liveTemplate(id: string): Promise<TemplateDoc> {
  const template = await TaskTemplate.findOne({ _id: oid(id), deletedAt: null }).lean();
  if (!template) throw errors.notFound('This template');
  return template;
}

function templateFields(input: TemplateInput) {
  return {
    ...input,
    steps: normalSteps(input.steps),
    sopId: input.sopId ? oid(input.sopId) : null,
    departmentId: oid(input.departmentId),
    siteId: input.siteId ? oid(input.siteId) : null,
    ownerId: oid(input.ownerId),
    reviewerId: input.reviewerId ? oid(input.reviewerId) : null,
  };
}

export async function saveTemplate(
  actor: Actor,
  id: string | null,
  input: TemplateInput,
): Promise<TemplateDoc> {
  requireWriter(actor);
  const settings = await getSettings();
  const today = toLocalDay(new Date(), settings.defaultTimeZone);
  const recurrence = input.recurrence ?? { kind: 'none' as const };
  const nextRunDay = firstRunOnOrAfter(recurrence, today, settings.weekendDays);
  const fields = { ...templateFields(input), recurrence, nextRunDay };
  if (!id) {
    const created = await TaskTemplate.create({ ...fields, createdById: actor._id });
    return created.toObject();
  }
  const existing = await liveTemplate(id);
  const updated = await TaskTemplate.findByIdAndUpdate(existing._id, { $set: fields }, { new: true }).lean();
  if (!updated) throw errors.notFound('This template');
  return updated;
}

export async function deleteTemplate(actor: Actor, id: string): Promise<void> {
  requireWriter(actor);
  const template = await liveTemplate(id);
  await TaskTemplate.updateOne({ _id: template._id }, { $set: { deletedAt: new Date(), active: false } });
}

/** The steps a template's tasks get: the linked SOP's current steps, or its own. */
async function stepsOf(template: TemplateDoc) {
  if (!template.sopId) return template.steps;
  const sop = await Sop.findOne({ _id: template.sopId, deletedAt: null }, { steps: 1 }).lean();
  return sop?.steps ?? template.steps;
}

/** Recurring tasks are created by the person who made the template, so permissions still apply. */
async function creatorActor(template: TemplateDoc): Promise<Actor | null> {
  const user = await User.findOne({ _id: template.createdById, status: 'active' }).lean();
  if (!user) return null;
  return {
    id: user._id.toString(),
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId?.toString() ?? null,
    timeZone: user.timeZone,
    sessionId: new Types.ObjectId(),
  };
}

async function taskFromTemplate(
  actor: Actor,
  template: TemplateDoc,
  runDay: LocalDay | null,
): Promise<TaskDoc> {
  const steps = await stepsOf(template);
  return createTask(actor, {
    title: template.title,
    departmentId: template.departmentId.toString(),
    siteId: template.siteId?.toString() ?? null,
    ownerId: template.ownerId.toString(),
    reviewerId: template.reviewerId?.toString() ?? null,
    priority: template.priority,
    estimateMinutes: template.estimateMinutes,
    startDay: runDay,
    dueDay: runDay,
    subtasks: steps.map((step) => ({
      title: step.title,
      required: step.required,
      estimateMinutes: step.estimateMinutes,
    })),
    sopId: template.sopId?.toString() ?? null,
    ...(runDay ? { templateId: template._id, templateRunDay: runDay } : { templateId: template._id }),
  });
}

/** TPL-03: "Create now" makes one task straight away, outside the schedule. */
export async function createFromTemplate(actor: Actor, id: string): Promise<TaskDoc> {
  const template = await liveTemplate(id);
  return taskFromTemplate(actor, template, null);
}

const isDuplicate = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;

/**
 * TPL-02: creates every due run of every active template, up to today, exactly once. The unique
 * index on (templateId, templateRunDay) makes a second creation fail, so racing callers are safe.
 */
export async function materialiseDueTemplates(now = new Date()): Promise<number> {
  const settings = await getSettings();
  const today = toLocalDay(now, settings.defaultTimeZone);
  let created = 0;
  for (const template of await TaskTemplate.find({
    active: true,
    deletedAt: null,
    nextRunDay: { $ne: null, $lte: today },
  }).lean()) {
    const actor = await creatorActor(template);
    if (!actor) {
      logger.warn({ templateId: template._id.toString() }, 'template creator is inactive; skipped');
      continue;
    }
    let runDay: LocalDay | null = template.nextRunDay;
    for (let step = 0; runDay && runDay <= today && step < 62; step += 1) {
      try {
        await taskFromTemplate(actor, template, runDay);
        created += 1;
      } catch (error) {
        if (!isDuplicate(error)) {
          logger.error({ err: error, templateId: template._id.toString() }, 'recurring task failed');
          break;
        }
      }
      runDay = nextRunAfter(template.recurrence, runDay, settings.weekendDays);
    }
    await TaskTemplate.updateOne(
      { _id: template._id, nextRunDay: template.nextRunDay },
      { $set: { nextRunDay: runDay } },
    );
  }
  return created;
}

// ── Notes ───────────────────────────────────────────────────────────────────

export function toNoteView(actor: Actor, note: NoteDoc) {
  return {
    id: note._id.toString(),
    authorId: note.authorId.toString(),
    kind: note.kind,
    title: note.title,
    body: note.body,
    url: note.url,
    pinned: note.pinned,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    canEdit: canEditNote(actor, note),
  };
}

export async function listNotes(actor: Actor, filter: string): Promise<NoteDoc[]> {
  const query: QueryFilter<NoteDoc> = { deletedAt: null };
  if (filter === 'pinned') query.pinned = true;
  if (filter === 'meeting' || filter === 'idea' || filter === 'link') query.kind = filter;
  if (filter === 'mine') query.authorId = actor._id;
  return Note.find(query).sort({ pinned: -1, updatedAt: -1 }).limit(300).lean();
}

async function liveNote(id: string): Promise<NoteDoc> {
  const note = await Note.findOne({ _id: oid(id), deletedAt: null }).lean();
  if (!note) throw errors.notFound('This note');
  return note;
}

export async function saveNote(actor: Actor, id: string | null, input: NoteInput): Promise<NoteDoc> {
  if (!id) return (await Note.create({ ...input, authorId: actor._id })).toObject();
  const note = await liveNote(id);
  if (!canEditNote(actor, note)) throw errors.forbidden('Only the author can change this note.');
  const updated = await Note.findByIdAndUpdate(note._id, { $set: input }, { new: true }).lean();
  if (!updated) throw errors.notFound('This note');
  return updated;
}

export async function deleteNote(actor: Actor, id: string): Promise<void> {
  const note = await liveNote(id);
  if (!canEditNote(actor, note)) throw errors.forbidden('Only the author can delete this note.');
  await Note.updateOne({ _id: note._id }, { $set: { deletedAt: new Date() } });
}

/** NOTE-02: chosen lines become tasks. */
export async function tasksFromNote(
  actor: Actor,
  id: string,
  input: { lines: string[]; departmentId: string; ownerId: string; dueDay?: LocalDay | null },
): Promise<TaskDoc[]> {
  await liveNote(id);
  const tasks: TaskDoc[] = [];
  for (const line of input.lines) {
    tasks.push(
      await createTask(actor, {
        title: line.replace(/^[-*•\d.)\s[\]]+/, '').trim() || line,
        departmentId: input.departmentId,
        ownerId: input.ownerId,
        dueDay: input.dueDay ?? null,
      }),
    );
  }
  return tasks;
}
