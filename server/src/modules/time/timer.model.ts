/**
 * `timers`: the running timer of each person (TIME-01, TIME-02). The unique index on `userId`
 * makes a second running timer impossible, whatever the browser does.
 */
import { model, Schema, type Types } from 'mongoose';

export interface TimerDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  taskId: Types.ObjectId;
  subtaskId: Types.ObjectId | null;
  startedAt: Date;
  lastActivityAt: Date;
  startRequestId: string;
}

const timerSchema = new Schema<TimerDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    subtaskId: { type: Schema.Types.ObjectId, default: null },
    startedAt: { type: Date, required: true },
    lastActivityAt: { type: Date, required: true },
    startRequestId: { type: String, required: true },
  },
  { versionKey: false },
);
timerSchema.index({ userId: 1 }, { unique: true });
timerSchema.index({ taskId: 1 });

export const Timer = model<TimerDoc>('Timer', timerSchema);
