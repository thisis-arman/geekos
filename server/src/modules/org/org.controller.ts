/** HTTP layer for company setup. Business rules live in org.service.ts. */
import {
  dayRangeQuerySchema,
  departmentSchema,
  holidaySchema,
  objectIdSchema,
  siteHealthSchema,
  siteSchema,
  updateDepartmentSchema,
  updateSettingsSchema,
  updateSiteSchema,
} from '@geekos/shared';
import { type Request, type Response } from 'express';
import { z } from 'zod';
import { actorOf } from '../../lib/actor';
import { validated } from '../../middleware/validate';
import { toDepartmentView, toHolidayView, toSettingsView, toSiteView } from './org.serializer';
import * as org from './org.service';
import { getSettings } from './settings.service';

const idParams = z.object({ id: objectIdSchema });

export const orgSchemas = {
  updateSettings: { body: updateSettingsSchema },
  byId: { params: idParams },
  createDepartment: { body: departmentSchema },
  updateDepartment: { params: idParams, body: updateDepartmentSchema },
  createSite: { body: siteSchema },
  updateSite: { params: idParams, body: updateSiteSchema },
  siteHealth: { params: idParams, body: siteHealthSchema },
  listHolidays: { query: dayRangeQuerySchema },
  createHoliday: { body: holidaySchema },
};

export async function getCompanySettings(req: Request, res: Response) {
  res.json(toSettingsView(await getSettings(), actorOf(req)));
}
export async function patchCompanySettings(req: Request, res: Response) {
  const { body } = validated(req, orgSchemas.updateSettings);
  const actor = actorOf(req);
  res.json(toSettingsView(await org.updateSettings(actor, body), actor));
}

export async function listDepartments(_req: Request, res: Response) {
  res.json((await org.listDepartments()).map(toDepartmentView));
}
export async function createDepartment(req: Request, res: Response) {
  const { body } = validated(req, orgSchemas.createDepartment);
  res.status(201).json(toDepartmentView(await org.createDepartment(actorOf(req), body)));
}
export async function updateDepartment(req: Request, res: Response) {
  const { params, body } = validated(req, orgSchemas.updateDepartment);
  res.json(toDepartmentView(await org.updateDepartment(actorOf(req), params.id, body)));
}
export async function archiveDepartment(req: Request, res: Response) {
  const { params } = validated(req, orgSchemas.byId);
  res.json(toDepartmentView(await org.setDepartmentArchived(actorOf(req), params.id, true)));
}
export async function restoreDepartment(req: Request, res: Response) {
  const { params } = validated(req, orgSchemas.byId);
  res.json(toDepartmentView(await org.setDepartmentArchived(actorOf(req), params.id, false)));
}

export async function listSites(_req: Request, res: Response) {
  res.json((await org.listSites()).map(toSiteView));
}
export async function createSite(req: Request, res: Response) {
  const { body } = validated(req, orgSchemas.createSite);
  res.status(201).json(toSiteView(await org.createSite(actorOf(req), body)));
}
export async function updateSite(req: Request, res: Response) {
  const { params, body } = validated(req, orgSchemas.updateSite);
  res.json(toSiteView(await org.updateSite(actorOf(req), params.id, body)));
}
export async function setSiteHealth(req: Request, res: Response) {
  const { params, body } = validated(req, orgSchemas.siteHealth);
  res.json(toSiteView(await org.setSiteHealth(actorOf(req), params.id, body.health)));
}

export async function listHolidays(req: Request, res: Response) {
  const { query } = validated(req, orgSchemas.listHolidays);
  res.json((await org.listHolidays(query)).map(toHolidayView));
}
export async function createHoliday(req: Request, res: Response) {
  const { body } = validated(req, orgSchemas.createHoliday);
  res.status(201).json(toHolidayView(await org.createHoliday(actorOf(req), body)));
}
export async function deleteHoliday(req: Request, res: Response) {
  const { params } = validated(req, orgSchemas.byId);
  await org.deleteHoliday(actorOf(req), params.id);
  res.status(204).end();
}
