/** /api/v1/leads and /api/v1/lead-pipelines */
import {
  leadSchema,
  listLeadsQuerySchema,
  objectIdSchema,
  pipelineSchema,
  updateLeadSchema,
} from '@geekos/shared';
import express, { Router } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { requireAuth } from '../../middleware/authenticate';
import { validate, validated } from '../../middleware/validate';
import { checkWebhookSecret, intakeLead } from './leads.intake';
import * as leads from './leads.service';

const idParams = z.object({ id: objectIdSchema });
const schemas = {
  list: { query: listLeadsQuerySchema },
  month: {
    query: z.strictObject({
      departmentId: objectIdSchema.optional(),
      month: z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
        .optional(),
    }),
  },
  create: { body: leadSchema },
  update: { params: idParams, body: updateLeadSchema },
  byId: { params: idParams },
  pipeline: { params: z.object({ departmentId: objectIdSchema }) },
  savePipeline: { params: z.object({ departmentId: objectIdSchema }), body: pipelineSchema },
};

export function leadsRouter(): Router {
  const router = Router();
  // LEAD-06: website forms. No sign-in; the shared secret is the key. Mounted before requireAuth.
  router.post('/webhook', express.urlencoded({ extended: true, limit: '20kb' }), async (req, res) => {
    checkWebhookSecret(String(req.query.key ?? req.get('x-lead-secret') ?? ''));
    const lead = await intakeLead(String(req.query.site ?? ''), req.body);
    res.status(201).json({ id: lead._id.toString() });
  });
  router.use(requireAuth());
  router.get('/', validate(schemas.list), async (req, res) => {
    res.json(await leads.listLeads(actorOf(req), validated(req, schemas.list).query));
  });
  router.get('/month', validate(schemas.month), async (req, res) => {
    const { query } = validated(req, schemas.month);
    res.json(await leads.leadMonth(actorOf(req), query.departmentId, query.month));
  });
  router.get('/export.csv', validate(schemas.list), async (req, res) => {
    const csv = await leads.leadsCsv(actorOf(req), validated(req, schemas.list).query);
    res.type('text/csv; charset=utf-8').attachment(csv.filename).send(csv.body);
  });
  router.post('/', validate(schemas.create), async (req, res) => {
    res.status(201).json(await leads.createLead(actorOf(req), validated(req, schemas.create).body));
  });
  router.patch('/:id', validate(schemas.update), async (req, res) => {
    const { params, body } = validated(req, schemas.update);
    res.json(await leads.updateLead(actorOf(req), params.id, body));
  });
  router.delete('/:id', validate(schemas.byId), async (req, res) => {
    await leads.deleteLead(actorOf(req), validated(req, schemas.byId).params.id);
    res.status(204).end();
  });
  return router;
}

export function leadPipelinesRouter(): Router {
  const router = Router();
  router.get('/:departmentId', validate(schemas.pipeline), async (req, res) => {
    res.json(await leads.getPipeline(actorOf(req), validated(req, schemas.pipeline).params.departmentId));
  });
  router.put('/:departmentId', validate(schemas.savePipeline), async (req, res) => {
    const { params, body } = validated(req, schemas.savePipeline);
    res.json(await leads.savePipeline(actorOf(req), params.departmentId, body.stages));
  });
  return router;
}
