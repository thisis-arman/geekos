/**
 * GET /api/v1/health: is the API up, and can it reach the database?
 * Used by uptime monitors and by the deploy check. It reveals nothing private.
 */
import { type HealthReport } from '@geekos/shared';
import { Router } from 'express';
import { isDatabaseConnected } from '../../config/db';

export function healthRouter(version: string): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    const connected = isDatabaseConnected();
    const report: HealthReport = {
      status: connected ? 'ok' : 'degraded',
      version,
      database: connected ? 'connected' : 'disconnected',
      time: new Date().toISOString(),
    };
    res.status(connected ? 200 : 503).json(report);
  });
  return router;
}
