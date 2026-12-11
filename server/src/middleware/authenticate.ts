/**
 * Finds the signed-in person from the session cookie (ADR 0002) and puts them on `req.actor`.
 * It never rejects a request by itself: routes decide with `requireAuth`.
 */
import { type RequestHandler } from 'express';
import { SESSION_COOKIE } from '../lib/cookies';
import { AppError, errors } from '../lib/errors';
import { hashToken } from '../lib/tokens';
import { Session } from '../modules/auth/session.model';
import { setupRequiredFor } from '../modules/auth/setupRequired';
import { User } from '../modules/people/user.model';

/** Writing lastUsedAt on every request would double the database load; once in 5 min is enough. */
const TOUCH_INTERVAL_MS = 5 * 60_000;

export const authenticate: RequestHandler = async (req, _res, next) => {
  const token = (req.cookies as Record<string, string | undefined>)[SESSION_COOKIE];
  if (!token) return next();

  const now = new Date();
  const session = await Session.findOne({ tokenHash: hashToken(token), expiresAt: { $gt: now } }).lean();
  if (!session) return next();

  if (session.mfaPending) {
    req.pendingMfaSessionId = session._id;
    return next();
  }

  const user = await User.findOne({ _id: session.userId, status: 'active' }).lean();
  if (!user) return next();

  req.actor = {
    id: user._id.toString(),
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    departmentId: user.departmentId?.toString() ?? null,
    timeZone: user.timeZone,
    sessionId: session._id,
  };
  req.setupRequired = setupRequiredFor(user);

  if (now.getTime() - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
    await Promise.all([
      Session.updateOne({ _id: session._id }, { $set: { lastUsedAt: now } }),
      User.updateOne({ _id: user._id }, { $set: { lastSeenAt: now } }),
    ]);
  }
  next();
};

/**
 * Rejects requests without a signed-in person. Unless `allowIncompleteSetup` is set, a person
 * who must first change their password (AUTH-05) or turn on two-step sign-in (AUTH-07) is
 * refused, so the rest of the app is unreachable until they do.
 */
export function requireAuth(options: { allowIncompleteSetup?: boolean } = {}): RequestHandler {
  return (req, _res, next) => {
    if (!req.actor) return next(errors.unauthenticated());
    if (!options.allowIncompleteSetup && req.setupRequired === 'password') {
      return next(new AppError(403, 'PASSWORD_CHANGE_REQUIRED', 'Please choose a new password first.'));
    }
    if (!options.allowIncompleteSetup && req.setupRequired === 'mfa') {
      return next(new AppError(403, 'MFA_REQUIRED', 'Please turn on two-step sign-in first.'));
    }
    next();
  };
}
