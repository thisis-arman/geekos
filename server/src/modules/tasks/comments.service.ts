/** Comments with @mentions on tasks (TASK-09). Anyone who can see a task can comment on it. */
import { type CommentInput } from '@geekos/shared';
import { type Types } from 'mongoose';
import { errors } from '../../lib/errors';
import { emit } from '../../lib/events';
import { oid, sameId } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { isOwnerOrAdmin } from '../people/people.policy';
import { User } from '../people/user.model';
import { Comment, type CommentDoc } from './comment.model';
import { getVisibleTask } from './tasks.service';

export async function listComments(actor: Actor, taskId: string): Promise<CommentDoc[]> {
  const task = await getVisibleTask(actor, taskId);
  return Comment.find({ taskId: task._id, deletedAt: null }).sort({ createdAt: 1 }).limit(500).lean();
}

/** Only active people can be mentioned; unknown ids are dropped. */
async function activeIds(ids: string[]): Promise<Types.ObjectId[]> {
  if (ids.length === 0) return [];
  const people = await User.find({ _id: { $in: ids }, status: 'active' }, { _id: 1 }).lean();
  return people.map((person) => person._id);
}

export async function addComment(actor: Actor, taskId: string, input: CommentInput): Promise<CommentDoc> {
  const task = await getVisibleTask(actor, taskId);
  const mentionIds = await activeIds(input.mentionIds ?? []);
  const comment = await Comment.create({
    taskId: task._id,
    authorId: actor._id,
    body: input.body,
    mentionIds,
  });
  const others = mentionIds.filter((id) => !sameId(id, actor._id));
  if (others.length > 0) {
    await emit('comment.mentioned', {
      taskId: task._id,
      code: task.code,
      title: task.title,
      mentionedIds: others,
      actorId: actor._id,
      actorName: actor.name,
      excerpt: input.body.slice(0, 140),
    });
  }
  return comment.toObject();
}

/** Used by the review flow: the reviewer's send-back note lands on the task (REV-02). */
export async function addSystemComment(
  taskId: Types.ObjectId,
  authorId: Types.ObjectId,
  body: string,
): Promise<void> {
  await Comment.create({ taskId, authorId, body });
}

async function ownComment(actor: Actor, id: string, allowManagers: boolean): Promise<CommentDoc> {
  const comment = await Comment.findOne({ _id: oid(id), deletedAt: null }).lean();
  if (!comment) throw errors.notFound('This comment');
  await getVisibleTask(actor, comment.taskId.toString());
  const mine = sameId(comment.authorId, actor._id);
  if (!mine && !(allowManagers && isOwnerOrAdmin(actor)))
    throw errors.forbidden('Only the author can change this comment.');
  return comment;
}

export async function editComment(actor: Actor, id: string, input: CommentInput): Promise<CommentDoc> {
  const comment = await ownComment(actor, id, false);
  const mentionIds = await activeIds(input.mentionIds ?? []);
  const updated = await Comment.findByIdAndUpdate(
    comment._id,
    { $set: { body: input.body, mentionIds, editedAt: new Date() } },
    { new: true },
  ).lean();
  if (!updated) throw errors.notFound('This comment');
  return updated;
}

export async function deleteComment(actor: Actor, id: string): Promise<void> {
  const comment = await ownComment(actor, id, true);
  await Comment.updateOne({ _id: comment._id }, { $set: { deletedAt: new Date() } });
}

export function canChangeComment(
  actor: Actor,
  comment: CommentDoc,
): { canEdit: boolean; canDelete: boolean } {
  const mine = sameId(comment.authorId, actor._id);
  return { canEdit: mine, canDelete: mine || isOwnerOrAdmin(actor) };
}
