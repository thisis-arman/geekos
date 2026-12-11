/**
 * `rateLimits`: request counters shared by every server instance (NFR-13). One document per
 * bucket, e.g. "login:203.0.113.5:kt@adgeek.com"; MongoDB deletes it after `resetAt`.
 */
import { model, Schema } from 'mongoose';

export interface RateLimitDoc {
  _id: string;
  count: number;
  resetAt: Date;
}

const rateLimitSchema = new Schema<RateLimitDoc>(
  {
    _id: { type: String, required: true },
    count: { type: Number, required: true },
    resetAt: { type: Date, required: true },
  },
  { versionKey: false },
);
rateLimitSchema.index({ resetAt: 1 }, { expireAfterSeconds: 0 });

export const RateLimit = model<RateLimitDoc>('RateLimit', rateLimitSchema);
