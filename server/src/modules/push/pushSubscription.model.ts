/** `pushSubscriptions` (PLUS-02): one per browser that turned on phone alerts. */
import { model, Schema, type Types } from 'mongoose';

export interface PushSubscriptionDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent: string | null;
}

const pushSubscriptionSchema = new Schema<PushSubscriptionDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    endpoint: { type: String, required: true, unique: true },
    keys: { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
    userAgent: { type: String, default: null },
  },
  { timestamps: true },
);
pushSubscriptionSchema.index({ userId: 1 });

export const PushSubscription = model<PushSubscriptionDoc>('PushSubscription', pushSubscriptionSchema);
