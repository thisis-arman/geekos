/**
 * Scheduled jobs (docs/03-data-flows.md#scheduled-jobs-and-backups). Modules register a job by
 * name; POST /api/v1/jobs/tick runs them all. Each job takes a lock first, so overlapping
 * ticks never run it twice, and each must be safe to repeat.
 */
import { logger } from '../../lib/logger';
import { JobLock } from './jobLock.model';

type Job = () => Promise<Record<string, unknown>>;
const jobs = new Map<string, Job>();
const LOCK_MS = 5 * 60_000;

export function registerJob(name: string, job: Job): void {
  jobs.set(name, job);
}

/** Takes the lock if nobody holds it; false when another instance is running the job. */
async function acquire(name: string): Promise<boolean> {
  const now = new Date();
  try {
    const lock = await JobLock.findOneAndUpdate(
      { _id: name, lockedUntil: { $lte: now } },
      { $set: { lockedUntil: new Date(now.getTime() + LOCK_MS) } },
      { upsert: true, new: true },
    );
    return lock != null;
  } catch {
    return false; // the upsert lost a race with another instance: it holds the lock
  }
}

export async function runJobs(only?: string[]): Promise<Record<string, unknown>> {
  const results: Record<string, unknown> = {};
  for (const [name, job] of jobs) {
    if (only && !only.includes(name)) continue;
    if (!(await acquire(name))) {
      results[name] = 'skipped: already running';
      continue;
    }
    try {
      results[name] = await job();
    } catch (error) {
      logger.error({ err: error, job: name }, 'scheduled job failed');
      results[name] = 'failed';
    } finally {
      await JobLock.updateOne({ _id: name }, { $set: { lockedUntil: new Date(0), lastRunAt: new Date() } });
    }
  }
  return results;
}
