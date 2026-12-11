/**
 * Sends notifications (PLUS-01). Each person chooses, per type, whether it shows in the app,
 * arrives by email, or pushes to their phone. Push is plugged in by checkpoint 14.
 */
import {
  DEFAULT_CHANNELS,
  type NotificationChannel,
  type NotificationPage,
  type NotificationType,
} from '@geekos/shared';
import { type Types } from 'mongoose';
import { env } from '../../config/env';
import { emailLayout, sendMail } from '../../lib/mailer';
import { logger } from '../../lib/logger';
import { oid } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { User, type UserDoc } from '../people/user.model';
import { Notification, type NotificationDoc } from './notification.model';

export interface NotifyInput {
  userIds: Types.ObjectId[];
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  actorId?: Types.ObjectId;
  /** Per-recipient key; the recipient id is appended automatically. */
  dedupeKey?: string;
}

export type PushSender = (user: UserDoc, notification: NotificationDoc) => Promise<void>;
let pushSender: PushSender | null = null;
/** Checkpoint 14 plugs in web push here. */
export function setPushSender(sender: PushSender | null): void {
  pushSender = sender;
}

export function wants(
  user: Pick<UserDoc, 'notificationPrefs'>,
  type: NotificationType,
  channel: NotificationChannel,
): boolean {
  return user.notificationPrefs?.[type]?.[channel] ?? DEFAULT_CHANNELS[type][channel];
}

function isDuplicate(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
}

/** Sends one notification to each active recipient on the channels they chose. */
export async function notify(input: NotifyInput): Promise<number> {
  const users = await User.find({ _id: { $in: input.userIds }, status: 'active' }).lean();
  let sent = 0;
  const emails: Parameters<typeof sendMail>[0] = [];
  for (const user of users) {
    let doc: NotificationDoc;
    try {
      doc = (
        await Notification.create({
          userId: user._id,
          type: input.type,
          title: input.title,
          body: input.body ?? '',
          link: input.link ?? null,
          actorId: input.actorId ?? null,
          dedupeKey: input.dedupeKey ? `${input.dedupeKey}:${user._id.toString()}` : null,
          // Someone who turned the app channel off still gets the record (for push and email
          // history), but it never shows as unread.
          readAt: wants(user, input.type, 'inApp') ? null : new Date(),
        })
      ).toObject();
    } catch (error) {
      if (isDuplicate(error)) continue;
      throw error;
    }
    sent += 1;
    if (wants(user, input.type, 'email')) {
      const url = input.link ? `${env().APP_URL}${input.link}` : env().APP_URL;
      emails.push({
        to: user.email,
        subject: input.title,
        text: `${input.body ?? ''}\n\n${url}`,
        html: emailLayout(input.title, input.body ? [input.body] : [], { label: 'Open in GeekOS', url }),
      });
    }
    if (pushSender && wants(user, input.type, 'push')) {
      await pushSender(user, doc).catch((error: unknown) => logger.warn({ err: error }, 'push failed'));
    }
  }
  await sendMail(emails);
  return sent;
}

export async function listNotifications(
  actor: Actor,
  query: { cursor?: string; unreadOnly?: 'true' | 'false' },
): Promise<{ items: NotificationDoc[]; unread: number; nextCursor: string | null }> {
  const PAGE = 30;
  const filter = {
    userId: actor._id,
    ...(query.unreadOnly === 'true' ? { readAt: null } : {}),
    ...(query.cursor ? { _id: { $lt: oid(query.cursor) } } : {}),
  };
  const [items, unread] = await Promise.all([
    Notification.find(filter)
      .sort({ _id: -1 })
      .limit(PAGE + 1)
      .lean(),
    unreadCount(actor),
  ]);
  const more = items.length > PAGE;
  const page = items.slice(0, PAGE);
  return { items: page, unread, nextCursor: more ? (page.at(-1)?._id.toString() ?? null) : null };
}

export function unreadCount(actor: Actor): Promise<number> {
  return Notification.countDocuments({ userId: actor._id, readAt: null });
}

export async function markRead(actor: Actor, ids?: string[]): Promise<void> {
  await Notification.updateMany(
    { userId: actor._id, readAt: null, ...(ids ? { _id: { $in: ids.map(oid) } } : {}) },
    { $set: { readAt: new Date() } },
  );
}

export function toNotificationView(doc: NotificationDoc): NotificationPage['items'][number] {
  return {
    id: doc._id.toString(),
    type: doc.type,
    title: doc.title,
    body: doc.body,
    link: doc.link,
    actorId: doc.actorId?.toString() ?? null,
    read: doc.readAt !== null,
    createdAt: doc.createdAt.toISOString(),
  };
}
