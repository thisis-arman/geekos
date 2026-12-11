/**
 * The recycle bin (DATA-04). Deleting anything sets `deletedAt`; Owners and Admins can bring it
 * back for 30 days, after which the nightly purge removes it for good.
 */
import { type TrashItem, type TrashKind } from '@geekos/shared';
import { type Model, type Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { type Actor } from '../../types/actor';
import { oid } from '../../lib/ids';
import { recordActivity } from '../activity/activity.service';
import { Lead } from '../leads/leads.models';
import { Note, Sop, TaskTemplate } from '../library/library.models';
import { isOwnerOrAdmin } from '../people/people.policy';
import { Comment } from '../tasks/comment.model';
import { Task } from '../tasks/task.model';
import { TimeEntry } from '../time/timeEntry.model';

export const RETENTION_DAYS = 30;
const DAY_MS = 24 * 3600 * 1000;

/** The slice of each model the bin uses; all have `deletedAt`. */
type TrashModel = Model<{ deletedAt: Date | null }>;

interface Deleted {
  _id: Types.ObjectId;
  deletedAt: Date;
  [field: string]: unknown;
}

/** Each kind: its model, the fields needed to name it, and how to name it. */
const KINDS: Record<TrashKind, { model: TrashModel; fields: string; label: (row: Deleted) => string }> = {
  task: {
    model: Task as unknown as TrashModel,
    fields: 'code title',
    label: (row) => `${String(row.code)} ${String(row.title)}`,
  },
  comment: {
    model: Comment as unknown as TrashModel,
    fields: 'body',
    label: (row) => `Comment: ${String(row.body).slice(0, 80)}`,
  },
  time_entry: {
    model: TimeEntry as unknown as TrashModel,
    fields: 'minutes localDay',
    label: (row) => `${String(row.minutes)} min logged on ${String(row.localDay)}`,
  },
  lead: {
    model: Lead as unknown as TrashModel,
    fields: 'customer',
    label: (row) => `Lead: ${(row.customer as { name: string }).name}`,
  },
  sop: {
    model: Sop as unknown as TrashModel,
    fields: 'title',
    label: (row) => `SOP: ${String(row.title)}`,
  },
  template: {
    model: TaskTemplate as unknown as TrashModel,
    fields: 'title',
    label: (row) => `Recurring task: ${String(row.title)}`,
  },
  note: {
    model: Note as unknown as TrashModel,
    fields: 'title',
    label: (row) => `Note: ${String(row.title)}`,
  },
};

function mustManage(actor: Actor): void {
  if (!isOwnerOrAdmin(actor)) throw errors.forbidden('Only the Owner and Admins can open the recycle bin.');
}

/** Everything deleted in the last 30 days, newest first. */
export async function listTrash(actor: Actor): Promise<TrashItem[]> {
  mustManage(actor);
  const since = new Date(Date.now() - RETENTION_DAYS * DAY_MS);
  const groups = await Promise.all(
    (Object.entries(KINDS) as [TrashKind, (typeof KINDS)[TrashKind]][]).map(async ([kind, spec]) => {
      const rows = (await spec.model
        .find({ deletedAt: { $gte: since } }, `${spec.fields} deletedAt`)
        .sort({ deletedAt: -1 })
        .limit(200)
        .lean()) as unknown as Deleted[];
      return rows.map((row) => ({
        kind,
        id: row._id.toString(),
        label: spec.label(row),
        deletedAt: row.deletedAt.toISOString(),
        purgeAt: new Date(row.deletedAt.getTime() + RETENTION_DAYS * DAY_MS).toISOString(),
      }));
    }),
  );
  return groups.flat().sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

/** Brings one item back exactly as it was. */
export async function restoreFromTrash(actor: Actor, kind: TrashKind, id: string): Promise<void> {
  mustManage(actor);
  const spec = KINDS[kind];
  const row = (await spec.model.findOneAndUpdate(
    { _id: oid(id), deletedAt: { $ne: null } },
    { $set: { deletedAt: null } },
    { projection: spec.fields },
  )) as unknown as Deleted | null;
  if (!row) throw errors.notFound('This deleted item');
  await recordActivity({
    actorId: actor._id,
    action: 'restore',
    entityType: kind,
    entityId: row._id,
    summary: `Restored ${spec.label(row)}`,
  });
}

/** Nightly: removes for good what was deleted more than 30 days ago. */
export async function purgeDeleted(now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - RETENTION_DAYS * DAY_MS);
  let removed = 0;
  for (const spec of Object.values(KINDS)) {
    const result = await spec.model.deleteMany({ deletedAt: { $ne: null, $lt: before } });
    removed += result.deletedCount;
  }
  return removed;
}
