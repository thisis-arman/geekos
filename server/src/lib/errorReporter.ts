/**
 * Sends unexpected errors to a free error tracker (NFR-25). Uses Sentry's plain HTTP envelope
 * API, so there is no SDK to load and the DSN never reaches the browser: front-end errors come
 * through POST /api/v1/client-errors and are forwarded from here. Without SENTRY_DSN errors
 * are only logged.
 *
 * Nothing personal is sent: the error, its stack, the route and the request id. No bodies,
 * cookies, names or emails.
 */
import { randomUUID } from 'node:crypto';
import { logger } from './logger';
import { redactUrl } from './redactUrl';

export interface ErrorContext {
  source: 'server' | 'client';
  requestId?: string;
  route?: string;
  release?: string;
  /** Client only: the page path and browser. */
  page?: string;
  userAgent?: string;
}

interface Dsn {
  url: string;
  auth: string;
}

function parseDsn(dsn: string | undefined): Dsn | null {
  if (!dsn) return null;
  try {
    const parsed = new URL(dsn);
    const projectId = parsed.pathname.replace(/^\//, '');
    if (!parsed.username || !projectId) return null;
    return {
      url: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
      auth: `Sentry sentry_version=7, sentry_client=geekos/1.0, sentry_key=${parsed.username}`,
    };
  } catch {
    return null;
  }
}

/** Builds the envelope: a header line, an item header line and the event. */
export function errorEnvelope(
  error: { name: string; message: string; stack?: string },
  context: ErrorContext,
): string {
  const eventId = randomUUID().replace(/-/g, '');
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: context.source === 'client' ? 'javascript' : 'node',
    level: 'error',
    environment: process.env.NODE_ENV ?? 'development',
    ...(context.release ? { release: context.release } : {}),
    tags: { source: context.source, ...(context.route ? { route: redactUrl(context.route) } : {}) },
    extra: {
      ...(context.requestId ? { requestId: context.requestId } : {}),
      ...(context.page ? { page: redactUrl(context.page) } : {}),
      ...(context.userAgent ? { userAgent: context.userAgent.slice(0, 300) } : {}),
      ...(error.stack ? { stack: error.stack.slice(0, 8000) } : {}),
    },
    exception: { values: [{ type: error.name.slice(0, 100), value: error.message.slice(0, 1000) }] },
  };
  return [
    JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify(event),
  ].join('\n');
}

type Transport = (url: string, init: RequestInit) => Promise<unknown>;
let transport: Transport = (url, init) => fetch(url, init);

/** Tests replace the network call. */
export function setErrorTransport(next: Transport | null): void {
  transport = next ?? ((url, init) => fetch(url, init));
}

/** Errors, error-shaped objects (from the browser) and anything else thrown. */
function asError(error: unknown): { name: string; message: string; stack?: string } {
  if (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    const { name, message, stack } = error as { name?: unknown; message: string; stack?: unknown };
    return {
      name: typeof name === 'string' ? name : 'Error',
      message,
      ...(typeof stack === 'string' ? { stack } : {}),
    };
  }
  return {
    name: 'Error',
    message: typeof error === 'string' ? error : (JSON.stringify(error) ?? 'Unknown error'),
  };
}

/** Reports one error. Never throws and never slows the request down. */
export function reportError(error: unknown, context: ErrorContext): void {
  const dsn = parseDsn(process.env.SENTRY_DSN);
  if (!dsn) return;
  const normal = asError(error);
  transport(dsn.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-sentry-envelope', 'X-Sentry-Auth': dsn.auth },
    body: errorEnvelope(normal, context),
    signal: AbortSignal.timeout(3000),
  }).catch((sendError: unknown) => logger.warn({ err: sendError }, 'could not send the error report'));
}
