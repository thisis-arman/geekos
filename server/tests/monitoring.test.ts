import { afterEach, describe, expect, it } from 'vitest';
import { setErrorTransport } from '../src/lib/errorReporter';
import { anonymousClient } from './helpers';

afterEach(() => {
  setErrorTransport(null);
  delete process.env.SENTRY_DSN;
});

describe('error reporting (NFR-25)', () => {
  it('forwards front-end crashes to the tracker without personal data, and validates them', async () => {
    process.env.SENTRY_DSN = 'https://publickey@o1.ingest.example.test/42';
    const calls: { url: string; init: RequestInit }[] = [];
    setErrorTransport(async (url, init) => calls.push({ url, init }));

    const client = await anonymousClient();
    const res = await client.post('/client-errors', {
      name: 'TypeError',
      message: 'x is undefined',
      stack: 'TypeError: x is undefined\n    at MyDay',
      page: '/wall/secret-token',
    });
    expect(res.status).toBe(204);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://o1.ingest.example.test/api/42/envelope/');
    expect(new Headers(calls[0]?.init.headers).get('X-Sentry-Auth')).toContain('sentry_key=publickey');
    const body = String(calls[0]?.init.body);
    expect(body).toContain('x is undefined');
    expect(body).toContain('/wall/[redacted]');
    expect(body).not.toContain('secret-token');

    expect((await client.post('/client-errors', { message: 'no page' })).status).toBe(400);
  });

  it('only logs when no tracker is set', async () => {
    const calls: unknown[] = [];
    setErrorTransport(async (url) => calls.push(url));
    const client = await anonymousClient();
    expect((await client.post('/client-errors', { message: 'boom', page: '/' })).status).toBe(204);
    expect(calls).toHaveLength(0);
  });
});
