import { z } from 'zod';
import { localDaySchema, objectIdSchema } from './common';

export const checkinSchema = z.strictObject({
  doneText: z.string().trim().max(3000).default(''),
  todayText: z.string().trim().min(1, 'Say what you will do today').max(3000),
  blockers: z.string().trim().max(2000).default(''),
});
export type CheckinInput = z.input<typeof checkinSchema>;

export const feedQuerySchema = z.strictObject({
  day: localDaySchema.optional(),
  departmentId: objectIdSchema.optional(),
});
export const attendanceQuerySchema = z.strictObject({
  weekStart: localDaySchema.optional(),
  departmentId: objectIdSchema.optional(),
});
