/**
 * `activity`: the audit log (DATA-03, NFR-15). Append-only: the model refuses updates and
 * deletes; MongoDB removes entries older than 12 months through the TTL index.
 */
import { model, Schema, type Types } from 'mongoose';

export interface ActivityDoc {
  _id: Types.ObjectId;
  actorId: Types.ObjectId | null;
  action: string;
  entityType: string;
  entityId: Types.ObjectId;
  departmentId: Types.ObjectId | null;
  summary: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  createdAt: Date;
}

const TWELVE_MONTHS_SECONDS = 365 * 24 * 60 * 60;

const activitySchema = new Schema<ActivityDoc>(
  {
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: Schema.Types.ObjectId, required: true },
    departmentId: { type: Schema.Types.ObjectId, default: null },
    summary: { type: String, required: true },
    before: { type: Schema.Types.Mixed, default: null },
    after: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
activitySchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
activitySchema.index({ departmentId: 1, createdAt: -1 });
activitySchema.index({ createdAt: 1 }, { expireAfterSeconds: TWELVE_MONTHS_SECONDS });

function refuseChange(): never {
  throw new Error('The activity log is append-only');
}
for (const operation of [
  'updateOne',
  'updateMany',
  'findOneAndUpdate',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
  'replaceOne',
] as const) {
  activitySchema.pre(operation, refuseChange);
}

export const Activity = model<ActivityDoc>('Activity', activitySchema);
