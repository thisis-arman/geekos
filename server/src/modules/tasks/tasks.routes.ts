/** /api/v1/tasks (TASK-01–15). */
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import * as controller from './tasks.controller';
import { taskSchemas as schemas } from './tasks.controller';

export function tasksRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.list), controller.list);
  router.post('/', validate(schemas.create), controller.create);
  router.post('/bulk', validate(schemas.bulk), controller.bulk);
  router.get('/:id', validate(schemas.byId), controller.get);
  router.patch('/:id', validate(schemas.update), controller.update);
  router.delete('/:id', validate(schemas.remove), controller.remove);
  router.get('/:id/history', validate(schemas.byId), controller.history);
  router.post('/:id/actions', validate(schemas.action), controller.action);
  router.post('/:id/move-to-tomorrow', validate(schemas.byId), controller.moveToTomorrow);
  router.post('/:id/archive', validate(schemas.byId), controller.archive);
  router.post('/:id/restore', validate(schemas.byId), controller.restore);
  router.post('/:id/subtasks', validate(schemas.addSubtask), controller.addSubtask);
  router.patch('/:id/subtasks/:subtaskId', validate(schemas.updateSubtask), controller.updateSubtask);
  router.delete('/:id/subtasks/:subtaskId', validate(schemas.subtask), controller.removeSubtask);
  router.get('/:id/comments', validate(schemas.byId), controller.listComments);
  router.post('/:id/comments', validate(schemas.addComment), controller.addComment);
  return router;
}

/** /api/v1/comments/:id: edit and delete (TASK-09). */
export function commentsRouter(): Router {
  const router = Router();
  router.patch('/:id', validate(schemas.editComment), controller.editComment);
  router.delete('/:id', validate(schemas.byId), controller.deleteComment);
  return router;
}

/** /api/v1/review: "Needs your call" (REV-01). */
export function reviewRouter(): Router {
  const router = Router();
  router.get('/', controller.review);
  return router;
}
