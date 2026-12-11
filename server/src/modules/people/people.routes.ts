/** /api/v1/people: directory, accounts, per-person settings and pay data. */
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import * as controller from './people.controller';
import { peopleSchemas as schemas } from './people.controller';

export function peopleRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.list), controller.list);
  router.post('/', validate(schemas.create), controller.create);
  router.get('/:id', validate(schemas.byId), controller.get);
  router.patch('/:id', validate(schemas.update), controller.update);
  router.post('/:id/deactivate', validate(schemas.byId), controller.deactivate);
  router.post('/:id/reactivate', validate(schemas.byId), controller.reactivate);
  router.post('/:id/temporary-password', validate(schemas.temporaryPassword), controller.temporaryPassword);
  router.get('/:id/compensation', validate(schemas.byId), controller.getCompensation);
  router.put('/:id/compensation', validate(schemas.compensation), controller.putCompensation);
  return router;
}
