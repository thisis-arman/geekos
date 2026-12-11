/** `jobLocks`: only one server instance runs a given job at a time. */
import { model, Schema } from 'mongoose';

interface JobLockDoc {
  _id: string;
  lockedUntil: Date;
  lastRunAt: Date | null;
}

const jobLockSchema = new Schema<JobLockDoc>(
  { _id: String, lockedUntil: { type: Date, required: true }, lastRunAt: { type: Date, default: null } },
  { versionKey: false },
);
export const JobLock = model<JobLockDoc>('JobLock', jobLockSchema);
