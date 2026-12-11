/** /api/v1/checkins and /api/v1/attendance */
import { attendanceQuerySchema, checkinSchema, feedQuerySchema } from '@geekos/shared';
import { Router } from 'express';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import { attendance, feed, myCheckin, saveCheckin, toCheckinView } from './checkins.service';

const schemas = {
  save: { body: checkinSchema },
  feed: { query: feedQuerySchema },
  attendance: { query: attendanceQuerySchema },
};

export function checkinsRouter(): Router {
  const router = Router();
  router.get('/me', async (req, res) => {
    res.json(await myCheckin(actorOf(req)));
  });
  router.put('/me', validate(schemas.save), async (req, res) => {
    res.json(toCheckinView(await saveCheckin(actorOf(req), validated(req, schemas.save).body)));
  });
  router.get('/feed', validate(schemas.feed), async (req, res) => {
    res.json(await feed(actorOf(req), validated(req, schemas.feed).query));
  });
  return router;
}

export function attendanceRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.attendance), async (req, res) => {
    res.json(await attendance(actorOf(req), validated(req, schemas.attendance).query));
  });
  return router;
}
