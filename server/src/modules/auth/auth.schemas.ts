/** Request schemas for the auth routes, shared by the routes (to validate) and the controller (to read). */
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginMfaSchema,
  loginSchema,
  mfaConfirmSchema,
  mfaDisableSchema,
  objectIdSchema,
  resetPasswordSchema,
  updateMeSchema,
} from '@geekos/shared';
import { type Request } from 'express';
import { z } from 'zod';

export const authSchemas = {
  login: { body: loginSchema },
  loginMfa: { body: loginMfaSchema },
  updateMe: { body: updateMeSchema },
  sessionId: { params: z.object({ id: objectIdSchema }) },
  changePassword: { body: changePasswordSchema },
  forgotPassword: { body: forgotPasswordSchema },
  resetPassword: { body: resetPasswordSchema },
  mfaConfirm: { body: mfaConfirmSchema },
  mfaDisable: { body: mfaDisableSchema },
};

/** NFR-13: sign-in attempts are counted per account and IP. */
export function loginBucket(req: Request): string {
  const email =
    typeof (req.body as { email?: unknown }).email === 'string' ? (req.body as { email: string }).email : '';
  return `login:${req.ip ?? 'unknown'}:${email.trim().toLowerCase()}`;
}
