/** Cookie names and options in one place (NFR-12). */
import { type CookieOptions } from 'express';
import { env } from '../config/env';

export const SESSION_COOKIE = 'geekos_sid';
export const CSRF_COOKIE = 'geekos_csrf';
export const CSRF_HEADER = 'x-csrf-token';

function secure(): boolean {
  return env().NODE_ENV === 'production';
}

/** httpOnly so scripts cannot read it; a session cookie unless "remember me" was ticked. */
export function sessionCookieOptions(expiresAt: Date | null): CookieOptions {
  return {
    httpOnly: true,
    secure: secure(),
    sameSite: 'lax',
    path: '/',
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}

/** Readable by the app's own script, which copies it into the X-CSRF-Token header. */
export function csrfCookieOptions(): CookieOptions {
  return { httpOnly: false, secure: secure(), sameSite: 'lax', path: '/' };
}
