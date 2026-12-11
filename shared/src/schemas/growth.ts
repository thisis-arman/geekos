import { z } from 'zod';
import { SCORECARD_STATUSES } from '../constants/growth';
import { isLocalMonth } from '../domain/month';
import { localDaySchema, objectIdSchema } from './common';

export const localMonthSchema = z.string().refine(isLocalMonth, 'Must be a month like 2026-12');

export const measureSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  target: z.string().trim().min(1).max(60),
  actual: z.string().trim().max(60).nullable().default(null),
  unit: z.string().trim().max(20).nullable().default(null),
  status: z.enum(SCORECARD_STATUSES).default('on_track'),
  note: z.string().trim().max(500).nullable().default(null),
});

/** GOAL-01: the whole month's measures are saved together, in order. */
export const scorecardSchema = z.strictObject({ measures: z.array(measureSchema).max(20) });
export type ScorecardInput = z.input<typeof scorecardSchema>;

export const scorecardParamsSchema = z.object({ userId: objectIdSchema, period: localMonthSchema });

export const oneOnOneSchema = z.strictObject({
  userId: objectIdSchema,
  metOnDay: localDaySchema,
  goingWell: z.string().trim().max(5000).default(''),
  toWorkOn: z.string().trim().max(5000).default(''),
  actions: z
    .array(
      z.strictObject({
        text: z.string().trim().min(1).max(300),
        taskId: objectIdSchema.nullable().default(null),
      }),
    )
    .max(20)
    .default([]),
  nextOnDay: localDaySchema.nullable().default(null),
});
export type OneOnOneInput = z.input<typeof oneOnOneSchema>;
