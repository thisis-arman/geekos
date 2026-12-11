/**
 * `tasks` (TASK-01–15). Subtasks are embedded because they are always read with their task.
 * Status changes only through shared/src/domain/taskTransitions.ts.
 */
import { TASK_PRIORITIES, TASK_STATUSES, type TaskPriority, type TaskStatus } from '@geekos/shared';
import { model, Schema, Types } from 'mongoose';

export interface SubtaskDoc {
  _id: Types.ObjectId;
  title: string;
  ownerId: Types.ObjectId | null;
  estimateMinutes: number | null;
  required: boolean;
  order: number;
  doneAt: Date | null;
  doneById: Types.ObjectId | null;
}

export interface TaskDoc {
  _id: Types.ObjectId;
  code: string;
  departmentId: Types.ObjectId;
  siteId: Types.ObjectId | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  ownerId: Types.ObjectId;
  reviewerId: Types.ObjectId | null;
  createdById: Types.ObjectId;
  startDay: string | null;
  dueDay: string | null;
  firstDueDay: string | null;
  estimateMinutes: number | null;
  subtasks: SubtaskDoc[];
  links: { title: string; url: string }[];
  sopId: Types.ObjectId | null;
  templateId: Types.ObjectId | null;
  templateRunDay: string | null;
  blockedByTaskId: Types.ObjectId | null;
  doneAt: Date | null;
  /** When the task last went to review; the inbox sorts and flags by it (REV-01, REV-04). */
  reviewRequestedAt: Date | null;
  archivedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const subtaskSchema = new Schema<SubtaskDoc>({
  title: { type: String, required: true, trim: true },
  ownerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  estimateMinutes: { type: Number, default: null },
  required: { type: Boolean, default: false },
  order: { type: Number, default: 0 },
  doneAt: { type: Date, default: null },
  doneById: { type: Schema.Types.ObjectId, ref: 'User', default: null },
});

const taskSchema = new Schema<TaskDoc>(
  {
    code: { type: String, required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true },
    siteId: { type: Schema.Types.ObjectId, ref: 'Site', default: null },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: null },
    status: { type: String, enum: TASK_STATUSES, default: 'todo' },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'normal' },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    reviewerId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    createdById: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    startDay: { type: String, default: null },
    dueDay: { type: String, default: null },
    firstDueDay: { type: String, default: null },
    estimateMinutes: { type: Number, default: null },
    subtasks: { type: [subtaskSchema], default: [] },
    links: { type: [{ _id: false, title: String, url: String }], default: [] },
    sopId: { type: Schema.Types.ObjectId, ref: 'Sop', default: null },
    templateId: { type: Schema.Types.ObjectId, ref: 'TaskTemplate', default: null },
    templateRunDay: { type: String, default: null },
    blockedByTaskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    doneAt: { type: Date, default: null },
    reviewRequestedAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
taskSchema.index({ code: 1 }, { unique: true });
taskSchema.index({ ownerId: 1, status: 1, dueDay: 1 });
taskSchema.index({ departmentId: 1, status: 1, dueDay: 1 });
taskSchema.index({ siteId: 1, status: 1 });
taskSchema.index({ reviewerId: 1, status: 1 });
taskSchema.index({ 'subtasks.ownerId': 1, status: 1 });
taskSchema.index(
  { templateId: 1, templateRunDay: 1 },
  {
    unique: true,
    partialFilterExpression: { templateId: { $type: 'objectId' }, templateRunDay: { $type: 'string' } },
  },
);
taskSchema.index({ title: 'text', code: 'text' });

export const Task = model<TaskDoc>('Task', taskSchema);

/** Not deleted. Archived tasks are still "live" (they can be restored). */
export const LIVE = { deletedAt: null } as const;

export function hasOpenRequiredSubtasks(task: Pick<TaskDoc, 'subtasks'>): boolean {
  return task.subtasks.some((subtask) => subtask.required && !subtask.doneAt);
}

export { Types };
