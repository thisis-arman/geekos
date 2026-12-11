/**
 * POST /api/v1/client-errors: the app reports its own crashes here (NFR-25), and the server
 * forwards them to the error tracker. Works signed out too; limited to 20 a minute per person.
 */
import { Router } from 'express';
import { z } from 'zod';
import { reportError } from '../../lib/errorReporter';
import { rateLimit } from '../../middleware/rateLimit';
import { validate, validated } from '../../middleware/validate';

const schemas = {
  report: {
    body: z.strictObject({
      name: z.string().max(100).default('Error'),
      message: z.string().max(1000),
      stack: z.string().max(8000).optional(),
      page: z.string().max(500),
      release: z.string().max(40).optional(),
    }),
  },
};

export function clientErrorsRouter(): Router {
  const router = Router();
  router.post(
    '/',
    rateLimit({
      name: 'client-errors',
      limit: 20,
      windowMs: 60_000,
      key: (req) => req.actor?.id ?? req.ip ?? 'unknown',
    }),
    validate(schemas.report),
    (req, res) => {
      const { body } = validated(req, schemas.report);
      req.log.warn(
        { clientError: { name: body.name, message: body.message, page: body.page } },
        'client error',
      );
      reportError(
        { name: body.name, message: body.message, ...(body.stack ? { stack: body.stack } : {}) },
        {
          source: 'client',
          page: body.page,
          requestId: String(req.id ?? ''),
          ...(body.release ? { release: body.release } : {}),
          ...(req.get('user-agent') ? { userAgent: req.get('user-agent') } : {}),
        },
      );
      res.status(204).end();
    },
  );
  return router;
}
