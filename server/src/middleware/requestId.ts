/**
 * Gives every request an id, returned in the `X-Request-Id` header and on every log line,
 * so a person can quote it and a developer can find the exact log entry.
 */
import { randomUUID } from 'node:crypto';
import { type IncomingMessage } from 'node:http';

const SAFE_INCOMING_ID = /^[\w-]{8,64}$/;

/** Reuses a well-formed id from a proxy, otherwise creates one. Used by pino-http. */
export function requestIdFor(req: IncomingMessage): string {
  const incoming = req.headers['x-request-id'];
  return typeof incoming === 'string' && SAFE_INCOMING_ID.test(incoming) ? incoming : randomUUID();
}
