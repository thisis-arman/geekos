/** HTTP layer for people. Business rules live in people.service.ts. */
import {
  compensationSchema,
  createPersonSchema,
  listPeopleQuerySchema,
  objectIdSchema,
  setTemporaryPasswordSchema,
  updatePersonSchema,
} from '@geekos/shared';
import { type Request, type Response } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { validated } from '../../middleware/validate';
import { toCompensationView, toPersonSummary, toPersonView } from './people.serializer';
import * as people from './people.service';

const idParams = z.object({ id: objectIdSchema });

export const peopleSchemas = {
  list: { query: listPeopleQuerySchema },
  byId: { params: idParams },
  create: { body: createPersonSchema },
  update: { params: idParams, body: updatePersonSchema },
  temporaryPassword: { params: idParams, body: setTemporaryPasswordSchema },
  compensation: { params: idParams, body: compensationSchema },
};

export async function list(req: Request, res: Response) {
  const { query } = validated(req, peopleSchemas.list);
  res.json((await people.listPeople(actorOf(req), query)).map(toPersonSummary));
}

export async function get(req: Request, res: Response) {
  const { params } = validated(req, peopleSchemas.byId);
  res.json(toPersonView(await people.getPerson(actorOf(req), params.id)));
}

export async function create(req: Request, res: Response) {
  const { body } = validated(req, peopleSchemas.create);
  res.status(201).json(toPersonView(await people.createPerson(actorOf(req), body)));
}

export async function update(req: Request, res: Response) {
  const { params, body } = validated(req, peopleSchemas.update);
  res.json(toPersonView(await people.updatePerson(actorOf(req), params.id, body)));
}

export async function deactivate(req: Request, res: Response) {
  const { params } = validated(req, peopleSchemas.byId);
  res.json(toPersonView(await people.deactivatePerson(actorOf(req), params.id)));
}

export async function reactivate(req: Request, res: Response) {
  const { params } = validated(req, peopleSchemas.byId);
  res.json(toPersonView(await people.reactivatePerson(actorOf(req), params.id)));
}

export async function temporaryPassword(req: Request, res: Response) {
  const { params, body } = validated(req, peopleSchemas.temporaryPassword);
  await people.setTemporaryPassword(actorOf(req), params.id, body.temporaryPassword);
  res.status(204).end();
}

export async function getCompensation(req: Request, res: Response) {
  const { params } = validated(req, peopleSchemas.byId);
  res.json(toCompensationView(params.id, await people.getCompensation(actorOf(req), params.id)));
}

export async function putCompensation(req: Request, res: Response) {
  const { params, body } = validated(req, peopleSchemas.compensation);
  res.json(toCompensationView(params.id, await people.setCompensation(actorOf(req), params.id, body)));
}
