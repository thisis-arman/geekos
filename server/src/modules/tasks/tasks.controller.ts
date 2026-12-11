/** HTTP layer for tasks. Business rules live in tasks.service.ts. */
import {
  bulkTaskSchema,
  commentSchema,
  createTaskSchema,
  deleteTaskSchema,
  listTasksQuerySchema,
  newSubtaskSchema,
  objectIdSchema,
  taskActionSchema,
  updateSubtaskSchema,
  updateTaskSchema,
} from '@geekos/shared';
import { type Request, type Response } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { validated } from '../../middleware/validate';
import { type TaskDoc } from './task.model';
import { toActivityView, toTaskSummary, toTaskView } from './tasks.serializer';
import * as comments from './comments.service';
import { type CommentDoc } from './comment.model';
import { reviewInbox } from './review.service';
import * as tasks from './tasks.service';

const idParams = z.object({ id: objectIdSchema });
const subtaskParams = z.object({ id: objectIdSchema, subtaskId: objectIdSchema });

export const taskSchemas = {
  list: { query: listTasksQuerySchema },
  byId: { params: idParams },
  create: { body: createTaskSchema },
  update: { params: idParams, body: updateTaskSchema },
  action: { params: idParams, body: taskActionSchema },
  addSubtask: { params: idParams, body: newSubtaskSchema },
  updateSubtask: { params: subtaskParams, body: updateSubtaskSchema },
  subtask: { params: subtaskParams },
  remove: { params: idParams, body: deleteTaskSchema },
  bulk: { body: bulkTaskSchema },
  addComment: { params: idParams, body: commentSchema },
  editComment: { params: idParams, body: commentSchema },
};

/** Every write answers with the full task, so the screen can update without a second request. */
async function respondWithTask(req: Request, res: Response, task: TaskDoc, status = 200) {
  const actor = actorOf(req);
  const details = await tasks.getTaskDetails(actor, task._id.toString()).catch(() => null);
  if (!details) {
    res.status(204).end(); // the actor can no longer see it (e.g. gave it away)
    return;
  }
  res.status(status).json(toTaskView(details.task, actor, details));
}

export async function list(req: Request, res: Response) {
  const { query } = validated(req, taskSchemas.list);
  const page = await tasks.listTasks(actorOf(req), query);
  res.json({ items: page.items.map(toTaskSummary), nextCursor: page.nextCursor });
}
export async function get(req: Request, res: Response) {
  const { params } = validated(req, taskSchemas.byId);
  const actor = actorOf(req);
  const details = await tasks.getTaskDetails(actor, params.id);
  res.json(toTaskView(details.task, actor, details));
}
export async function history(req: Request, res: Response) {
  const { params } = validated(req, taskSchemas.byId);
  res.json((await tasks.taskHistory(actorOf(req), params.id)).map(toActivityView));
}
export async function create(req: Request, res: Response) {
  const { body } = validated(req, taskSchemas.create);
  await respondWithTask(req, res, await tasks.createTask(actorOf(req), body), 201);
}
export async function update(req: Request, res: Response) {
  const { params, body } = validated(req, taskSchemas.update);
  await respondWithTask(req, res, await tasks.updateTask(actorOf(req), params.id, body));
}
export async function action(req: Request, res: Response) {
  const { params, body } = validated(req, taskSchemas.action);
  await respondWithTask(req, res, await tasks.applyAction(actorOf(req), params.id, body.action, body.note));
}
export async function moveToTomorrow(req: Request, res: Response) {
  const { params } = validated(req, taskSchemas.byId);
  await respondWithTask(req, res, await tasks.moveToTomorrow(actorOf(req), params.id));
}
export async function addSubtask(req: Request, res: Response) {
  const { params, body } = validated(req, taskSchemas.addSubtask);
  await respondWithTask(req, res, await tasks.addSubtask(actorOf(req), params.id, body), 201);
}
export async function updateSubtask(req: Request, res: Response) {
  const { params, body } = validated(req, taskSchemas.updateSubtask);
  await respondWithTask(req, res, await tasks.updateSubtask(actorOf(req), params.id, params.subtaskId, body));
}
export async function removeSubtask(req: Request, res: Response) {
  const { params } = validated(req, taskSchemas.subtask);
  await respondWithTask(req, res, await tasks.removeSubtask(actorOf(req), params.id, params.subtaskId));
}
export async function archive(req: Request, res: Response) {
  const { params } = validated(req, taskSchemas.byId);
  await respondWithTask(req, res, await tasks.setArchived(actorOf(req), params.id, true));
}
export async function restore(req: Request, res: Response) {
  const { params } = validated(req, taskSchemas.byId);
  await respondWithTask(req, res, await tasks.setArchived(actorOf(req), params.id, false));
}
export async function remove(req: Request, res: Response) {
  const { params } = validated(req, taskSchemas.remove);
  await tasks.deleteTask(actorOf(req), params.id);
  res.status(204).end();
}
export async function bulk(req: Request, res: Response) {
  const { body } = validated(req, taskSchemas.bulk);
  res.json(await tasks.bulkUpdate(actorOf(req), body));
}

function toCommentView(req: Request, comment: CommentDoc) {
  return {
    id: comment._id.toString(),
    taskId: comment.taskId.toString(),
    authorId: comment.authorId.toString(),
    body: comment.body,
    mentionIds: comment.mentionIds.map(String),
    createdAt: comment.createdAt.toISOString(),
    editedAt: comment.editedAt?.toISOString() ?? null,
    ...comments.canChangeComment(actorOf(req), comment),
  };
}
export async function listComments(req: Request, res: Response) {
  const { params } = validated(req, taskSchemas.byId);
  res.json(
    (await comments.listComments(actorOf(req), params.id)).map((comment) => toCommentView(req, comment)),
  );
}
export async function addComment(req: Request, res: Response) {
  const { params, body } = validated(req, taskSchemas.addComment);
  res.status(201).json(toCommentView(req, await comments.addComment(actorOf(req), params.id, body)));
}
export async function editComment(req: Request, res: Response) {
  const { params, body } = validated(req, taskSchemas.editComment);
  res.json(toCommentView(req, await comments.editComment(actorOf(req), params.id, body)));
}
export async function deleteComment(req: Request, res: Response) {
  const { params } = validated(req, taskSchemas.byId);
  await comments.deleteComment(actorOf(req), params.id);
  res.status(204).end();
}
export async function review(req: Request, res: Response) {
  res.json(await reviewInbox(actorOf(req)));
}
