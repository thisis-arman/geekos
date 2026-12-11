import { z } from 'zod';
import { MAX_PASSWORD_LENGTH } from '../domain/passwords';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Enter a valid email address').max(200));

/** Only length here; the common-password rule needs the person's name and runs in the service. */
export const newPasswordSchema = z.string().min(1, 'Enter a password').max(MAX_PASSWORD_LENGTH);

export const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(MAX_PASSWORD_LENGTH),
  rememberMe: z.boolean().default(false),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Six digits from an authenticator app, or one recovery code (xxxx-xxxx). */
export const mfaCodeSchema = z
  .string()
  .trim()
  .regex(/^(\d{6}|[a-z0-9]{4}-[a-z0-9]{4})$/i, 'Enter the 6-digit code or a recovery code');

export const loginMfaSchema = z.strictObject({ code: mfaCodeSchema });

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1, 'Enter your current password').max(MAX_PASSWORD_LENGTH),
  newPassword: newPasswordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const forgotPasswordSchema = z.strictObject({ email: emailSchema });

export const resetPasswordSchema = z.strictObject({
  token: z.string().min(20).max(200),
  newPassword: newPasswordSchema,
});

export const mfaConfirmSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code'),
});
export const mfaDisableSchema = z.strictObject({ password: z.string().min(1).max(MAX_PASSWORD_LENGTH) });
