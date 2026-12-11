/** Response shapes for tasks. Only whitelisted fields leave the server. */
import {
  availableActions,
  type ActivityView,
  type SubtaskView,
  type TaskSummary,
  type TaskView,
} from '@geekos/shared';
import { idString } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { type ActivityDoc } from '../activity/activity.model';
import { hasOpenRequiredSubtasks, type SubtaskDoc, type TaskDoc } from './task.model';
import { accessView, canApproveTask, canArchiveTask, canDeleteTask, canEditTask } from './tasks.policy';

function toSubtaskView(subtask: SubtaskDoc): SubtaskView {
  return {
    id: subtask._id.toString(),
    title: subtask.title,
    ownerId: idString(subtask.ownerId),
    estimateMinutes: subtask.estimateMinutes,
    required: subtask.required,
    order: subtask.order,
    done: subtask.doneAt != null,
    doneAt: subtask.doneAt?.toISOString() ?? null,
    doneById: idString(subtask.doneById),
  };
}

export function toTaskSummary(task: TaskDoc): TaskSummary {
  return {
    id: task._id.toString(),
    code: task.code,
    title: task.title,
    status: task.status,
    priority: task.priority,
    departmentId: task.departmentId.toString(),
    siteId: idString(task.siteId),
    ownerId: task.ownerId.toString(),
    reviewerId: idString(task.reviewerId),
    startDay: task.startDay,
    dueDay: task.dueDay,
    moved: task.firstDueDay != null && task.dueDay != null && task.dueDay > task.firstDueDay,
    estimateMinutes: task.estimateMinutes,
    subtaskCount: task.subtasks.length,
    subtasksDone: task.subtasks.filter((subtask) => subtask.doneAt).length,
    blockedByTaskId: idString(task.blockedByTaskId),
    archived: task.archivedAt != null,
    doneAt: task.doneAt?.toISOString() ?? null,
    updatedAt: task.updatedAt.toISOString(),
  };
}

export function toTaskView(
  task: TaskDoc,
  actor: Actor,
  extras: { loggedMinutes: number; blockedBy: Pick<TaskDoc, '_id' | 'code' | 'title' | 'status'> | null },
): TaskView {
  const access = accessView(task);
  const canEdit = canEditTask(actor, access) && !task.archivedAt;
  return {
    ...toTaskSummary(task),
    description: task.description,
    firstDueDay: task.firstDueDay,
    subtasks: [...task.subtasks].sort((a, b) => a.order - b.order).map(toSubtaskView),
    links: task.links.map(({ title, url }) => ({ title, url })),
    sopId: idString(task.sopId),
    templateId: idString(task.templateId),
    createdById: task.createdById.toString(),
    createdAt: task.createdAt.toISOString(),
    loggedMinutes: extras.loggedMinutes,
    blockedBy: extras.blockedBy
      ? {
          id: extras.blockedBy._id.toString(),
          code: extras.blockedBy.code,
          title: extras.blockedBy.title,
          status: extras.blockedBy.status,
        }
      : null,
    permissions: {
      canEdit,
      canArchive: canArchiveTask(actor, access),
      canDelete: canDeleteTask(actor),
      actions: canEdit
        ? availableActions({
            status: task.status,
            hasReviewer: task.reviewerId != null,
            actorCanApprove: canApproveTask(actor, access),
            hasOpenRequiredSubtasks: hasOpenRequiredSubtasks(task),
          })
        : [],
    },
  };
}

export function toActivityView(entry: ActivityDoc): ActivityView {
  return {
    id: entry._id.toString(),
    actorId: idString(entry.actorId),
    action: entry.action,
    summary: entry.summary,
    before: entry.before,
    after: entry.after,
    at: entry.createdAt.toISOString(),
  };
}
