/** /api/v1/auth: sign-in, sessions, passwords and two-step sign-in. */
import { Router } from 'express';
import { requireAuth } from '../../middleware/authenticate';
import { hit, rateLimit } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { AppError } from '../../lib/errors';
import * as controller from './auth.controller';
import { authSchemas, loginBucket } from './auth.schemas';

const FIFTEEN_MINUTES = 15 * 60_000;

export function authRouter(): Router {
  const router = Router();
  const signedIn = requireAuth({ allowIncompleteSetup: true });

  router.post(
    '/login',
    async (req, _res, next) => {
      const result = await hit(loginBucket(req), 5, FIFTEEN_MINUTES);
      if (!result.allowed)
        return next(new AppError(429, 'RATE_LIMITED', 'Too many sign-in attempts. Try again in 15 minutes.'));
      next();
    },
    validate(authSchemas.login),
    controller.login,
  );
  router.post(
    '/login/mfa',
    rateLimit({ name: 'login-mfa', limit: 10, windowMs: FIFTEEN_MINUTES, key: (req) => req.ip ?? 'unknown' }),
    validate(authSchemas.loginMfa),
    controller.loginMfa,
  );
  router.post('/logout', controller.logout);
  router.post('/logout-all', signedIn, controller.logoutEverywhere);

  router.get('/me', signedIn, controller.me);
  router.patch('/me', signedIn, validate(authSchemas.updateMe), controller.patchMe);
  router.get('/sessions', signedIn, controller.sessions);
  router.delete('/sessions/:id', signedIn, validate(authSchemas.sessionId), controller.revokeSession);

  router.post('/password', signedIn, validate(authSchemas.changePassword), controller.changePassword);
  router.post(
    '/password/forgot',
    rateLimit({ name: 'forgot', limit: 5, windowMs: 60 * 60_000, key: (req) => req.ip ?? 'unknown' }),
    validate(authSchemas.forgotPassword),
    controller.forgotPassword,
  );
  router.post(
    '/password/reset',
    rateLimit({ name: 'reset', limit: 10, windowMs: FIFTEEN_MINUTES, key: (req) => req.ip ?? 'unknown' }),
    validate(authSchemas.resetPassword),
    controller.resetPassword,
  );

  router.post('/mfa/setup', signedIn, controller.mfaSetup);
  router.post('/mfa/confirm', signedIn, validate(authSchemas.mfaConfirm), controller.mfaConfirm);
  router.post('/mfa/disable', signedIn, validate(authSchemas.mfaDisable), controller.mfaDisable);
  return router;
}
