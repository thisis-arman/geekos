/** /api/v1/people/:id/profile, /api/v1/scorecards, /api/v1/one-on-ones */
import { objectIdSchema, oneOnOneSchema, scorecardParamsSchema, scorecardSchema } from '@geekos/shared';
import { Router } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import * as growth from './growth.service';

const idParams = z.object({ id: objectIdSchema });
const schemas = {
  byId: { params: idParams },
  scorecard: { params: scorecardParamsSchema },
  saveScorecard: { params: scorecardParamsSchema, body: scorecardSchema },
  listOneOnOnes: { query: z.strictObject({ userId: objectIdSchema }) },
  oneOnOne: { body: oneOnOneSchema },
  updateOneOnOne: { params: idParams, body: oneOnOneSchema },
  actionTask: { params: z.object({ id: objectIdSchema, index: z.coerce.number().int().min(0).max(19) }) },
};

export function profileRouter(): Router {
  const router = Router();
  router.get('/:id/profile', validate(schemas.byId), async (req, res) => {
    res.json(await growth.personProfile(actorOf(req), validated(req, schemas.byId).params.id));
  });
  return router;
}

export function scorecardsRouter(): Router {
  const router = Router();
  router.get('/:userId/:period', validate(schemas.scorecard), async (req, res) => {
    const { params } = validated(req, schemas.scorecard);
    res.json(await growth.getScorecard(actorOf(req), params.userId, params.period));
  });
  router.put('/:userId/:period', validate(schemas.saveScorecard), async (req, res) => {
    const { params, body } = validated(req, schemas.saveScorecard);
    res.json(await growth.saveScorecard(actorOf(req), params.userId, params.period, body));
  });
  router.post('/:userId/:period/copy-previous', validate(schemas.scorecard), async (req, res) => {
    const { params } = validated(req, schemas.scorecard);
    res.json(await growth.copyPreviousMonth(actorOf(req), params.userId, params.period));
  });
  return router;
}

export function oneOnOnesRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.listOneOnOnes), async (req, res) => {
    const actor = actorOf(req);
    res.json(
      (await growth.listOneOnOnes(actor, validated(req, schemas.listOneOnOnes).query.userId)).map((doc) =>
        growth.toOneOnOneView(actor, doc),
      ),
    );
  });
  router.post('/', validate(schemas.oneOnOne), async (req, res) => {
    const actor = actorOf(req);
    res
      .status(201)
      .json(
        growth.toOneOnOneView(
          actor,
          await growth.saveOneOnOne(actor, null, validated(req, schemas.oneOnOne).body),
        ),
      );
  });
  router.put('/:id', validate(schemas.updateOneOnOne), async (req, res) => {
    const actor = actorOf(req);
    const { params, body } = validated(req, schemas.updateOneOnOne);
    res.json(growth.toOneOnOneView(actor, await growth.saveOneOnOne(actor, params.id, body)));
  });
  router.delete('/:id', validate(schemas.byId), async (req, res) => {
    await growth.deleteOneOnOne(actorOf(req), validated(req, schemas.byId).params.id);
    res.status(204).end();
  });
  router.post('/:id/actions/:index/task', validate(schemas.actionTask), async (req, res) => {
    const actor = actorOf(req);
    const { params } = validated(req, schemas.actionTask);
    res.json(growth.toOneOnOneView(actor, await growth.actionToTask(actor, params.id, params.index)));
  });
  return router;
}
