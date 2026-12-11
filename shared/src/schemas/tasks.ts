import { z } from 'zod';
import { TASK_PRIORITIES, TASK_STATUSES } from '../constants/tasks';
import { TASK_ACTIONS } from '../domain/taskTransitions';
import { localDaySchema, objectIdSchema } from './common';

const minutesSchema = z
  .number()
  .int()
  .min(0)
  .max(1000 * 60);

/** TASK-13: links only, https only. */
export const taskLinkSchema = z.strictObject({
  title: z.string().trim().min(1).max(120),
  url: z.url().startsWith('https://', 'Links must start with https://'),
});

export const newSubtaskSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  ownerId: objectIdSchema.nullable().optional(),
  estimateMinutes: minutesSchema.nullable().optional(),
  required: z.boolean().optional(),
});
export type NewSubtaskInput = z.infer<typeof newSubtaskSchema>;

export const updateSubtaskSchema = newSubtaskSchema
  .extend({ done: z.boolean(), order: z.number().int().min(0).max(999) })
  .partial();
export type UpdateSubtaskInput = z.infer<typeof updateSubtaskSchema>;

const taskFields = {
  title: z.string().trim().min(2, 'Give the task a title').max(200),
  description: z.string().trim().max(20_000).nullable(),
  departmentId: objectIdSchema,
  siteId: objectIdSchema.nullable(),
  ownerId: objectIdSchema,
  reviewerId: objectIdSchema.nullable(),
  priority: z.enum(TASK_PRIORITIES),
  estimateMinutes: minutesSchema.nullable(),
  startDay: localDaySchema.nullable(),
  dueDay: localDaySchema.nullable(),
  links: z.array(taskLinkSchema).max(20),
  blockedByTaskId: objectIdSchema.nullable(),
};

/** TASK-01. Subtasks may be given as lines of text (one per line) or as objects. */
export const createTaskSchema = z
  .strictObject({
    ...taskFields,
    description: taskFields.description.optional(),
    siteId: taskFields.siteId.optional(),
    reviewerId: taskFields.reviewerId.optional(),
    priority: taskFields.priority.default('normal'),
    estimateMinutes: taskFields.estimateMinutes.optional(),
    startDay: taskFields.startDay.optional(),
    dueDay: taskFields.dueDay.optional(),
    links: taskFields.links.default([]),
    blockedByTaskId: taskFields.blockedByTaskId.optional(),
    subtasks: z.array(newSubtaskSchema).max(50).default([]),
    sopId: objectIdSchema.nullable().optional(),
  })
  .refine((task) => !task.startDay || !task.dueDay || task.startDay <= task.dueDay, {
    path: ['dueDay'],
    message: 'Due date is before the start date',
  });
export type CreateTaskInput = z.input<typeof createTaskSchema>;

export const updateTaskSchema = z.strictObject(taskFields).partial();
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

export const taskActionSchema = z.strictObject({
  action: z.enum(TASK_ACTIONS),
  note: z.string().trim().max(5000).optional(),
});
export type TaskActionInput = z.infer<typeof taskActionSchema>;

/** GET /tasks filters. `scope=mine` means tasks I own, review or have a subtask on. */
export const listTasksQuerySchema = z.strictObject({
  scope: z.enum(['mine', 'all']).default('all'),
  departmentId: objectIdSchema.optional(),
  siteId: objectIdSchema.optional(),
  ownerId: objectIdSchema.optional(),
  reviewerId: objectIdSchema.optional(),
  status: z
    .string()
    .transform((value) => value.split(',').filter(Boolean))
    .pipe(z.array(z.enum(TASK_STATUSES)))
    .optional(),
  archived: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default(false),
  search: z.string().trim().max(100).optional(),
  dueFrom: localDaySchema.optional(),
  dueTo: localDaySchema.optional(),
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

/** TASK-14 */
export const bulkTaskSchema = z.strictObject({
  taskIds: z.array(objectIdSchema).min(1).max(100),
  set: z
    .strictObject({
      ownerId: objectIdSchema,
      dueDay: localDaySchema.nullable(),
      action: z.enum(TASK_ACTIONS),
    })
    .partial()
    .refine((set) => Object.keys(set).length > 0, 'Choose something to change'),
});
export type BulkTaskInput = z.infer<typeof bulkTaskSchema>;

/** TASK-11: the Owner types DELETE to confirm. */
export const deleteTaskSchema = z.strictObject({ confirm: z.literal('DELETE', 'Type DELETE to confirm') });

/** GET /day */
export const dayQuerySchema = z.strictObject({ day: localDaySchema.optional() });

/** PUT /day/order (DAY-09) */
export const dayOrderSchema = z.strictObject({
  day: localDaySchema,
  taskIds: z.array(objectIdSchema).max(200),
});
export type DayOrderInput = z.infer<typeof dayOrderSchema>;

/** GET /boards/:departmentId: the timeline window (BOARD-02). */
export const boardQuerySchema = z.strictObject({
  from: localDaySchema.optional(),
  to: localDaySchema.optional(),
});
