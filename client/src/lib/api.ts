/**
 * The one place that talks HTTP to the API. Features call `api.get/post/...` through their
 * query hooks; components never call fetch directly.
 *
 * Changes (POST, PUT, PATCH, DELETE) copy the CSRF cookie into the X-CSRF-Token header
 * (double-submit, NFR-12). The cookie is set by the API on the first request.
 */
import { type ApiErrorBody, type ErrorCode } from '@geekos/shared';

/** An error answer from the API, with its code so screens can react to specific cases. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
    readonly field?: string,
    readonly details?: { field: string; message: string }[],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const CSRF_COOKIE = 'geekos_csrf';

function csrfToken(): string | undefined {
  return document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(`${CSRF_COOKIE}=`))
    ?.slice(CSRF_COOKIE.length + 1);
}

/** Listeners told when the session has ended (401), so the app can go to the sign-in page. */
const signedOutListeners = new Set<() => void>();
export function onSignedOut(listener: () => void): () => void {
  signedOutListeners.add(listener);
  return () => signedOutListeners.delete(listener);
}

/** A file sent as the raw request body, with any extra headers. */
interface RawBody {
  file: Blob;
  headers: Record<string, string>;
}

async function request<T>(method: string, path: string, body?: unknown, raw?: RawBody): Promise<T> {
  const headers: Record<string, string> = raw
    ? { 'Content-Type': 'application/octet-stream', ...raw.headers }
    : {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') {
    // The very first change of a fresh visit may come before any GET has set the cookie.
    if (!csrfToken()) await fetch('/api/v1/auth/me', { credentials: 'same-origin' }).catch(() => undefined);
    headers['X-CSRF-Token'] = csrfToken() ?? '';
  }

  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(raw ? { body: raw.file } : {}),
    });
  } catch {
    throw new ApiError(0, 'SERVICE_UNAVAILABLE', 'Could not reach GeekOS. Check your connection.');
  }

  if (response.status === 204) return undefined as T;
  const data: unknown = await response.json().catch(() => undefined);

  if (!response.ok) {
    const error = (data as ApiErrorBody | undefined)?.error;
    if (response.status === 401 && !path.startsWith('/auth/login'))
      signedOutListeners.forEach((listener) => listener());
    throw new ApiError(
      response.status,
      error?.code ?? 'INTERNAL_ERROR',
      error?.message ?? 'Something went wrong. Please try again.',
      error?.field,
      error?.details,
    );
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  delete: <T>(path: string, body?: unknown) => request<T>('DELETE', path, body),
  /** Uploads a file as the request body (backup restore). */
  upload: <T>(path: string, file: Blob, headers: Record<string, string> = {}) =>
    request<T>('POST', path, undefined, { file, headers }),
};

/** Turns a query object into "?a=1&b=2", skipping empty values. */
export function queryString(params: Record<string, string | number | boolean | null | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}
