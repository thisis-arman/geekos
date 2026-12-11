import { z } from 'zod';
import { localDaySchema, objectIdSchema } from './common';

import { LEAVE_KINDS, LEAVE_STATUSES } from '../constants/rhythm';

/** LEAVE-01; `userId` lets an Owner or Admin book leave for someone else (LEAVE-02). */
export const requestLeaveSchema = z
  .strictObject({
    startDay: localDaySchema,
    endDay: localDaySchema,
    kind: z.enum(LEAVE_KINDS),
    note: z.string().trim().max(500).optional(),
    userId: objectIdSchema.optional(),
  })
  .refine((value) => value.endDay >= value.startDay, {
    message: 'The last day cannot be before the first day',
    path: ['endDay'],
  });
export type RequestLeaveInput = z.infer<typeof requestLeaveSchema>;

export const decideLeaveSchema = z.strictObject({
  decision: z.enum(['approve', 'decline']),
  note: z.string().trim().max(500).optional(),
});

export const listLeaveQuerySchema = z.strictObject({
  from: localDaySchema.optional(),
  to: localDaySchema.optional(),
  userId: objectIdSchema.optional(),
  status: z.enum(LEAVE_STATUSES).optional(),
});

export const leaveBalanceQuerySchema = z.strictObject({
  userId: objectIdSchema.optional(),
  year: z.coerce.number().int().min(2020).max(2100).optional(),
});
