import { type ErrorCode } from '../constants/errors';

/** Body of every error response. `field` names the input that was wrong, when there is one. */
export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    field?: string;
    /** Per-field messages for validation errors. */
    details?: { field: string; message: string }[];
    /** Same id as the `X-Request-Id` header, to find the server log line. */
    requestId?: string;
  };
}

/** One page of a list. Pass `nextCursor` back as `?cursor=` to get the next page. */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** GET /api/v1/health */
export interface HealthReport {
  status: 'ok' | 'degraded';
  version: string;
  database: 'connected' | 'disconnected';
  time: string;
}
