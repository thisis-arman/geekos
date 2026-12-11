/** /api/v1/timer and /api/v1/time-entries (TIME-01–08, PLUS-04). */
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import * as controller from './time.controller';
import { timeSchemas as schemas } from './time.controller';

export function timerRouter(): Router {
  const router = Router();
  router.get('/', controller.getTimer);
  router.post('/start', validate(schemas.start), controller.start);
  router.post('/stop', validate(schemas.stop), controller.stop);
  router.post('/activity', controller.activity);
  return router;
}

export function timeEntriesRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.list), controller.list);
  router.get('/needs-check', controller.needingCheck);
  router.post('/', validate(schemas.log), controller.log);
  router.patch('/:id', validate(schemas.update), controller.update);
  router.post('/:id/confirm', validate(schemas.byId), controller.confirm);
  router.delete('/:id', validate(schemas.remove), controller.remove);
  return router;
}
