/** `dayOrders`: a person's own order of their Today list (DAY-09). One row per person and day. */
import { model, Schema, type Types } from 'mongoose';

interface DayOrderDoc {
  userId: Types.ObjectId;
  day: string;
  taskIds: Types.ObjectId[];
  createdAt: Date;
}

const dayOrderSchema = new Schema<DayOrderDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    day: { type: String, required: true },
    taskIds: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
dayOrderSchema.index({ userId: 1, day: 1 }, { unique: true });
// Old orders have no use: they are removed after 60 days.
dayOrderSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 3600 });

export const DayOrder = model<DayOrderDoc>('DayOrder', dayOrderSchema);
