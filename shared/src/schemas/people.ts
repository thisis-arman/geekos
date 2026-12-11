import { z } from 'zod';
import { CURRENCIES } from '../constants/money';
import { NOTIFICATION_TYPES } from '../constants/notifications';
import { ROLES } from '../constants/roles';
import { emailSchema, newPasswordSchema } from './auth';
import { localDaySchema, objectIdSchema, timeZoneSchema } from './common';

const workDaysSchema = z
  .array(z.number().int().min(0).max(6))
  .max(7)
  .refine((days) => new Set(days).size === days.length, 'Each day once');

/** Fields an Owner or Admin sets on a person (ORG-05, PPL-02). */
const personFields = {
  name: z.string().trim().min(2).max(80),
  email: emailSchema,
  role: z.enum(ROLES),
  title: z.string().trim().max(80).optional(),
  departmentId: objectIdSchema.nullable().optional(),
  timeZone: timeZoneSchema.optional(),
  weeklyMinutes: z
    .number()
    .int()
    .min(0)
    .max(80 * 60)
    .optional(),
  workDays: workDaysSchema.optional(),
  annualLeaveDays: z.number().int().min(0).max(60).optional(),
  holidayGroups: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  mission: z.string().trim().max(500).optional(),
  responsibilities: z.array(z.string().trim().min(1).max(200)).max(20).optional(),
};

export const createPersonSchema = z.strictObject({
  ...personFields,
  temporaryPassword: newPasswordSchema,
});
export type CreatePersonInput = z.infer<typeof createPersonSchema>;

export const updatePersonSchema = z.strictObject(personFields).partial();
export type UpdatePersonInput = z.infer<typeof updatePersonSchema>;

export const setTemporaryPasswordSchema = z.strictObject({ temporaryPassword: newPasswordSchema });

const channelPrefsSchema = z.strictObject({ inApp: z.boolean(), email: z.boolean(), push: z.boolean() });

/** What each person may change about themselves. */
export const updateMeSchema = z.strictObject({
  timeZone: timeZoneSchema.optional(),
  notificationPrefs: z.partialRecord(z.enum(NOTIFICATION_TYPES), channelPrefsSchema).optional(),
});
export type UpdateMeInput = z.infer<typeof updateMeSchema>;

export const moneySchema = z.strictObject({
  amount: z.number().min(0).max(100_000_000),
  currency: z.enum(CURRENCIES),
});

/** GRW-01: Owner only. Amounts are in major units on the wire, minor units in the database. */
export const compensationSchema = z.strictObject({
  salary: moneySchema.nullable(),
  salaryCap: moneySchema.nullable(),
  capByDay: localDaySchema.nullable(),
  growthNote: z.string().trim().max(2000).nullable(),
});
export type CompensationInput = z.infer<typeof compensationSchema>;

export const listPeopleQuerySchema = z.strictObject({
  status: z.enum(['active', 'inactive', 'all']).default('active'),
  departmentId: objectIdSchema.optional(),
});
