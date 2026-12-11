/**
 * The last middleware: turns any error into the standard error body (see ApiErrorBody in
 * @geekos/shared). Expected errors keep their message; unexpected ones are logged in full
 * and the person only sees a generic message with the request id.
 */
import { type ApiErrorBody } from '@geekos/shared';
import { type ErrorRequestHandler, type RequestHandler } from 'express';
import { AppError } from '../lib/errors';
import { reportError } from '../lib/errorReporter';

/** Errors raised by body-parser have a `type` and a `status`. */
function bodyParserError(error: unknown): AppError | undefined {
  if (typeof error !== 'object' || error === null || !('type' in error)) return undefined;
  switch ((error as { type: string }).type) {
    case 'entity.parse.failed':
      return new AppError(400, 'MALFORMED_JSON', 'The request body is not valid JSON.');
    case 'entity.too.large':
      return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
    default:
      return undefined;
  }
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `No endpoint for ${req.method} ${req.path}.`));
};

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, _next) => {
  const known = error instanceof AppError ? error : bodyParserError(error);
  const requestId = String(req.id ?? '');

  if (!known) {
    req.log.error({ err: error }, 'unhandled error');
    reportError(error, {
      source: 'server',
      requestId,
      route: `${req.method} ${req.originalUrl.split('?')[0] ?? ''}`,
    });
    const body: ApiErrorBody = {
      error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side.', requestId },
    };
    res.status(500).json(body);
    return;
  }

  const body: ApiErrorBody = {
    error: {
      code: known.code,
      message: known.message,
      ...(known.options.field ? { field: known.options.field } : {}),
      ...(known.options.details ? { details: known.options.details } : {}),
      requestId,
    },
  };
  res.status(known.status).json(body);
};
