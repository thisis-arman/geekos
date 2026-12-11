/** `holidays` (ORG-04): a day off for everyone (`scope: "all"`) or one holiday group. */
import { model, Schema, type Types } from 'mongoose';

export interface HolidayDoc {
  _id: Types.ObjectId;
  day: string;
  name: string;
  scope: string;
  createdAt: Date;
}

const holidaySchema = new Schema<HolidayDoc>(
  {
    day: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    scope: { type: String, required: true, default: 'all' },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
holidaySchema.index({ day: 1, scope: 1 }, { unique: true });

export const Holiday = model<HolidayDoc>('Holiday', holidaySchema);
