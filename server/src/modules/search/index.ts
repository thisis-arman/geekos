/** /api/v1/search (PLUS-03). */
import { searchQuerySchema } from '@geekos/shared';
import { Router } from 'express';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import { search } from './search.service';

export { addSearchSource } from './search.service';

const schemas = { search: { query: searchQuerySchema } };

export function searchRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.search), async (req, res) => {
    res.json(await search(actorOf(req), validated(req, schemas.search).query.q));
  });
  return router;
}
