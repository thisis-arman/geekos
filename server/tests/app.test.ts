import { type ApiErrorBody, type HealthReport } from '@geekos/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

const app = createApp({ version: '9.9.9' });

describe('GET /api/v1/health', () => {
  it('reports ok with the version when the database is connected', async () => {
    const res = await request(app).get('/api/v1/health');
    const body = res.body as HealthReport;
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ status: 'ok', version: '9.9.9', database: 'connected' });
  });
});

describe('request ids', () => {
  it('returns a request id on every response', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-request-id']).toMatch(/^[\w-]{8,64}$/);
  });

  it('keeps a well-formed id sent by a proxy', async () => {
    const res = await request(app).get('/api/v1/health').set('X-Request-Id', 'proxy-id-12345');
    expect(res.headers['x-request-id']).toBe('proxy-id-12345');
  });

  it('replaces an id with unsafe characters', async () => {
    const res = await request(app).get('/api/v1/health').set('X-Request-Id', 'bad id {injected}');
    expect(res.headers['x-request-id']).not.toContain('bad');
  });
});

describe('errors', () => {
  it('answers unknown API routes with ROUTE_NOT_FOUND in the standard shape', async () => {
    const res = await request(app).get('/api/v1/nope');
    const body = res.body as ApiErrorBody;
    expect(res.status).toBe(404);
    expect(body.error.code).toBe('ROUTE_NOT_FOUND');
    expect(body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('answers malformed JSON with MALFORMED_JSON', async () => {
    const res = await request(app)
      .post('/api/v1/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":');
    expect(res.status).toBe(400);
    expect((res.body as ApiErrorBody).error.code).toBe('MALFORMED_JSON');
  });
});

describe('security headers', () => {
  it('sets a content security policy and hides the framework', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
