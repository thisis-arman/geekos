import { localDaySchema, type ApiErrorBody } from '@geekos/shared';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../src/middleware/errorHandler';
import { validate, validated } from '../src/middleware/validate';
import { pinoHttp } from 'pino-http';
import { logger } from '../src/lib/logger';

const schemas = {
  query: z.strictObject({ day: localDaySchema, limit: z.coerce.number().int().default(10) }),
};

const app = express();
app.use(pinoHttp({ logger }));
app.get('/echo', validate(schemas), (req, res) => {
  res.json(validated(req, schemas).query);
});
app.use(errorHandler);

describe('validate middleware', () => {
  it('passes parsed and defaulted values to the handler', async () => {
    const res = await request(app).get('/echo?day=2026-12-14');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ day: '2026-12-14', limit: 10 });
  });

  it('rejects bad input with the failing field named', async () => {
    const res = await request(app).get('/echo?day=2026-02-30');
    const body = res.body as ApiErrorBody;
    expect(res.status).toBe(400);
    expect(body.error).toMatchObject({ code: 'VALIDATION_FAILED', field: 'day' });
  });

  it('rejects fields it does not know', async () => {
    const res = await request(app).get('/echo?day=2026-12-14&role=owner');
    expect(res.status).toBe(400);
  });
});

describe('redactUrl', () => {
  it('hides wall tokens and form keys', async () => {
    const { redactUrl } = await import('../src/lib/redactUrl');
    expect(redactUrl('/api/v1/wall/abc123?x=1')).toBe('/api/v1/wall/[redacted]?x=1');
    expect(redactUrl('/api/v1/leads/webhook?site=a.test&key=s3cret')).toBe(
      '/api/v1/leads/webhook?site=a.test&key=[redacted]',
    );
  });
});
