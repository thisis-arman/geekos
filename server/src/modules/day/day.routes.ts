/** /api/v1/day: My Day. */
import { dayOrderSchema, dayQuerySchema } from '@geekos/shared';
import { Router } from 'express';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import { getDay, saveOrder } from './day.service';

const schemas = { get: { query: dayQuerySchema }, order: { body: dayOrderSchema } };

export function dayRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.get), async (req, res) => {
    const { query } = validated(req, schemas.get);
    res.json(await getDay(actorOf(req), query.day));
  });
  router.put('/order', validate(schemas.order), async (req, res) => {
    const { body } = validated(req, schemas.order);
    await saveOrder(actorOf(req), body.day, body.taskIds);
    res.status(204).end();
  });
  return router;
}
