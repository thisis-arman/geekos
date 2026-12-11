/**
 * The MongoDB connection. One connection per process, reused across requests; on serverless
 * the module stays warm between invocations, so the cached promise avoids reconnecting.
 */
import mongoose from 'mongoose';
import { logger } from '../lib/logger';

// Queries for fields that are not in the schema are rejected rather than silently matching
// everything. (The global `sanitizeFilter` and `strict: 'throw'` are deliberately NOT used:
// they broke transaction retries in an earlier project.)
mongoose.set('strictQuery', true);

let connecting: Promise<typeof mongoose> | undefined;

export async function connectDatabase(uri: string): Promise<typeof mongoose> {
  connecting ??= mongoose
    .connect(uri, {
      serverSelectionTimeoutMS: 10_000,
      // In production indexes are built once per deploy (a sync-indexes script arrives with the
      // first models in checkpoint 2), not on every serverless cold start.
      autoIndex: process.env.NODE_ENV !== 'production',
    })
    .then((connection) => {
      logger.info({ database: connection.connection.name }, 'database connected');
      return connection;
    })
    .catch((error: unknown) => {
      connecting = undefined; // allow the next request to try again
      throw error;
    });
  return connecting;
}

export async function disconnectDatabase(): Promise<void> {
  connecting = undefined;
  await mongoose.disconnect();
}

export function isDatabaseConnected(): boolean {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}
