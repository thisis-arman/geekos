/** HTTP layer for sign-in and account security. Business rules live in auth.service.ts. */
import { type LoginResult, type MfaSetupView } from '@geekos/shared';
import { type Request, type Response } from 'express';
import { actorOf } from '../../lib/actor';
import { SESSION_COOKIE, sessionCookieOptions } from '../../lib/cookies';
import { errors } from '../../lib/errors';
import { clearBucket } from '../../middleware/rateLimit';
import { validated } from '../../middleware/validate';
import { getMe, updateMe } from '../people/people.service';
import { toMeView } from '../people/people.serializer';
import { type UserDoc } from '../people/user.model';
import { setupRequiredFor } from './setupRequired';
import * as auth from './auth.service';
import { authSchemas, loginBucket } from './auth.schemas';

function setSessionCookie(res: Response, newSession: auth.NewSession): void {
  res.cookie(SESSION_COOKIE, newSession.token, sessionCookieOptions(newSession.cookieExpiresAt));
}

function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, sessionCookieOptions(null));
}

function signedIn(user: UserDoc): LoginResult {
  return { status: 'signed_in', me: toMeView(user, setupRequiredFor(user)) };
}

export async function login(req: Request, res: Response) {
  const { body } = validated(req, authSchemas.login);
  const { user, newSession } = await auth.signIn(body, req.get('user-agent') ?? null);
  await clearBucket(loginBucket(req));
  setSessionCookie(res, newSession);
  if (newSession.session.mfaPending) {
    const result: LoginResult = { status: 'mfa_required' };
    return res.json(result);
  }
  res.json(signedIn(user));
}

export async function loginMfa(req: Request, res: Response) {
  if (!req.pendingMfaSessionId) throw errors.unauthenticated();
  const { body } = validated(req, authSchemas.loginMfa);
  const { user, newSession } = await auth.completeMfaSignIn(
    req.pendingMfaSessionId,
    body.code,
    req.get('user-agent') ?? null,
  );
  setSessionCookie(res, newSession);
  res.json(signedIn(user));
}

export async function me(req: Request, res: Response) {
  const user = await getMe(actorOf(req));
  res.json(toMeView(user, req.setupRequired ?? null));
}

export async function patchMe(req: Request, res: Response) {
  const { body } = validated(req, authSchemas.updateMe);
  const user = await updateMe(actorOf(req), body);
  res.json(toMeView(user, req.setupRequired ?? null));
}

export async function logout(req: Request, res: Response) {
  if (req.actor) await auth.signOut(req.actor.sessionId);
  else if (req.pendingMfaSessionId) await auth.signOut(req.pendingMfaSessionId);
  clearSessionCookie(res);
  res.status(204).end();
}

export async function logoutEverywhere(req: Request, res: Response) {
  await auth.signOutEverywhere(actorOf(req));
  clearSessionCookie(res);
  res.status(204).end();
}

export async function sessions(req: Request, res: Response) {
  res.json(await auth.listSessions(actorOf(req)));
}

export async function revokeSession(req: Request, res: Response) {
  const { params } = validated(req, authSchemas.sessionId);
  await auth.revokeSession(actorOf(req), params.id);
  res.status(204).end();
}

export async function changePassword(req: Request, res: Response) {
  const { body } = validated(req, authSchemas.changePassword);
  await auth.changePassword(actorOf(req), body.currentPassword, body.newPassword);
  res.status(204).end();
}

export async function forgotPassword(req: Request, res: Response) {
  const { body } = validated(req, authSchemas.forgotPassword);
  await auth.requestPasswordReset(body.email);
  res.status(204).end();
}

export async function resetPassword(req: Request, res: Response) {
  const { body } = validated(req, authSchemas.resetPassword);
  await auth.resetPassword(body.token, body.newPassword);
  res.status(204).end();
}

export async function mfaSetup(req: Request, res: Response) {
  const view: MfaSetupView = await auth.startMfaSetup(actorOf(req));
  res.json(view);
}

export async function mfaConfirm(req: Request, res: Response) {
  const { body } = validated(req, authSchemas.mfaConfirm);
  res.json(await auth.confirmMfaSetup(actorOf(req), body.code));
}

export async function mfaDisable(req: Request, res: Response) {
  const { body } = validated(req, authSchemas.mfaDisable);
  await auth.disableMfa(actorOf(req), body.password);
  res.status(204).end();
}
