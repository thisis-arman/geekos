import { z } from 'zod';
import { CURRENCIES } from '../constants/money';
import { SITE_HEALTH } from '../constants/growth';
import { DEPARTMENT_CODE_PATTERN } from '../constants/tasks';
import { localDaySchema, objectIdSchema, timeZoneSchema } from './common';

export const hexColorSchema = z.string().regex(/^#[0-9a-f]{6}$/i, 'Use a colour like #7c5cff');

const weekdaysSchema = z
  .array(z.number().int().min(0).max(6))
  .max(6)
  .refine((days) => new Set(days).size === days.length, 'Each day once');

/** ORG-01, ORG-06. Owner only. */
export const updateSettingsSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(80),
    logoUrl: z.url().startsWith('https://').nullable(),
    defaultTimeZone: timeZoneSchema,
    weekendDays: weekdaysSchema,
    hoursPerDay: z.number().min(1).max(24),
    monthlyCostHours: z.number().int().min(1).max(400),
    leadCurrency: z.enum(CURRENCIES),
    payrollCurrency: z.enum(CURRENCIES),
    timerCapMinutes: z
      .number()
      .int()
      .min(30)
      .max(24 * 60),
    idlePromptMinutes: z
      .number()
      .int()
      .min(10)
      .max(8 * 60),
    timeEntryLockHours: z
      .number()
      .int()
      .min(1)
      .max(24 * 14),
    checkinReminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM'),
    /** PLUS-05: when the morning email goes out, company time. */
    digestTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM'),
    /** LEAVE-03: unused annual days that move to next year. */
    leaveCarryOverDays: z.number().int().min(0).max(30),
    companyTarget: z
      .strictObject({
        current: z.string().trim().max(120),
        target: z.string().trim().max(120),
        note: z.string().trim().max(500),
      })
      .nullable(),
  })
  .partial();
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

/** ORG-02 */
export const departmentSchema = z.strictObject({
  name: z.string().trim().min(2).max(60),
  code: z.string().trim().toUpperCase().regex(DEPARTMENT_CODE_PATTERN, '2–4 capital letters, e.g. VG'),
  color: hexColorSchema,
  leadId: objectIdSchema.nullable().optional(),
  order: z.number().int().min(0).max(999).optional(),
});
export type DepartmentInput = z.infer<typeof departmentSchema>;
export const updateDepartmentSchema = departmentSchema.partial();

const domainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((value) => value.replace(/^https?:\/\//, '').replace(/\/.*$/, ''))
  .pipe(z.string().regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, 'Enter a domain like homecore.ae'));

/** ORG-03 */
export const siteSchema = z.strictObject({
  domain: domainSchema,
  departmentId: objectIdSchema,
  ownerId: objectIdSchema.nullable().optional(),
  isClient: z.boolean().default(false),
  clientName: z.string().trim().max(80).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  active: z.boolean().default(true),
});
export type SiteInput = z.infer<typeof siteSchema>;
export const updateSiteSchema = z
  .strictObject({
    domain: domainSchema,
    departmentId: objectIdSchema,
    ownerId: objectIdSchema.nullable(),
    isClient: z.boolean(),
    clientName: z.string().trim().max(80).nullable(),
    note: z.string().trim().max(500).nullable(),
    active: z.boolean(),
  })
  .partial();

/** BOARD-07: Leads change site health from their board. */
export const siteHealthSchema = z.strictObject({ health: z.enum(SITE_HEALTH) });

/** ORG-04 */
export const holidaySchema = z.strictObject({
  day: localDaySchema,
  name: z.string().trim().min(2).max(80),
  scope: z.string().trim().min(1).max(40).default('all'),
});
export type HolidayInput = z.infer<typeof holidaySchema>;

export const dayRangeQuerySchema = z
  .strictObject({ from: localDaySchema, to: localDaySchema })
  .refine((range) => range.from <= range.to, { message: '"from" must be before "to"', path: ['to'] });
