/**
 * Writes and reads the audit log. Services call `recordActivity` for every change, passing
 * the transaction session when there is one so the log entry commits with the change.
 */
import { type ClientSession, type Types } from 'mongoose';
import { Activity } from './activity.model';

export interface ActivityInput {
  actorId: string | Types.ObjectId | null;
  action: string;
  entityType: string;
  entityId: Types.ObjectId;
  departmentId?: Types.ObjectId | null;
  summary: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

/** Keeps only the fields that changed, so the log shows exactly what happened. */
export function diff(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { before: Record<string, unknown>; after: Record<string, unknown> } {
  const changedBefore: Record<string, unknown> = {};
  const changedAfter: Record<string, unknown> = {};
  for (const key of Object.keys(after)) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      changedBefore[key] = before[key] ?? null;
      changedAfter[key] = after[key] ?? null;
    }
  }
  return { before: changedBefore, after: changedAfter };
}

export async function recordActivity(input: ActivityInput, session?: ClientSession): Promise<void> {
  await Activity.create(
    [
      {
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        departmentId: input.departmentId ?? null,
        summary: input.summary,
        before: input.before ?? null,
        after: input.after ?? null,
      },
    ],
    session ? { session } : {},
  );
}
