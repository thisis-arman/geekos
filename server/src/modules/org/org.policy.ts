/** Who may change company setup (docs/04-permissions.md). Pure functions. */
import { type Actor } from '../../types/actor';
import { isOwnerOrAdmin } from '../people/people.policy';

/** Company profile, target, backups: Owner only. */
export function canEditCompanySettings(actor: Pick<Actor, 'role'>): boolean {
  return actor.role === 'owner';
}

/** Departments, sites and holidays: Owner and Admin. */
export function canManageOrg(actor: Pick<Actor, 'role'>): boolean {
  return isOwnerOrAdmin(actor);
}

/** BOARD-07: Owner, Admin, or the Lead of the site's department. */
export function canSetSiteHealth(
  actor: Pick<Actor, 'role' | 'departmentId'>,
  site: { departmentId: string },
): boolean {
  if (isOwnerOrAdmin(actor)) return true;
  return actor.role === 'lead' && actor.departmentId === site.departmentId;
}
