import { z } from 'zod';
import { SITE_HEALTH } from '../constants/growth';
import { localDaySchema, objectIdSchema } from './common';

const count = z.number().int().min(0).max(10_000_000);

/** SITE-01: one site's numbers for one week (the week is named by its first day). */
export const siteWeekSchema = z.strictObject({
  weekStartDay: localDaySchema,
  sessions: count.nullable().default(null),
  orders: count.nullable().default(null),
  leads: count.nullable().default(null),
  note: z.string().trim().max(1000).nullable().default(null),
  health: z.enum(SITE_HEALTH).optional(),
});
export type SiteWeekInput = z.input<typeof siteWeekSchema>;

export const siteWeeksQuerySchema = z.strictObject({
  weekStartDay: localDaySchema.optional(),
  departmentId: objectIdSchema.optional(),
});

/** DAY-07: a person's customer service numbers for a day. */
export const csLogSchema = z.strictObject({
  day: localDaySchema,
  chats: count,
  firstReplyMinutes: z.number().min(0).max(1440).nullable().default(null),
  ordersConfirmed: count.default(0),
  complaints: count.default(0),
});
export type CsLogInput = z.input<typeof csLogSchema>;

export const csWeekQuerySchema = z.strictObject({ weekStartDay: localDaySchema.optional() });
