/** /api/v1/boards */
import { boardQuerySchema, objectIdSchema } from '@geekos/shared';
import { Router } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import { departmentCounts, getBoard } from './boards.service';

const schemas = { board: { params: z.object({ departmentId: objectIdSchema }), query: boardQuerySchema } };

export function boardsRouter(): Router {
  const router = Router();
  router.get('/', async (req, res) => {
    res.json(await departmentCounts(actorOf(req)));
  });
  router.get('/:departmentId', validate(schemas.board), async (req, res) => {
    const { params, query } = validated(req, schemas.board);
    res.json(await getBoard(actorOf(req), params.departmentId, query));
  });
  return router;
}
