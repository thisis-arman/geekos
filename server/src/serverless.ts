/**
 * Request handler for serverless platforms (Vercel). The app is built once per warm
 * instance and the database connection is reused; api/index.mjs re-exports this.
 */
import { type IncomingMessage, type ServerResponse } from 'node:http';
import { createApp } from './app';
import { connectDatabase } from './config/db';
import { env } from './config/env';
import { APP_VERSION } from './version';

const app = createApp({ version: APP_VERSION });

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await connectDatabase(env().MONGODB_URI);
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}
