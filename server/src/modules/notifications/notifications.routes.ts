/** /api/v1/notifications */
import { listNotificationsQuerySchema, markReadSchema } from '@geekos/shared';
import { Router } from 'express';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import { listNotifications, markRead, toNotificationView, unreadCount } from './notifications.service';

const schemas = { list: { query: listNotificationsQuerySchema }, read: { body: markReadSchema } };

export function notificationsRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.list), async (req, res) => {
    const page = await listNotifications(actorOf(req), validated(req, schemas.list).query);
    res.json({ ...page, items: page.items.map(toNotificationView) });
  });
  router.get('/unread-count', async (req, res) => {
    res.json({ unread: await unreadCount(actorOf(req)) });
  });
  router.post('/read', validate(schemas.read), async (req, res) => {
    await markRead(actorOf(req), validated(req, schemas.read).body.ids);
    res.status(204).end();
  });
  return router;
}
