/** Password hashing with Argon2id (NFR-11). Never log or return a password or a hash. */
import { hash, verify } from '@node-rs/argon2';
import { passwordProblem } from '@geekos/shared';
import { AppError } from '../../lib/errors';

export function hashPassword(password: string): Promise<string> {
  return hash(password);
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

/** A real hash checked when the email is unknown, so timing does not reveal which emails exist. */
let dummyHash: Promise<string> | undefined;
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hash('geekos-timing-equaliser');
  await verifyPassword(await dummyHash, password);
}

/** Throws WEAK_PASSWORD with the reason when the password breaks a rule (AUTH-03). */
export function assertStrongPassword(password: string, context: { email?: string; name?: string }): void {
  const problem = passwordProblem(password, context);
  if (problem) throw new AppError(400, 'WEAK_PASSWORD', problem, { field: 'newPassword' });
}
