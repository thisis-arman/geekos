/** Who may see and change time (docs/04-permissions.md, TIME-06). Pure functions. */
import { sameId } from '../../lib/ids';
import { type Actor } from '../../types/actor';
import { isOwnerOrAdmin } from '../people/people.policy';

type ActorLike = Pick<Actor, 'id' | 'role' | 'departmentId'>;

/** Own time; Owner and Admin see everyone's; a Lead sees their department's people. */
export function canSeeTimeOf(actor: ActorLike, person: { id: string; departmentId: string | null }): boolean {
  if (sameId(actor.id, person.id) || isOwnerOrAdmin(actor)) return true;
  return (
    actor.role === 'lead' && actor.departmentId != null && sameId(actor.departmentId, person.departmentId)
  );
}

export function isLocked(entry: { lockedAt: Date }, now = new Date()): boolean {
  return entry.lockedAt.getTime() <= now.getTime();
}

/** Own entries until they lock; after that, only Owner or Admin (with a reason). */
export function canEditEntry(
  actor: ActorLike,
  entry: { userId: { toString(): string }; lockedAt: Date },
  now = new Date(),
): boolean {
  if (isOwnerOrAdmin(actor)) return true;
  return sameId(actor.id, entry.userId.toString()) && !isLocked(entry, now);
}

/** A reason is needed whenever someone changes a locked entry or another person's entry. */
export function needsReason(
  actor: ActorLike,
  entry: { userId: { toString(): string }; lockedAt: Date },
  now = new Date(),
): boolean {
  return isLocked(entry, now) || !sameId(actor.id, entry.userId.toString());
}
