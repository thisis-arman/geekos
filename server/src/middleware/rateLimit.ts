/**
 * Rate limits stored in MongoDB, so every server instance shares the same counters (NFR-13).
 */
import { type Request, type RequestHandler } from 'express';
import { AppError } from '../lib/errors';
import { RateLimit } from '../modules/platform/rateLimit.model';

export interface LimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/** Counts one hit in `bucket`; allowed while the count stays within `limit` per window. */
export async function hit(
  bucket: string,
  limit: number,
  windowMs: number,
  now = new Date(),
): Promise<LimitResult> {
  const current = await RateLimit.findOneAndUpdate(
    { _id: bucket, resetAt: { $gt: now } },
    { $inc: { count: 1 } },
    { new: true },
  ).lean();
  if (current) {
    return {
      allowed: current.count <= limit,
      retryAfterSeconds: Math.ceil((current.resetAt.getTime() - now.getTime()) / 1000),
    };
  }
  const resetAt = new Date(now.getTime() + windowMs);
  try {
    await RateLimit.updateOne({ _id: bucket }, { $set: { count: 1, resetAt } }, { upsert: true });
  } catch (error) {
    // Two first hits at the same moment: the other request created the bucket; count again.
    if ((error as { code?: number }).code === 11000) return hit(bucket, limit, windowMs, now);
    throw error;
  }
  return { allowed: true, retryAfterSeconds: Math.ceil(windowMs / 1000) };
}

/** Clears a bucket, e.g. after a successful sign-in. */
export async function clearBucket(bucket: string): Promise<void> {
  await RateLimit.deleteOne({ _id: bucket });
}

interface LimitOptions {
  name: string;
  limit: number;
  windowMs: number;
  key: (req: Request) => string;
}

export function rateLimit(options: LimitOptions): RequestHandler {
  return async (req, res, next) => {
    const result = await hit(`${options.name}:${options.key(req)}`, options.limit, options.windowMs);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      return next(
        new AppError(429, 'RATE_LIMITED', 'Too many requests. Please wait a moment and try again.'),
      );
    }
    next();
  };
}

/** NFR-13: 300 requests per minute per person (or per IP before sign-in). */
export const apiRateLimit = rateLimit({
  name: 'api',
  limit: 300,
  windowMs: 60_000,
  key: (req) => req.actor?.id ?? req.ip ?? 'unknown',
});
