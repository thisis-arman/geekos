import { env } from '../../config/env';
import { type UserDoc } from '../people/user.model';

/**
 * What a signed-in person must do before using the app: choose their own password after a
 * temporary one (AUTH-05), or, for the Owner, turn on two-step sign-in (AUTH-07).
 */
export function setupRequiredFor(
  user: Pick<UserDoc, 'mustChangePassword' | 'role' | 'mfa'>,
): 'password' | 'mfa' | null {
  if (user.mustChangePassword) return 'password';
  if (user.role === 'owner' && !user.mfa.enabled && env().OWNER_MFA_REQUIRED) return 'mfa';
  return null;
}
