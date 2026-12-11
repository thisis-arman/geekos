/** POST /api/v1/jobs/tick: called by the scheduler with the X-Job-Secret header. */
import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { env } from '../../config/env';
import { errors } from '../../lib/errors';
import { runJobs } from './jobs.service';

function secretMatches(given: string | undefined, expected: string | undefined): boolean {
  if (!given || !expected || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

export function jobsRouter(): Router {
  const router = Router();
  router.post('/tick', async (req, res) => {
    if (!secretMatches(req.get('X-Job-Secret'), env().JOB_SECRET)) throw errors.unauthenticated();
    res.json({ ran: await runJobs() });
  });
  return router;
}
