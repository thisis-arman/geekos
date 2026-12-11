/** /api/v1/sops, /api/v1/templates, /api/v1/notes */
import {
  listNotesQuerySchema,
  noteSchema,
  noteToTasksSchema,
  objectIdSchema,
  sopSchema,
  templateSchema,
  useSopSchema,
} from '@geekos/shared';
import { Router } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { validate, validated } from '../../middleware/validate';
import { toTaskSummary } from '../tasks';
import * as library from './library.service';

const idParams = z.object({ id: objectIdSchema });
const schemas = {
  byId: { params: idParams },
  sop: { body: sopSchema },
  sopUpdate: { params: idParams, body: sopSchema },
  sopVersion: { params: z.object({ id: objectIdSchema, version: z.coerce.number().int().min(1) }) },
  useSop: { params: idParams, body: useSopSchema },
  template: { body: templateSchema },
  templateUpdate: { params: idParams, body: templateSchema },
  notes: { query: listNotesQuerySchema },
  note: { body: noteSchema },
  noteUpdate: { params: idParams, body: noteSchema },
  noteTasks: { params: idParams, body: noteToTasksSchema },
};

export function sopsRouter(): Router {
  const router = Router();
  router.get('/', async (req, res) => {
    res.json((await library.listSops(actorOf(req))).map(library.toSopSummary));
  });
  router.post('/', validate(schemas.sop), async (req, res) => {
    const actor = actorOf(req);
    const sop = await library.createSop(actor, validated(req, schemas.sop).body);
    res.status(201).json(await library.getSop(actor, sop._id.toString()));
  });
  router.get('/:id', validate(schemas.byId), async (req, res) => {
    res.json(await library.getSop(actorOf(req), validated(req, schemas.byId).params.id));
  });
  router.put('/:id', validate(schemas.sopUpdate), async (req, res) => {
    const actor = actorOf(req);
    const { params, body } = validated(req, schemas.sopUpdate);
    await library.updateSop(actor, params.id, body);
    res.json(await library.getSop(actor, params.id));
  });
  router.delete('/:id', validate(schemas.byId), async (req, res) => {
    await library.deleteSop(actorOf(req), validated(req, schemas.byId).params.id);
    res.status(204).end();
  });
  router.get('/:id/versions/:version', validate(schemas.sopVersion), async (req, res) => {
    const { params } = validated(req, schemas.sopVersion);
    res.json(await library.sopVersion(actorOf(req), params.id, params.version));
  });
  router.post('/:id/use', validate(schemas.useSop), async (req, res) => {
    const actor = actorOf(req);
    const { params, body } = validated(req, schemas.useSop);
    res.status(201).json(toTaskSummary(await library.useSop(actor, params.id, body)));
  });
  return router;
}

export function templatesRouter(): Router {
  const router = Router();
  router.get('/', async (req, res) => {
    const actor = actorOf(req);
    res.json((await library.listTemplates()).map((template) => library.toTemplateView(actor, template)));
  });
  router.post('/', validate(schemas.template), async (req, res) => {
    const actor = actorOf(req);
    res
      .status(201)
      .json(
        library.toTemplateView(
          actor,
          await library.saveTemplate(actor, null, validated(req, schemas.template).body),
        ),
      );
  });
  router.put('/:id', validate(schemas.templateUpdate), async (req, res) => {
    const actor = actorOf(req);
    const { params, body } = validated(req, schemas.templateUpdate);
    res.json(library.toTemplateView(actor, await library.saveTemplate(actor, params.id, body)));
  });
  router.delete('/:id', validate(schemas.byId), async (req, res) => {
    await library.deleteTemplate(actorOf(req), validated(req, schemas.byId).params.id);
    res.status(204).end();
  });
  router.post('/:id/create-now', validate(schemas.byId), async (req, res) => {
    const actor = actorOf(req);
    res
      .status(201)
      .json(toTaskSummary(await library.createFromTemplate(actor, validated(req, schemas.byId).params.id)));
  });
  return router;
}

export function notesRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.notes), async (req, res) => {
    const actor = actorOf(req);
    res.json(
      (await library.listNotes(actor, validated(req, schemas.notes).query.filter)).map((note) =>
        library.toNoteView(actor, note),
      ),
    );
  });
  router.post('/', validate(schemas.note), async (req, res) => {
    const actor = actorOf(req);
    res
      .status(201)
      .json(
        library.toNoteView(actor, await library.saveNote(actor, null, validated(req, schemas.note).body)),
      );
  });
  router.put('/:id', validate(schemas.noteUpdate), async (req, res) => {
    const actor = actorOf(req);
    const { params, body } = validated(req, schemas.noteUpdate);
    res.json(library.toNoteView(actor, await library.saveNote(actor, params.id, body)));
  });
  router.delete('/:id', validate(schemas.byId), async (req, res) => {
    await library.deleteNote(actorOf(req), validated(req, schemas.byId).params.id);
    res.status(204).end();
  });
  router.post('/:id/tasks', validate(schemas.noteTasks), async (req, res) => {
    const actor = actorOf(req);
    const { params, body } = validated(req, schemas.noteTasks);
    const tasks = await library.tasksFromNote(actor, params.id, body);
    res.status(201).json({ created: tasks.length });
  });
  return router;
}
