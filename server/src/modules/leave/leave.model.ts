/** `leaves` (LEAVE-01–04). */
import { LEAVE_KINDS, LEAVE_STATUSES, type LeaveKind, type LeaveStatus } from '@geekos/shared';
import { model, Schema, type Types } from 'mongoose';

export interface LeaveDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  requestedById: Types.ObjectId;
  startDay: string;
  endDay: string;
  kind: LeaveKind;
  /** Counted at request time without days off and holidays. */
  workingDays: number;
  status: LeaveStatus;
  note: string | null;
  decidedById: Types.ObjectId | null;
  decidedAt: Date | null;
  decisionNote: string | null;
  createdAt: Date;
}

const leaveSchema = new Schema<LeaveDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    requestedById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    startDay: { type: String, required: true },
    endDay: { type: String, required: true },
    kind: { type: String, enum: LEAVE_KINDS, required: true },
    workingDays: { type: Number, required: true },
    status: { type: String, enum: LEAVE_STATUSES, default: 'pending' },
    note: { type: String, default: null },
    decidedById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    decisionNote: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
leaveSchema.index({ userId: 1, startDay: 1 });
leaveSchema.index({ status: 1, startDay: 1 });

export const Leave = model<LeaveDoc>('Leave', leaveSchema);
