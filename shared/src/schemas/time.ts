import { z } from 'zod';
import { localDaySchema, objectIdSchema } from './common';

/** An idempotency key from the client, so a repeated tap never acts twice. */
const requestIdSchema = z.string().trim().min(8).max(64);

/** TIME-01, TIME-02 */
export const startTimerSchema = z.strictObject({
  taskId: objectIdSchema,
  subtaskId: objectIdSchema.nullable().optional(),
  requestId: requestIdSchema,
});
export type StartTimerInput = z.infer<typeof startTimerSchema>;

/** POST /timer/stop. "idle": nobody answered the "Still working?" prompt (TIME-04). */
export const stopTimerSchema = z.strictObject({ reason: z.enum(['manual', 'idle']).default('manual') });

/** TIME-05: manual log or quick add (+15 m, +30 m). The day may not be in the future. */
export const logTimeSchema = z.strictObject({
  taskId: objectIdSchema,
  subtaskId: objectIdSchema.nullable().optional(),
  minutes: z
    .number()
    .int()
    .min(1, 'At least 1 minute')
    .max(24 * 60),
  localDay: localDaySchema,
  note: z.string().trim().max(500).nullable().optional(),
  source: z.enum(['manual', 'quick_add']).default('manual'),
  requestId: requestIdSchema.optional(),
});
export type LogTimeInput = z.input<typeof logTimeSchema>;

/** TIME-06: after the lock only Owner or Admin may change an entry, and they must say why. */
export const updateTimeEntrySchema = z.strictObject({
  minutes: z
    .number()
    .int()
    .min(1)
    .max(24 * 60)
    .optional(),
  localDay: localDaySchema.optional(),
  note: z.string().trim().max(500).nullable().optional(),
  reason: z.string().trim().min(3).max(500).optional(),
});
export type UpdateTimeEntryInput = z.infer<typeof updateTimeEntrySchema>;

export const deleteTimeEntrySchema = z.strictObject({ reason: z.string().trim().min(3).max(500).optional() });

export const listTimeEntriesQuerySchema = z.strictObject({
  userId: objectIdSchema.optional(),
  taskId: objectIdSchema.optional(),
  from: localDaySchema,
  to: localDaySchema,
});
export type ListTimeEntriesQuery = z.infer<typeof listTimeEntriesQuerySchema>;
