/** /api/v1/leave */
import {
  decideLeaveSchema,
  leaveBalanceQuerySchema,
  listLeaveQuerySchema,
  objectIdSchema,
  requestLeaveSchema,
} from '@geekos/shared';
import { Router } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import {
  cancelLeave,
  decideLeave,
  leaveBalance,
  listLeave,
  requestLeave,
  toLeaveView,
} from './leave.service';

const idParams = z.object({ id: objectIdSchema });
const schemas = {
  list: { query: listLeaveQuerySchema },
  balance: { query: leaveBalanceQuerySchema },
  request: { body: requestLeaveSchema },
  decide: { params: idParams, body: decideLeaveSchema },
  byId: { params: idParams },
};

export function leaveRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.list), async (req, res) => {
    const actor = actorOf(req);
    res.json(
      (await listLeave(actor, validated(req, schemas.list).query)).map((leave) => toLeaveView(actor, leave)),
    );
  });
  router.get('/balance', validate(schemas.balance), async (req, res) => {
    const { query } = validated(req, schemas.balance);
    res.json(await leaveBalance(actorOf(req), query.userId, query.year ?? new Date().getFullYear()));
  });
  router.post('/', validate(schemas.request), async (req, res) => {
    const actor = actorOf(req);
    res.status(201).json(toLeaveView(actor, await requestLeave(actor, validated(req, schemas.request).body)));
  });
  router.post('/:id/decision', validate(schemas.decide), async (req, res) => {
    const actor = actorOf(req);
    const { params, body } = validated(req, schemas.decide);
    res.json(toLeaveView(actor, await decideLeave(actor, params.id, body.decision, body.note)));
  });
  router.delete('/:id', validate(schemas.byId), async (req, res) => {
    await cancelLeave(actorOf(req), validated(req, schemas.byId).params.id);
    res.status(204).end();
  });
  return router;
}
