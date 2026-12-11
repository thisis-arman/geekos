/**
 * Double-submit CSRF protection (NFR-12). A random token is set in a cookie the app can read;
 * every change (POST, PUT, PATCH, DELETE) must echo it in the X-CSRF-Token header. Another
 * site can make the browser send our cookies but cannot read them to build the header.
 */
import { type RequestHandler } from 'express';
import { CSRF_COOKIE, CSRF_HEADER, csrfCookieOptions } from '../lib/cookies';
import { AppError } from '../lib/errors';
import { randomToken, safeEqual } from '../lib/tokens';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Machine-to-machine endpoints authenticate with a secret header and carry no cookies. */
const EXEMPT_PATHS = ['/api/v1/jobs/tick', '/api/v1/leads/webhook'];

export const csrfProtection: RequestHandler = (req, res, next) => {
  const cookieToken = (req.cookies as Record<string, string | undefined>)[CSRF_COOKIE];
  if (!cookieToken) res.cookie(CSRF_COOKIE, randomToken(18), csrfCookieOptions());

  if (SAFE_METHODS.has(req.method) || EXEMPT_PATHS.includes(req.originalUrl.split('?')[0] ?? ''))
    return next();

  const headerToken = req.get(CSRF_HEADER);
  if (!cookieToken || !headerToken || !safeEqual(cookieToken, headerToken)) {
    return next(
      new AppError(403, 'CSRF_MISMATCH', 'Your session check failed. Reload the page and try again.'),
    );
  }
  next();
};
