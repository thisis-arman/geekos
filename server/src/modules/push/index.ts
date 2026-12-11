/** Push module: plugs web push into notifications and exposes subscribe/unsubscribe. */
import { pushSubscriptionSchema, pushUnsubscribeSchema } from '@geekos/shared';
import { Router } from 'express';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import { setPushSender } from '../notifications';
import { pushPublicKey, sendPush, subscribe, unsubscribe } from './push.service';

setPushSender(sendPush);

const schemas = { subscribe: { body: pushSubscriptionSchema }, unsubscribe: { body: pushUnsubscribeSchema } };

/** /api/v1/push */
export function pushRouter(): Router {
  const router = Router();
  router.get('/key', (_req, res) => {
    res.json({ publicKey: pushPublicKey() });
  });
  router.post('/subscriptions', validate(schemas.subscribe), async (req, res) => {
    await subscribe(actorOf(req), validated(req, schemas.subscribe).body, req.get('user-agent'));
    res.status(204).end();
  });
  router.delete('/subscriptions', validate(schemas.unsubscribe), async (req, res) => {
    await unsubscribe(actorOf(req), validated(req, schemas.unsubscribe).body.endpoint);
    res.status(204).end();
  });
  return router;
}
