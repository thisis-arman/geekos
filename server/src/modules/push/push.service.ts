/**
 * Web push (PLUS-02). Works only when VAPID keys are set; otherwise phone alerts are simply
 * off and the app says so. Subscriptions the push service no longer knows (404/410) are removed.
 */
import webpush from 'web-push';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { type Actor } from '../../types/actor';
import { type UserDoc } from '../people/user.model';
import { type NotificationDoc } from '../notifications/notification.model';
import { PushSubscription } from './pushSubscription.model';

let configured: boolean | null = null;

export function pushPublicKey(): string | null {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = env();
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) return null;
  if (configured === null) {
    webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
    configured = true;
  }
  return VAPID_PUBLIC_KEY;
}

export async function subscribe(
  actor: Actor,
  input: { endpoint: string; keys: { p256dh: string; auth: string } },
  userAgent: string | undefined,
): Promise<void> {
  // An endpoint belongs to one browser; if someone else signs in there, it moves to them.
  await PushSubscription.findOneAndUpdate(
    { endpoint: input.endpoint },
    { $set: { userId: actor._id, keys: input.keys, userAgent: userAgent?.slice(0, 300) ?? null } },
    { upsert: true },
  );
}

export async function unsubscribe(actor: Actor, endpoint: string): Promise<void> {
  await PushSubscription.deleteOne({ endpoint, userId: actor._id });
}

/** Sends a notification to every browser the person turned alerts on in. */
export async function sendPush(
  user: Pick<UserDoc, '_id'>,
  notification: Pick<NotificationDoc, 'title' | 'body' | 'link' | 'type'>,
): Promise<void> {
  if (!pushPublicKey()) return;
  const payload = JSON.stringify({
    title: notification.title,
    body: notification.body,
    link: notification.link ?? '/',
    tag: notification.type,
  });
  for (const subscription of await PushSubscription.find({ userId: user._id }).lean()) {
    try {
      await webpush.sendNotification({ endpoint: subscription.endpoint, keys: subscription.keys }, payload, {
        TTL: 3600,
      });
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await PushSubscription.deleteOne({ _id: subscription._id });
      else logger.warn({ err: error, status }, 'push failed');
    }
  }
}
