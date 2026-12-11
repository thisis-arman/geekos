import { type TaskPriority, type TaskStatus } from '../constants/tasks';
import { type LocalDay } from '../domain/localDay';
import { type TaskAction } from '../domain/taskTransitions';

export interface SubtaskView {
  id: string;
  title: string;
  ownerId: string | null;
  estimateMinutes: number | null;
  required: boolean;
  order: number;
  done: boolean;
  doneAt: string | null;
  doneById: string | null;
}

/** A task in lists and boards. */
export interface TaskSummary {
  id: string;
  code: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  departmentId: string;
  siteId: string | null;
  ownerId: string;
  reviewerId: string | null;
  startDay: LocalDay | null;
  dueDay: LocalDay | null;
  /** TASK-07: the due date was moved later than first planned. */
  moved: boolean;
  estimateMinutes: number | null;
  subtaskCount: number;
  subtasksDone: number;
  blockedByTaskId: string | null;
  archived: boolean;
  doneAt: string | null;
  updatedAt: string;
}

/** What the signed-in person may do with this task; the API enforces the same rules. */
export interface TaskPermissions {
  canEdit: boolean;
  canArchive: boolean;
  canDelete: boolean;
  actions: TaskAction[];
}

export interface TaskView extends TaskSummary {
  description: string | null;
  firstDueDay: LocalDay | null;
  subtasks: SubtaskView[];
  links: { title: string; url: string }[];
  sopId: string | null;
  templateId: string | null;
  createdById: string;
  createdAt: string;
  /** Minutes logged on the task so far (filled in from checkpoint 5). */
  loggedMinutes: number;
  blockedBy: { id: string; code: string; title: string; status: TaskStatus } | null;
  permissions: TaskPermissions;
}

/** One line of a task's history (TASK-10). */
export interface ActivityView {
  id: string;
  actorId: string | null;
  action: string;
  summary: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  at: string;
}

export interface BulkResult {
  updated: string[];
  failed: { id: string; message: string }[];
}
