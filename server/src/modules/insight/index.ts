/** Insight module: Command Center (CMD), reports (REP) and the wall screen (WALL). */
import { clientReportQuerySchema, insightQuerySchema } from '@geekos/shared';
import { Router } from 'express';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import { commandCenter } from './commandCenter.service';
import { clientReport, report, timeEntriesCsv } from './reports.service';

import {
  checkWallToken,
  createWallLink,
  requireWallViewer,
  revokeWallLink,
  wallLinkStatus,
  wallView,
} from './wall.service';

export { setClientNumbersSource } from './reports.service';
export { setWallCustomerServiceSource } from './wall.service';

const schemas = { query: { query: insightQuerySchema }, client: { query: clientReportQuerySchema } };

/** /api/v1/insight */
export function insightRouter(): Router {
  const router = Router();
  router.get('/command-center', validate(schemas.query), async (req, res) => {
    res.json(await commandCenter(actorOf(req), validated(req, schemas.query).query));
  });
  router.get('/wall', async (req, res) => {
    requireWallViewer(actorOf(req));
    res.json(await wallView());
  });
  router.get('/wall-link', async (req, res) => {
    res.json(await wallLinkStatus(actorOf(req)));
  });
  router.post('/wall-link', async (req, res) => {
    res.status(201).json(await createWallLink(actorOf(req)));
  });
  router.delete('/wall-link', async (req, res) => {
    await revokeWallLink(actorOf(req));
    res.status(204).end();
  });
  router.get('/report', validate(schemas.query), async (req, res) => {
    res.json(await report(actorOf(req), validated(req, schemas.query).query));
  });
  router.get('/time-entries.csv', validate(schemas.query), async (req, res) => {
    const csv = await timeEntriesCsv(actorOf(req), validated(req, schemas.query).query);
    res.type('text/csv; charset=utf-8').attachment(csv.filename).send(csv.body);
  });
  router.get('/client-report', validate(schemas.client), async (req, res) => {
    const { query } = validated(req, schemas.client);
    res.json(await clientReport(actorOf(req), query.siteId, query.month));
  });
  return router;
}

/** /api/v1/wall/:token — the read-only TV link (WALL-02). No sign-in; the token is the key. */
export function publicWallRouter(): Router {
  const router = Router();
  router.get('/:token', async (req, res) => {
    await checkWallToken(String(req.params.token));
    res.setHeader('Cache-Control', 'no-store');
    res.json(await wallView());
  });
  return router;
}
