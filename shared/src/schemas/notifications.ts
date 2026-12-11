import { z } from 'zod';
import { objectIdSchema } from './common';

export const listNotificationsQuerySchema = z.strictObject({
  cursor: objectIdSchema.optional(),
  unreadOnly: z.enum(['true', 'false']).optional(),
});

/** Mark some notifications read, or all of them when ids is left out. */
export const markReadSchema = z.strictObject({ ids: z.array(objectIdSchema).max(200).optional() });

export const searchQuerySchema = z.strictObject({ q: z.string().trim().min(1).max(100) });

/** PLUS-02: a browser's push subscription (from PushSubscription.toJSON()). */
export const pushSubscriptionSchema = z.strictObject({
  endpoint: z.url().startsWith('https://'),
  expirationTime: z.number().nullable().optional(),
  keys: z.strictObject({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});
export const pushUnsubscribeSchema = z.strictObject({ endpoint: z.url() });
