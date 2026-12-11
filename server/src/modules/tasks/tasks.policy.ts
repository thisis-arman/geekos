/**
 * Who may see and change a task (docs/04-permissions.md). Pure functions: the service loads
 * the task and passes in what is needed.
 */
import { sameId } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { isOwnerOrAdmin } from '../people/people.policy';

type ActorLike = Pick<Actor, 'id' | 'role' | 'departmentId'>;
type Id = { toString(): string } | string | null;

export interface TaskAccessView {
  departmentId: Id;
  ownerId: Id;
  createdById: Id;
  reviewerId: Id;
  subtaskOwnerIds: Id[];
}

function sameDepartment(actor: ActorLike, task: Pick<TaskAccessView, 'departmentId'>): boolean {
  return actor.departmentId != null && sameId(actor.departmentId, task.departmentId?.toString());
}

/** Owner, creator, reviewer or subtask owner. */
export function isInvolved(actor: ActorLike, task: TaskAccessView): boolean {
  const ids = [task.ownerId, task.createdById, task.reviewerId, ...task.subtaskOwnerIds];
  return ids.some((id) => id != null && sameId(actor.id, id.toString()));
}

export function canSeeTask(actor: ActorLike, task: TaskAccessView): boolean {
  if (isOwnerOrAdmin(actor)) return true;
  if (actor.role === 'lead' && sameDepartment(actor, task)) return true;
  return isInvolved(actor, task);
}

export function canEditTask(actor: ActorLike, task: TaskAccessView): boolean {
  return canSeeTask(actor, task);
}

/** Approve or send back (REV-01). Leads may not approve their own work. */
export function canApproveTask(actor: ActorLike, task: TaskAccessView): boolean {
  if (isOwnerOrAdmin(actor)) return true;
  const ownsIt = task.ownerId != null && sameId(actor.id, task.ownerId.toString());
  if (ownsIt) return false;
  if (task.reviewerId != null && sameId(actor.id, task.reviewerId.toString())) return true;
  return actor.role === 'lead' && sameDepartment(actor, task);
}

export function canArchiveTask(actor: ActorLike, task: TaskAccessView): boolean {
  if (isOwnerOrAdmin(actor)) return true;
  if (actor.role === 'lead') return sameDepartment(actor, task) || isInvolved(actor, task);
  return task.ownerId != null && sameId(actor.id, task.ownerId.toString());
}

/** TASK-11: permanent delete is the Owner's alone. */
export function canDeleteTask(actor: Pick<Actor, 'role'>): boolean {
  return actor.role === 'owner';
}

/** Members create only for themselves; Leads for their department or themselves. */
export function canCreateTask(actor: ActorLike, task: { departmentId: string; ownerId: string }): boolean {
  if (isOwnerOrAdmin(actor)) return true;
  if (sameId(actor.id, task.ownerId)) return true;
  return actor.role === 'lead' && sameDepartment(actor, task);
}

export function accessView(task: {
  departmentId: Id;
  ownerId: Id;
  createdById: Id;
  reviewerId: Id;
  subtasks: { ownerId: Id }[];
}): TaskAccessView {
  return {
    departmentId: task.departmentId,
    ownerId: task.ownerId,
    createdById: task.createdById,
    reviewerId: task.reviewerId,
    subtaskOwnerIds: task.subtasks.map((subtask) => subtask.ownerId),
  };
}
