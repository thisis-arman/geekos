/** `scorecardMeasures` (GOAL-01) and `oneOnOnes` (ONE-01). */
import { SCORECARD_STATUSES, type ScorecardStatus } from '@geekos/shared';
import { model, Schema, type Types } from 'mongoose';

export interface MeasureDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  period: string;
  name: string;
  target: string;
  actual: string | null;
  unit: string | null;
  status: ScorecardStatus;
  note: string | null;
  order: number;
}
const measureSchema = new Schema<MeasureDoc>({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  period: { type: String, required: true },
  name: { type: String, required: true },
  target: { type: String, required: true },
  actual: { type: String, default: null },
  unit: { type: String, default: null },
  status: { type: String, enum: SCORECARD_STATUSES, default: 'on_track' },
  note: { type: String, default: null },
  order: { type: Number, default: 0 },
});
measureSchema.index({ userId: 1, period: 1 });
export const ScorecardMeasure = model<MeasureDoc>('ScorecardMeasure', measureSchema);

export interface OneOnOneDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  authorId: Types.ObjectId;
  metOnDay: string;
  goingWell: string;
  toWorkOn: string;
  actions: { text: string; taskId: Types.ObjectId | null }[];
  nextOnDay: string | null;
}
const oneOnOneSchema = new Schema<OneOnOneDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    metOnDay: { type: String, required: true },
    goingWell: { type: String, default: '' },
    toWorkOn: { type: String, default: '' },
    actions: [
      {
        _id: false,
        text: { type: String, required: true },
        taskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
      },
    ],
    nextOnDay: { type: String, default: null },
  },
  { timestamps: true },
);
oneOnOneSchema.index({ userId: 1, metOnDay: -1 });
export const OneOnOne = model<OneOnOneDoc>('OneOnOne', oneOnOneSchema);
