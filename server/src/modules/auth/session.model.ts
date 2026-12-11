/**
 * `sessions`: one per signed-in device (ADR 0002). The cookie holds a random token; only its
 * SHA-256 hash is stored. Expired sessions are removed by MongoDB's TTL monitor.
 */
import { model, Schema, type Types } from 'mongoose';

export interface SessionDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  tokenHash: string;
  /** True between a correct password and the two-step code; such a session can do nothing else. */
  mfaPending: boolean;
  rememberMe: boolean;
  userAgent: string | null;
  lastUsedAt: Date;
  expiresAt: Date;
  createdAt: Date;
}

const sessionSchema = new Schema<SessionDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true },
    mfaPending: { type: Boolean, default: false },
    rememberMe: { type: Boolean, default: false },
    userAgent: { type: String, default: null },
    lastUsedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
sessionSchema.index({ tokenHash: 1 }, { unique: true });
sessionSchema.index({ userId: 1 });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = model<SessionDoc>('Session', sessionSchema);
