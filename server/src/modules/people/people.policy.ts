/**
 * Who may do what with people (docs/04-permissions.md). Pure functions: no database access.
 */
import { type Role } from '@geekos/shared';
import { type Actor } from '../../types/actor';

export function isOwnerOrAdmin(actor: Pick<Actor, 'role'>): boolean {
  return actor.role === 'owner' || actor.role === 'admin';
}

/** Manage people, departments and sites. */
export function canManagePeople(actor: Pick<Actor, 'role'>): boolean {
  return isOwnerOrAdmin(actor);
}

/** Only the Owner hands out (or takes away) the Owner and Admin roles. */
export function canAssignRole(actor: Pick<Actor, 'role'>, fromRole: Role | null, toRole: Role): boolean {
  if (!canManagePeople(actor)) return false;
  const powerful = (role: Role | null) => role === 'owner' || role === 'admin';
  if (powerful(toRole) || powerful(fromRole)) return actor.role === 'owner';
  return true;
}

/** Change settings, deactivate, or set a temporary password: Owner and Admin, but only the Owner touches Owners and Admins. */
export function canAdministerPerson(
  actor: Pick<Actor, 'role' | 'id'>,
  target: { id: string; role: Role },
): boolean {
  if (!canManagePeople(actor)) return false;
  if (target.role === 'owner' || target.role === 'admin')
    return actor.role === 'owner' || actor.id === target.id;
  return true;
}

/** GRW-01, NFR-14: pay data is for the Owner and the person only. */
export function canSeeCompensation(actor: Pick<Actor, 'role' | 'id'>, userId: string): boolean {
  return actor.role === 'owner' || actor.id === userId;
}

export function canEditCompensation(actor: Pick<Actor, 'role'>): boolean {
  return actor.role === 'owner';
}
