/**
 * /api/v1/data: the recycle bin (Owner, Admin) and backups (Owner only). DATA-01–04.
 */
import { objectIdSchema, trashItemParamsSchema } from '@geekos/shared';
import express, { type Response, Router } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import * as backups from './backup.service';
import * as trash from './trash.service';

const schemas = {
  trashItem: { params: trashItemParamsSchema },
  backup: { params: z.object({ id: objectIdSchema }) },
};

function sendFile(res: Response, { file, filename }: { file: Buffer; filename: string }): void {
  res.set({
    'Content-Type': 'application/gzip',
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'no-store',
  });
  res.send(file);
}

export function dataRouter(): Router {
  const router = Router();
  router.get('/trash', async (req, res) => {
    res.json(await trash.listTrash(actorOf(req)));
  });
  router.post('/trash/:kind/:id/restore', validate(schemas.trashItem), async (req, res) => {
    const { params } = validated(req, schemas.trashItem);
    await trash.restoreFromTrash(actorOf(req), params.kind, params.id);
    res.status(204).end();
  });

  router.get('/backups', async (req, res) => {
    res.json(await backups.listBackups(actorOf(req)));
  });
  router.get('/backups/download', async (req, res) => {
    sendFile(res, await backups.downloadBackup(actorOf(req)));
  });
  router.get('/backups/:id/download', validate(schemas.backup), async (req, res) => {
    sendFile(res, await backups.downloadStoredBackup(actorOf(req), validated(req, schemas.backup).params.id));
  });
  // The file is the request body; the Owner's typed word comes in a header.
  router.post('/backups/restore', express.raw({ type: () => true, limit: '50mb' }), async (req, res) => {
    const file = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    res.json(await backups.restoreBackup(actorOf(req), file, String(req.get('x-confirm-restore') ?? '')));
  });
  return router;
}
