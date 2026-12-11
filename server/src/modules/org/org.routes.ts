/** /api/v1/settings, /departments, /sites, /holidays: company setup. */
import { Router } from 'express';
import { validate } from '../../middleware/validate';
import * as controller from './org.controller';
import { orgSchemas as schemas } from './org.controller';

export function settingsRouter(): Router {
  const router = Router();
  router.get('/', controller.getCompanySettings);
  router.patch('/', validate(schemas.updateSettings), controller.patchCompanySettings);
  return router;
}

export function departmentsRouter(): Router {
  const router = Router();
  router.get('/', controller.listDepartments);
  router.post('/', validate(schemas.createDepartment), controller.createDepartment);
  router.patch('/:id', validate(schemas.updateDepartment), controller.updateDepartment);
  router.post('/:id/archive', validate(schemas.byId), controller.archiveDepartment);
  router.post('/:id/restore', validate(schemas.byId), controller.restoreDepartment);
  return router;
}

export function sitesRouter(): Router {
  const router = Router();
  router.get('/', controller.listSites);
  router.post('/', validate(schemas.createSite), controller.createSite);
  router.patch('/:id', validate(schemas.updateSite), controller.updateSite);
  router.put('/:id/health', validate(schemas.siteHealth), controller.setSiteHealth);
  return router;
}

export function holidaysRouter(): Router {
  const router = Router();
  router.get('/', validate(schemas.listHolidays), controller.listHolidays);
  router.post('/', validate(schemas.createHoliday), controller.createHoliday);
  router.delete('/:id', validate(schemas.byId), controller.deleteHoliday);
  return router;
}
