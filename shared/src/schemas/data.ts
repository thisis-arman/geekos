/**
 * Data safety (DATA-01–05): the recycle bin, restore confirmation and the one-time import file.
 */
import { z } from 'zod';
import { ROLES } from '../constants/roles';
import { emailSchema } from './auth';
import { localDaySchema, objectIdSchema } from './common';

/** Things that can be deleted and brought back within 30 days (DATA-04). */
export const TRASH_KINDS = ['task', 'comment', 'time_entry', 'lead', 'sop', 'template', 'note'] as const;
export type TrashKind = (typeof TRASH_KINDS)[number];

export const trashItemParamsSchema = z.strictObject({ kind: z.enum(TRASH_KINDS), id: objectIdSchema });

/** The word the Owner types before a restore replaces the data (DATA-02). */
export const RESTORE_WORD = 'RESTORE';

const departmentCode = z.string().trim().toUpperCase().min(2).max(4);

/**
 * The one-time import (DATA-05), format `geekos-import` v1. Rows are matched on natural keys
 * (department code, email, domain, task title + department + due day), so running it twice
 * adds nothing the second time. See docs/07-runbook.md for an example.
 */
export const importFileSchema = z.strictObject({
  format: z.literal('geekos-import'),
  version: z.literal(1),
  departments: z
    .array(
      z.strictObject({
        code: departmentCode,
        name: z.string().trim().min(2).max(60),
        color: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .default('#64748b'),
      }),
    )
    .default([]),
  people: z
    .array(
      z.strictObject({
        name: z.string().trim().min(2).max(80),
        email: emailSchema,
        role: z.enum(ROLES).default('member'),
        departmentCode: departmentCode.optional(),
        title: z.string().trim().max(80).optional(),
        weeklyMinutes: z.number().int().min(0).max(4800).optional(),
        workDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
        annualLeaveDays: z.number().int().min(0).max(60).optional(),
      }),
    )
    .default([]),
  sites: z
    .array(
      z.strictObject({
        domain: z.string().trim().toLowerCase().min(3).max(120),
        departmentCode,
        ownerEmail: emailSchema.optional(),
        isClient: z.boolean().default(false),
        clientName: z.string().trim().max(80).optional(),
      }),
    )
    .default([]),
  tasks: z
    .array(
      z.strictObject({
        title: z.string().trim().min(2).max(200),
        departmentCode,
        ownerEmail: emailSchema,
        reviewerEmail: emailSchema.optional(),
        dueDay: localDaySchema.optional(),
        estimateMinutes: z.number().int().min(1).max(10_000).optional(),
        description: z.string().trim().max(20_000).optional(),
        done: z.boolean().default(false),
      }),
    )
    .default([]),
});
export type ImportFile = z.infer<typeof importFileSchema>;
