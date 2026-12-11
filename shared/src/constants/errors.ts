/**
 * Error codes the API can return in `{ error: { code, message } }`. The client may switch on
 * these; the message is for people. Module-specific codes (e.g. TASK_NOT_FOUND) are added
 * here as modules are built, so the full list is always in one place.
 */
export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'MALFORMED_JSON',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'ROUTE_NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'SERVICE_UNAVAILABLE',
  'INTERNAL_ERROR',
  // Sign-in and accounts
  'INVALID_CREDENTIALS',
  'ACCOUNT_LOCKED',
  'MFA_REQUIRED',
  'INVALID_MFA_CODE',
  'PASSWORD_CHANGE_REQUIRED',
  'WEAK_PASSWORD',
  'CSRF_MISMATCH',
  'LAST_OWNER',
  'EMAIL_TAKEN',
  'INVALID_RESET_LINK',
  // Tasks and time
  'TASK_TRANSITION_NOT_ALLOWED',
  'REQUIRED_SUBTASKS_OPEN',
  'TIMER_ALREADY_RUNNING',
  'TIME_ENTRY_LOCKED',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
