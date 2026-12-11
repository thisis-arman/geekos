import { type LeaveView } from './leave';
import { type TaskSummary } from './tasks';

export interface CommentView {
  id: string;
  taskId: string;
  authorId: string;
  body: string;
  mentionIds: string[];
  createdAt: string;
  /** Shown as "edited" (TASK-09). */
  editedAt: string | null;
  canEdit: boolean;
  canDelete: boolean;
}

interface ReviewBase {
  /** When the decision was asked for. */
  waitingSince: string;
  /** REV-04: waiting more than 24 hours. */
  overdue: boolean;
}

/** One item in "Needs your call" (REV-01): a task review or a leave request. */
export type ReviewItem =
  (ReviewBase & { kind: 'task'; task: TaskSummary }) | (ReviewBase & { kind: 'leave'; leave: LeaveView });
