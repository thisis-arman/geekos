/**
 * Sends front-end crashes to the server, which forwards them to the error tracker (NFR-25).
 * At most 5 reports per page load, each distinct message once, and never the page's data.
 */
import { api } from './api';

const MAX_REPORTS = 5;
const sent = new Set<string>();

export function reportClientError(error: unknown): void {
  const normal =
    error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unknown error');
  const key = `${normal.name}:${normal.message}`;
  if (sent.size >= MAX_REPORTS || sent.has(key)) return;
  sent.add(key);
  api
    .post<void>('/client-errors', {
      name: normal.name.slice(0, 100),
      message: normal.message.slice(0, 1000),
      ...(normal.stack ? { stack: normal.stack.slice(0, 8000) } : {}),
      page: window.location.pathname.slice(0, 500),
    })
    .catch(() => undefined);
}

/** Listens for errors nothing else caught. Called once from main.tsx. */
export function installErrorReporting(): void {
  window.addEventListener('error', (event) => reportClientError(event.error ?? event.message));
  window.addEventListener('unhandledrejection', (event) => reportClientError(event.reason));
}
