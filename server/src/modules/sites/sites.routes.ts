/** /api/v1/site-numbers and /api/v1/cs-log */
import {
  csLogSchema,
  csWeekQuerySchema,
  localDaySchema,
  objectIdSchema,
  siteWeekSchema,
  siteWeeksQuerySchema,
} from '@geekos/shared';
import { Router } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import * as sites from './sites.service';

const siteParams = z.object({ siteId: objectIdSchema });
const schemas = {
  weeks: { query: siteWeeksQuerySchema },
  page: { params: siteParams },
  save: { params: siteParams, body: siteWeekSchema },
  myCs: { query: z.strictObject({ day: localDaySchema }) },
  saveCs: { body: csLogSchema },
  csWeek: { query: csWeekQuerySchema },
};

export function siteNumbersRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.weeks), async (req, res) => {
    res.json(await sites.siteWeeks(actorOf(req), validated(req, schemas.weeks).query));
  });
  router.get('/:siteId', validate(schemas.page), async (req, res) => {
    res.json(await sites.sitePage(actorOf(req), validated(req, schemas.page).params.siteId));
  });
  router.put('/:siteId', validate(schemas.save), async (req, res) => {
    const { params, body } = validated(req, schemas.save);
    await sites.saveSiteWeek(actorOf(req), params.siteId, body);
    res.status(204).end();
  });
  return router;
}

export function csLogRouter(): Router {
  const router = Router();
  router.get('/me', validate(schemas.myCs), async (req, res) => {
    res.json(await sites.myCsLog(actorOf(req), validated(req, schemas.myCs).query.day));
  });
  router.put('/me', validate(schemas.saveCs), async (req, res) => {
    res.json(await sites.saveCsLog(actorOf(req), validated(req, schemas.saveCs).body));
  });
  router.get('/week', validate(schemas.csWeek), async (req, res) => {
    res.json(await sites.csWeek(actorOf(req), validated(req, schemas.csWeek).query.weekStartDay));
  });
  return router;
}
