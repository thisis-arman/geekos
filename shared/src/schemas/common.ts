import { z } from 'zod';
import { isLocalDay, isValidTimeZone } from '../domain/localDay';

/** A MongoDB ObjectId as 24 hex characters. */
export const objectIdSchema = z.string().regex(/^[a-f0-9]{24}$/i, 'Must be a valid id');

/** A calendar day 'YYYY-MM-DD' (ADR 0003). */
export const localDaySchema = z.string().refine(isLocalDay, 'Must be a date like 2026-12-14');

/** An IANA time zone such as 'Asia/Dhaka'. */
export const timeZoneSchema = z.string().refine(isValidTimeZone, 'Must be a time zone like Asia/Dhaka');

/** Cursor pagination for every list endpoint: `?cursor=…&limit=50`. */
export const paginationQuerySchema = z.strictObject({
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
