/** `checkins` (CHK-01): one per person per day, editable that day only. */
import { model, Schema, type Types } from 'mongoose';

export interface CheckinDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  day: string;
  doneText: string;
  todayText: string;
  blockers: string;
  submittedAt: Date;
}

const checkinSchema = new Schema<CheckinDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  day: { type: String, required: true },
  doneText: { type: String, default: '' },
  todayText: { type: String, required: true },
  blockers: { type: String, default: '' },
  submittedAt: { type: Date, required: true },
});
checkinSchema.index({ userId: 1, day: 1 }, { unique: true });
checkinSchema.index({ day: 1 });

export const Checkin = model<CheckinDoc>('Checkin', checkinSchema);
