/**
 * Sign-in, two-step codes, sessions, and passwords (AUTH-01–08). Flow diagrams:
 * docs/03-data-flows.md#sign-in-and-sessions.
 */
import { env } from '../../config/env';
import { decryptSecret, encryptSecret } from '../../lib/encryption';
import { AppError, errors } from '../../lib/errors';
import { emailLayout, sendMail } from '../../lib/mailer';
import { generateTotpSecret, otpauthUrl, verifyTotp } from '../../lib/totp';
import { hashToken, randomToken } from '../../lib/tokens';
import { withTransaction } from '../../lib/transaction';
import { type Actor } from '../../types/actor';
import { recordActivity } from '../activity/activity.service';
import { User, type UserDoc } from '../people/user.model';
import { PasswordReset } from './passwordReset.model';
import { assertStrongPassword, burnPasswordCheck, hashPassword, verifyPassword } from './passwords';
import { Session, type SessionDoc } from './session.model';
import { randomBytes } from 'node:crypto';
import QRCode from 'qrcode';
import { type Types } from 'mongoose';

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;
const REMEMBER_ME_DAYS = 30;
/** Without "remember me" the cookie ends with the browser; the server copy ends after a day. */
const SHORT_SESSION_HOURS = 24;
const MFA_PENDING_MINUTES = 5;
const RESET_LINK_MINUTES = 30;
const RECOVERY_CODE_COUNT = 8;

export interface NewSession {
  token: string;
  session: SessionDoc;
  /** Cookie expiry; null means a browser-session cookie. */
  cookieExpiresAt: Date | null;
}

async function createSession(
  userId: Types.ObjectId,
  options: { rememberMe: boolean; mfaPending: boolean; userAgent: string | null },
): Promise<NewSession> {
  const token = randomToken();
  const now = Date.now();
  let lifetimeMs = (options.rememberMe ? REMEMBER_ME_DAYS * 24 : SHORT_SESSION_HOURS) * 3_600_000;
  if (options.mfaPending) lifetimeMs = MFA_PENDING_MINUTES * 60_000;
  const expiresAt = new Date(now + lifetimeMs);
  const session = await Session.create({
    userId,
    tokenHash: hashToken(token),
    mfaPending: options.mfaPending,
    rememberMe: options.rememberMe,
    userAgent: options.userAgent?.slice(0, 300) ?? null,
    lastUsedAt: new Date(now),
    expiresAt,
  });
  return { token, session, cookieExpiresAt: options.rememberMe || options.mfaPending ? expiresAt : null };
}

const invalidCredentials = () =>
  new AppError(401, 'INVALID_CREDENTIALS', 'The email or password is not right.');

/** AUTH-01, AUTH-06. Same message for unknown email, wrong password and inactive account. */
export async function signIn(
  input: { email: string; password: string; rememberMe: boolean },
  userAgent: string | null,
): Promise<{ user: UserDoc; newSession: NewSession }> {
  const user = await User.findOne({ email: input.email }).select('+passwordHash').lean();
  if (!user || user.status !== 'active') {
    await burnPasswordCheck(input.password);
    throw invalidCredentials();
  }

  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    throw new AppError(
      401,
      'ACCOUNT_LOCKED',
      `Too many failed attempts. Try again in ${LOCK_MINUTES} minutes.`,
    );
  }

  if (!(await verifyPassword(user.passwordHash, input.password))) {
    const failed = user.failedLoginCount + 1;
    const locks = failed >= MAX_FAILED_LOGINS;
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          failedLoginCount: locks ? 0 : failed,
          lockedUntil: locks ? new Date(now.getTime() + LOCK_MINUTES * 60_000) : user.lockedUntil,
        },
      },
    );
    if (locks) {
      await recordActivity({
        actorId: null,
        action: 'account.locked',
        entityType: 'user',
        entityId: user._id,
        summary: `${user.name}'s account was locked after ${MAX_FAILED_LOGINS} failed sign-ins`,
      });
    }
    throw invalidCredentials();
  }

  await User.updateOne(
    { _id: user._id },
    { $set: { failedLoginCount: 0, lockedUntil: null, lastSeenAt: now } },
  );
  const newSession = await createSession(user._id, {
    rememberMe: input.rememberMe,
    mfaPending: user.mfa.enabled,
    userAgent,
  });
  return { user, newSession };
}

/** Second step of sign-in: swaps the pending session for a full one (new token: NFR-12 rotation). */
export async function completeMfaSignIn(
  pendingSessionId: Types.ObjectId,
  code: string,
  userAgent: string | null,
): Promise<{ user: UserDoc; newSession: NewSession }> {
  const pending = await Session.findOne({ _id: pendingSessionId, mfaPending: true }).lean();
  if (!pending) throw errors.unauthenticated();
  const user = await User.findOne({ _id: pending.userId, status: 'active' })
    .select('+mfa.secretEncrypted +mfa.recoveryCodeHashes')
    .lean();
  if (!user?.mfa.enabled || !user.mfa.secretEncrypted) throw errors.unauthenticated();

  const usedRecoveryCode = await checkMfaCode(user, code);
  if (usedRecoveryCode === false)
    throw new AppError(401, 'INVALID_MFA_CODE', 'That code is not right. Try the newest code.');

  await Session.deleteOne({ _id: pending._id });
  const newSession = await createSession(user._id, {
    rememberMe: pending.rememberMe,
    mfaPending: false,
    userAgent,
  });
  return { user, newSession };
}

/** True for a valid app code, the string "recovery" when a recovery code was used up, false otherwise. */
async function checkMfaCode(user: UserDoc, code: string): Promise<boolean | 'recovery'> {
  const secret = user.mfa.secretEncrypted ? decryptSecret(user.mfa.secretEncrypted) : null;
  if (secret && /^\d{6}$/.test(code)) return verifyTotp(secret, code);
  const codeHash = hashToken(code.toLowerCase());
  const result = await User.updateOne(
    { _id: user._id, 'mfa.recoveryCodeHashes': codeHash },
    { $pull: { 'mfa.recoveryCodeHashes': codeHash } },
  );
  return result.modifiedCount === 1 ? 'recovery' : false;
}

export async function signOut(sessionId: Types.ObjectId): Promise<void> {
  await Session.deleteOne({ _id: sessionId });
}

/** AUTH-02: ends every session of this person, including the current one. */
export async function signOutEverywhere(actor: Actor): Promise<void> {
  await Session.deleteMany({ userId: actor._id });
  await recordActivity({
    actorId: actor._id,
    action: 'session.signed_out_everywhere',
    entityType: 'user',
    entityId: actor._id,
    summary: `${actor.name} signed out on all devices`,
  });
}

export async function listSessions(actor: Actor) {
  const sessions = await Session.find({ userId: actor._id, mfaPending: false })
    .sort({ lastUsedAt: -1 })
    .lean();
  return sessions.map((session) => ({
    id: session._id.toString(),
    userAgent: session.userAgent,
    lastUsedAt: session.lastUsedAt.toISOString(),
    createdAt: session.createdAt.toISOString(),
    current: session._id.equals(actor.sessionId),
  }));
}

export async function revokeSession(actor: Actor, sessionId: string): Promise<void> {
  const result = await Session.deleteOne({ _id: sessionId, userId: actor._id });
  if (result.deletedCount === 0) throw errors.notFound('This session');
}

/** AUTH-03 and the forced change after a temporary password (AUTH-05). Other devices are signed out. */
export async function changePassword(
  actor: Actor,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await User.findById(actor._id).select('+passwordHash').lean();
  if (!user || !(await verifyPassword(user.passwordHash, currentPassword))) {
    throw new AppError(400, 'INVALID_CREDENTIALS', 'Your current password is not right.', {
      field: 'currentPassword',
    });
  }
  if (currentPassword === newPassword) {
    throw new AppError(400, 'WEAK_PASSWORD', 'Choose a password different from the current one.', {
      field: 'newPassword',
    });
  }
  assertStrongPassword(newPassword, user);
  const passwordHash = await hashPassword(newPassword);
  await withTransaction(async (session) => {
    await User.updateOne(
      { _id: user._id },
      { $set: { passwordHash, mustChangePassword: false } },
      { session },
    );
    await Session.deleteMany({ userId: user._id, _id: { $ne: actor.sessionId } }, { session });
    await recordActivity(
      {
        actorId: actor._id,
        action: 'password.changed',
        entityType: 'user',
        entityId: user._id,
        summary: `${user.name} changed their password`,
      },
      session,
    );
  });
}

/** AUTH-04: always answers the same way, so it cannot be used to find out which emails exist. */
export async function requestPasswordReset(email: string): Promise<void> {
  const user = await User.findOne({ email, status: 'active' }).lean();
  if (!user) return;
  const token = randomToken();
  await PasswordReset.create({
    userId: user._id,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + RESET_LINK_MINUTES * 60_000),
  });
  const url = `${env().APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  await sendMail([
    {
      to: user.email,
      subject: 'Reset your GeekOS password',
      text: `Hi ${user.name},\n\nOpen this link within ${RESET_LINK_MINUTES} minutes to choose a new password:\n${url}\n\nIf you did not ask for this, ignore this email.`,
      html: emailLayout(
        'Reset your password',
        [
          `Hi ${user.name},`,
          `Use the button within ${RESET_LINK_MINUTES} minutes to choose a new password.`,
          'If you did not ask for this, ignore this email.',
        ],
        { label: 'Choose a new password', url },
      ),
    },
  ]);
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const now = new Date();
  const reset = await PasswordReset.findOne({
    tokenHash: hashToken(token),
    usedAt: null,
    expiresAt: { $gt: now },
  }).lean();
  const invalid = new AppError(
    400,
    'INVALID_RESET_LINK',
    'This link has expired or was already used. Ask for a new one.',
  );
  if (!reset) throw invalid;
  const user = await User.findOne({ _id: reset.userId, status: 'active' }).lean();
  if (!user) throw invalid;
  assertStrongPassword(newPassword, user);
  const passwordHash = await hashPassword(newPassword);

  await withTransaction(async (session) => {
    const claimed = await PasswordReset.updateOne(
      { _id: reset._id, usedAt: null },
      { $set: { usedAt: now } },
      { session },
    );
    if (claimed.modifiedCount !== 1) throw invalid;
    await User.updateOne(
      { _id: user._id },
      { $set: { passwordHash, mustChangePassword: false, failedLoginCount: 0, lockedUntil: null } },
      { session },
    );
    await Session.deleteMany({ userId: user._id }, { session });
    await recordActivity(
      {
        actorId: user._id,
        action: 'password.reset',
        entityType: 'user',
        entityId: user._id,
        summary: `${user.name} reset their password by email`,
      },
      session,
    );
  });
}

/** AUTH-07 step 1: a new secret, kept as "pending" until the person proves their app has it. */
export async function startMfaSetup(
  actor: Actor,
): Promise<{ secret: string; otpauthUrl: string; qrSvg: string }> {
  const secret = generateTotpSecret();
  await User.updateOne({ _id: actor._id }, { $set: { 'mfa.pendingSecretEncrypted': encryptSecret(secret) } });
  const url = otpauthUrl(secret, actor.email);
  return { secret, otpauthUrl: url, qrSvg: await QRCode.toString(url, { type: 'svg', margin: 1 }) };
}

/** AUTH-07 step 2: turns two-step sign-in on and returns one-time recovery codes (shown once). */
export async function confirmMfaSetup(actor: Actor, code: string): Promise<{ recoveryCodes: string[] }> {
  const user = await User.findById(actor._id).select('+mfa.pendingSecretEncrypted').lean();
  const pending = user?.mfa.pendingSecretEncrypted;
  if (!pending || !verifyTotp(decryptSecret(pending), code)) {
    throw new AppError(
      400,
      'INVALID_MFA_CODE',
      'That code is not right. Check the time on your phone and try again.',
      { field: 'code' },
    );
  }
  const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const raw = randomBytes(5).toString('hex').slice(0, 8);
    return `${raw.slice(0, 4)}-${raw.slice(4)}`;
  });
  await User.updateOne(
    { _id: actor._id },
    {
      $set: {
        'mfa.enabled': true,
        'mfa.secretEncrypted': pending,
        'mfa.pendingSecretEncrypted': null,
        'mfa.recoveryCodeHashes': recoveryCodes.map((recoveryCode) => hashToken(recoveryCode)),
      },
    },
  );
  await recordActivity({
    actorId: actor._id,
    action: 'mfa.enabled',
    entityType: 'user',
    entityId: actor._id,
    summary: `${actor.name} turned on two-step sign-in`,
  });
  return { recoveryCodes };
}

export async function disableMfa(actor: Actor, password: string): Promise<void> {
  if (actor.role === 'owner' && env().OWNER_MFA_REQUIRED) {
    throw errors.forbidden('The Owner must keep two-step sign-in on.');
  }
  const user = await User.findById(actor._id).select('+passwordHash').lean();
  if (!user || !(await verifyPassword(user.passwordHash, password))) {
    throw new AppError(400, 'INVALID_CREDENTIALS', 'Your password is not right.', { field: 'password' });
  }
  await User.updateOne(
    { _id: actor._id },
    {
      $set: {
        'mfa.enabled': false,
        'mfa.secretEncrypted': null,
        'mfa.pendingSecretEncrypted': null,
        'mfa.recoveryCodeHashes': [],
      },
    },
  );
  await recordActivity({
    actorId: actor._id,
    action: 'mfa.disabled',
    entityType: 'user',
    entityId: actor._id,
    summary: `${actor.name} turned off two-step sign-in`,
  });
}
