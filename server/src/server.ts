/**
 * Starts GeekOS as a long-running server (local development and Docker).
 * On Vercel, api/index.mjs uses createApp() directly instead.
 */
import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { reportError } from './lib/errorReporter';
import { logger } from './lib/logger';
import { runJobs } from './modules/jobs';
import { APP_VERSION } from './version';

async function main(): Promise<void> {
  const config = env();
  await connectDatabase(config.MONGODB_URI);

  const app = createApp({
    version: APP_VERSION,
    ...(config.CLIENT_DIST_DIR ? { clientDistDir: config.CLIENT_DIST_DIR } : {}),
  });
  const server = app.listen(config.PORT, () => {
    logger.info({ port: config.PORT, env: config.NODE_ENV }, 'GeekOS API listening');
  });

  // Without an outside scheduler (Docker), run the jobs here. Jobs take locks, so several
  // instances doing this is safe.
  const every = config.RUN_JOBS_EVERY_MINUTES;
  const jobTimer = every
    ? setInterval(() => {
        runJobs().catch((error: unknown) => {
          logger.error({ err: error }, 'scheduled jobs failed');
          reportError(error, { source: 'server', route: 'jobs' });
        });
      }, every * 60_000)
    : null;
  process.on('unhandledRejection', (reason) => {
    logger.error({ err: reason }, 'unhandled rejection');
    reportError(reason, { source: 'server', route: 'unhandledRejection' });
  });

  // Finish in-flight requests, then close the database, when the platform stops us.
  const shutdown = (signal: string) => {
    logger.info({ signal }, 'shutting down');
    if (jobTimer) clearInterval(jobTimer);
    server.close(() => {
      void disconnectDatabase().finally(() => process.exit(0));
    });
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error: unknown) => {
  logger.fatal({ err: error }, 'failed to start');
  process.exit(1);
});
