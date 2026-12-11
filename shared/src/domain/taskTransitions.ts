/**
 * The task life cycle (docs/03-data-flows.md#task-life-cycle). The API enforces it and the
 * client uses it to show only the buttons that will work.
 *
 *   todo ⇄ in_progress → (in_review →) done → in_progress (reopen)
 */
import { type TaskStatus } from '../constants/tasks';

export const TASK_ACTIONS = ['start', 'unstart', 'complete', 'approve', 'send_back', 'reopen'] as const;
export type TaskAction = (typeof TASK_ACTIONS)[number];

export const TASK_ACTION_LABELS: Record<TaskAction, string> = {
  start: 'Start',
  unstart: 'Not started',
  complete: 'Mark done',
  approve: 'Approve',
  send_back: 'Send back',
  reopen: 'Reopen',
};

export interface TransitionContext {
  status: TaskStatus;
  hasReviewer: boolean;
  /** True when the person acting may approve this task (TASK-04: they skip the review step). */
  actorCanApprove: boolean;
  hasOpenRequiredSubtasks: boolean;
}

export type TransitionResult =
  { ok: true; to: TaskStatus } | { ok: false; reason: 'not_allowed' | 'required_subtasks_open' };

const FROM: Record<TaskAction, TaskStatus[]> = {
  start: ['todo'],
  unstart: ['in_progress'],
  complete: ['todo', 'in_progress'],
  approve: ['in_review'],
  send_back: ['in_review'],
  reopen: ['done'],
};

/** Where `action` takes a task, or why it cannot. */
export function nextStatus(action: TaskAction, context: TransitionContext): TransitionResult {
  if (!FROM[action].includes(context.status)) return { ok: false, reason: 'not_allowed' };
  switch (action) {
    case 'start':
    case 'reopen':
      return { ok: true, to: 'in_progress' };
    case 'send_back':
      return context.actorCanApprove ? { ok: true, to: 'in_progress' } : { ok: false, reason: 'not_allowed' };
    case 'unstart':
      return { ok: true, to: 'todo' };
    case 'approve':
      if (!context.actorCanApprove) return { ok: false, reason: 'not_allowed' };
      if (context.hasOpenRequiredSubtasks) return { ok: false, reason: 'required_subtasks_open' };
      return { ok: true, to: 'done' };
    case 'complete': {
      const needsReview = context.hasReviewer && !context.actorCanApprove;
      if (!needsReview && context.hasOpenRequiredSubtasks)
        return { ok: false, reason: 'required_subtasks_open' };
      return { ok: true, to: needsReview ? 'in_review' : 'done' };
    }
  }
}

/** The actions worth showing as buttons for a task right now. */
export function availableActions(context: TransitionContext): TaskAction[] {
  return TASK_ACTIONS.filter((action) => nextStatus(action, context).ok);
}
