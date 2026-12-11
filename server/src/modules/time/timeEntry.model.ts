/** `timeEntries`: logged work (TIME-01–07). Department and site are copied from the task for reports. */
import {
  TIME_ENTRY_SOURCES,
  TIMER_STOP_REASONS,
  type TimeEntrySource,
  type TimerStopReason,
} from '@geekos/shared';
import { model, Schema, type Types } from 'mongoose';

export interface TimeEntryDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  taskId: Types.ObjectId;
  subtaskId: Types.ObjectId | null;
  departmentId: Types.ObjectId;
  siteId: Types.ObjectId | null;
  minutes: number;
  source: TimeEntrySource;
  stopReason: TimerStopReason | null;
  startedAt: Date | null;
  endedAt: Date | null;
  localDay: string;
  note: string | null;
  requestId: string | null;
  lockedAt: Date;
  /** PLUS-04: the system stopped this timer; the person should check the hours. */
  needsCheck: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const timeEntrySchema = new Schema<TimeEntryDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true },
    subtaskId: { type: Schema.Types.ObjectId, default: null },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', default: null },
    minutes: { type: Number, required: true, min: 1 },
    source: { type: String, enum: TIME_ENTRY_SOURCES, required: true },
    stopReason: { type: String, enum: [...TIMER_STOP_REASONS, null], default: null },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    localDay: { type: String, required: true },
    note: { type: String, default: null },
    requestId: { type: String, default: null },
    lockedAt: { type: Date, required: true },
    needsCheck: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
timeEntrySchema.index({ userId: 1, localDay: 1 });
timeEntrySchema.index({ localDay: 1 });
timeEntrySchema.index({ taskId: 1 });
timeEntrySchema.index({ departmentId: 1, localDay: 1 });
timeEntrySchema.index({ siteId: 1, localDay: 1 });
timeEntrySchema.index(
  { userId: 1, requestId: 1 },
  { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } },
);

export const TimeEntry = model<TimeEntryDoc>('TimeEntry', timeEntrySchema);
