/**
 * Expected failures. A service throws an AppError; the error handler turns it into
 * `{ error: { code, message } }` with the right HTTP status. Anything else is a bug and
 * becomes a 500 with a generic message (details go to the log only).
 */
import { type ErrorCode } from '@geekos/shared';

export interface FieldProblem {
  field: string;
  message: string;
}

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly options: { field?: string; details?: FieldProblem[] } = {},
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/** Shorthands for the common cases, so services read like sentences. */
export const errors = {
  validation: (details: FieldProblem[]) =>
    new AppError(400, 'VALIDATION_FAILED', 'Some fields need fixing.', {
      details,
      ...(details[0] ? { field: details[0].field } : {}),
    }),
  unauthenticated: () => new AppError(401, 'UNAUTHENTICATED', 'Please sign in.'),
  forbidden: (message = 'You do not have permission to do this.') => new AppError(403, 'FORBIDDEN', message),
  notFound: (what = 'This item') => new AppError(404, 'NOT_FOUND', `${what} was not found.`),
  conflict: (message: string) => new AppError(409, 'CONFLICT', message),
};
