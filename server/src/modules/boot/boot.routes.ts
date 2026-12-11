/** GET /api/v1/boot: everything the app shell needs in one request (NFR-17). */
import { type BootView } from '@geekos/shared';
import { Router } from 'express';
import { actorOf } from '../../lib/actor';
import { toDepartmentView, toSettingsView, toSiteView } from '../org/org.serializer';
import { listDepartments, listSites } from '../org/org.service';
import { getSettings } from '../org/settings.service';
import { toMeView, toPersonSummary } from '../people/people.serializer';
import { getMe, listAllPeopleForDisplay } from '../people/people.service';

export function bootRouter(): Router {
  const router = Router();
  router.get('/', async (req, res) => {
    const actor = actorOf(req);
    const [me, settings, departments, sites, people] = await Promise.all([
      getMe(actor),
      getSettings(),
      listDepartments(),
      listSites(),
      listAllPeopleForDisplay(),
    ]);
    const view: BootView = {
      me: toMeView(me, req.setupRequired ?? null),
      settings: toSettingsView(settings, actor),
      departments: departments.map(toDepartmentView),
      sites: sites.map(toSiteView),
      people: people.map(toPersonSummary),
    };
    res.json(view);
  });
  return router;
}
