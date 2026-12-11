import { z } from 'zod';
import { MAX_MONTHLY_RUN_DAY, NOTE_KINDS, RECURRENCE_KINDS, SOP_STATUSES } from '../constants/library';
import { TASK_PRIORITIES } from '../constants/tasks';
import { localDaySchema, objectIdSchema } from './common';

const minutes = z
  .number()
  .int()
  .min(1)
  .max(60 * 40);

export const sopStepSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  required: z.boolean().default(false),
  estimateMinutes: minutes.nullable().optional(),
});

/** SOP-01 */
export const sopSchema = z.strictObject({
  title: z.string().trim().min(2, 'Give the SOP a title').max(200),
  category: z.string().trim().max(60).default('General'),
  departmentId: objectIdSchema.nullable().default(null),
  status: z.enum(SOP_STATUSES).default('draft'),
  summary: z.string().trim().max(1000).default(''),
  body: z.string().max(100_000).default(''),
  steps: z.array(sopStepSchema).max(50).default([]),
});
export type SopInput = z.input<typeof sopSchema>;

/** SOP-02: "Use as template" makes a task from the SOP's steps. */
export const useSopSchema = z.strictObject({
  departmentId: objectIdSchema,
  siteId: objectIdSchema.nullable().optional(),
  ownerId: objectIdSchema.optional(),
  dueDay: localDaySchema.nullable().optional(),
});
export type UseSopInput = z.infer<typeof useSopSchema>;

export const recurrenceSchema = z
  .strictObject({
    kind: z.enum(RECURRENCE_KINDS),
    weekday: z.number().int().min(0).max(6).optional(),
    monthDay: z.number().int().min(1).max(MAX_MONTHLY_RUN_DAY).optional(),
  })
  .refine((value) => value.kind !== 'weekly' || value.weekday !== undefined, {
    message: 'Pick a weekday',
    path: ['weekday'],
  })
  .refine((value) => value.kind !== 'monthly' || value.monthDay !== undefined, {
    message: 'Pick a day of the month',
    path: ['monthDay'],
  });
export type Recurrence = z.infer<typeof recurrenceSchema>;

/** TPL-01 */
export const templateSchema = z.strictObject({
  title: z.string().trim().min(2, 'Give the template a title').max(200),
  sopId: objectIdSchema.nullable().default(null),
  steps: z.array(sopStepSchema).max(50).default([]),
  departmentId: objectIdSchema,
  siteId: objectIdSchema.nullable().default(null),
  ownerId: objectIdSchema,
  reviewerId: objectIdSchema.nullable().default(null),
  priority: z.enum(TASK_PRIORITIES).default('normal'),
  estimateMinutes: minutes.nullable().default(null),
  recurrence: recurrenceSchema.default({ kind: 'none' }),
  active: z.boolean().default(true),
});
export type TemplateInput = z.input<typeof templateSchema>;

/** NOTE-01 */
export const noteSchema = z.strictObject({
  kind: z.enum(NOTE_KINDS).default('note'),
  title: z.string().trim().min(1, 'Give the note a title').max(200),
  body: z.string().max(50_000).default(''),
  url: z.url().startsWith('https://', 'Links must start with https://').nullable().default(null),
  pinned: z.boolean().default(false),
});
export type NoteInput = z.input<typeof noteSchema>;

export const listNotesQuerySchema = z.strictObject({
  filter: z.enum(['all', 'pinned', 'meeting', 'idea', 'link', 'mine']).default('all'),
});

/** NOTE-02: chosen lines of a meeting note become tasks. */
export const noteToTasksSchema = z.strictObject({
  lines: z.array(z.string().trim().min(2).max(200)).min(1).max(30),
  departmentId: objectIdSchema,
  ownerId: objectIdSchema,
  dueDay: localDaySchema.nullable().optional(),
});
