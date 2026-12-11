import { z } from 'zod';
import { localDaySchema, objectIdSchema } from './common';

/** CMD-02 / REP-*: a day range (at most a year) and an optional department. */
export const insightQuerySchema = z
  .strictObject({
    from: localDaySchema.optional(),
    to: localDaySchema.optional(),
    departmentId: objectIdSchema.optional(),
  })
  .refine((query) => !query.from || !query.to || query.from <= query.to, 'The start must be before the end');
export type InsightQuery = z.infer<typeof insightQuerySchema>;

export const clientReportQuerySchema = z.strictObject({
  siteId: objectIdSchema,
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Must be a month like 2026-12'),
});
