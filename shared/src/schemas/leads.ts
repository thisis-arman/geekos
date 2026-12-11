import { z } from 'zod';
import { CURRENCIES } from '../constants/money';
import { LEAD_STAGE_OUTCOMES } from '../constants/growth';
import { localDaySchema, objectIdSchema } from './common';

const text = (max: number) => z.string().trim().max(max).nullable().default(null);

/** LEAD-02: a department's stages, in order. Keys are stable; labels can change. */
export const pipelineSchema = z.strictObject({
  stages: z
    .array(
      z.strictObject({
        key: z
          .string()
          .trim()
          .regex(/^[a-z0-9_]{1,30}$/, 'Use lowercase letters, numbers and _'),
        label: z.string().trim().min(1).max(40),
        outcome: z.enum(LEAD_STAGE_OUTCOMES),
      }),
    )
    .min(2)
    .max(12)
    .refine(
      (stages) => new Set(stages.map((stage) => stage.key)).size === stages.length,
      'Stage keys must be different',
    )
    .refine((stages) => stages.some((stage) => stage.outcome === 'open'), 'Keep at least one open stage'),
});

/** LEAD-01 */
export const leadSchema = z.strictObject({
  departmentId: objectIdSchema,
  siteId: objectIdSchema.nullable().default(null),
  receivedDay: localDaySchema,
  customer: z.strictObject({
    name: z.string().trim().min(1).max(120),
    phone: text(40),
    email: z.email().nullable().default(null),
  }),
  area: text(120),
  job: text(300),
  value: z
    .strictObject({ amount: z.number().min(0).max(100_000_000), currency: z.enum(CURRENCIES) })
    .nullable()
    .default(null),
  partner: text(120),
  stageKey: z.string().trim().min(1).max(30),
  ownerId: objectIdSchema.nullable().default(null),
  followUpDay: localDaySchema.nullable().default(null),
  note: text(2000),
});
export type LeadInput = z.input<typeof leadSchema>;
/** A PATCH changes only the fields sent (no defaults, so nothing is wiped by accident). */
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
export const updateLeadSchema = z.strictObject({
  siteId: objectIdSchema.nullable().optional(),
  receivedDay: localDaySchema.optional(),
  customer: z
    .strictObject({
      name: z.string().trim().min(1).max(120),
      phone: optionalText(40),
      email: z.email().nullable().optional(),
    })
    .optional(),
  area: optionalText(120),
  job: optionalText(300),
  value: z
    .strictObject({ amount: z.number().min(0).max(100_000_000), currency: z.enum(CURRENCIES) })
    .nullable()
    .optional(),
  partner: optionalText(120),
  stageKey: z.string().trim().min(1).max(30).optional(),
  ownerId: objectIdSchema.nullable().optional(),
  followUpDay: localDaySchema.nullable().optional(),
  note: optionalText(2000),
});
export type UpdateLeadInput = z.input<typeof updateLeadSchema>;

export const LEAD_FILTERS = ['month', 'open', 'won', 'lost', 'all'] as const;
export type LeadFilter = (typeof LEAD_FILTERS)[number];

/** LEAD-04 */
export const listLeadsQuerySchema = z.strictObject({
  departmentId: objectIdSchema.optional(),
  filter: z.enum(LEAD_FILTERS).default('month'),
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
  q: z.string().trim().max(100).optional(),
});
export type ListLeadsQuery = z.infer<typeof listLeadsQuerySchema>;
