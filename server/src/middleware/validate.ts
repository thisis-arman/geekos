/**
 * Validates `req.body`, `req.query` and `req.params` against zod schemas before the
 * controller runs, and replaces them with the parsed (typed, defaulted) values.
 * Controllers read the parsed values with `validated(req)`.
 */
import { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { type z } from 'zod';
import { errors, type FieldProblem } from '../lib/errors';

interface Schemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

type Parsed<S extends Schemas> = {
  [K in keyof S]: S[K] extends z.ZodType ? z.infer<S[K]> : never;
};

const VALIDATED = Symbol('validated');
type WithValidated = Request & { [VALIDATED]?: Record<string, unknown> };

function toProblems(error: z.ZodError, where: string): FieldProblem[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : where,
    message: issue.message,
  }));
}

export function validate<S extends Schemas>(schemas: S): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed: Record<string, unknown> = {};
    const problems: FieldProblem[] = [];
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) parsed[part] = result.data;
      else problems.push(...toProblems(result.error, part));
    }
    if (problems.length > 0) return next(errors.validation(problems));
    (req as WithValidated)[VALIDATED] = parsed;
    next();
  };
}

/** The values parsed by `validate()` for this request. */
export function validated<S extends Schemas>(req: Request, _schemas: S): Parsed<S> {
  return ((req as WithValidated)[VALIDATED] ?? {}) as Parsed<S>;
}
