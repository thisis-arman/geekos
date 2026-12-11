/**
 * Builds the Express application. It does not listen on a port, so the same app is used
 * by the long-running server (server.ts), the Vercel function (api/index.mjs) and tests.
 *
 * Order matters: security headers → logging with request id → body and cookie parsing →
 * CSRF check → session lookup → rate limit → routes → 404 → error handler. See docs/03-data-flows.md#every-request.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { logger } from './lib/logger';
import { redactUrl } from './lib/redactUrl';
import { authenticate, requireAuth } from './middleware/authenticate';
import { csrfProtection } from './middleware/csrf';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { apiRateLimit } from './middleware/rateLimit';
import { requestIdFor } from './middleware/requestId';
import { authRouter } from './modules/auth';
import { bootRouter } from './modules/boot/boot.routes';
import { clientErrorsRouter, healthRouter } from './modules/health';
import { departmentsRouter, holidaysRouter, settingsRouter, sitesRouter } from './modules/org';
import { peopleRouter } from './modules/people';
import { boardsRouter } from './modules/boards';
import { attendanceRouter, checkinsRouter } from './modules/checkins';
import { dayRouter } from './modules/day';
import { dataRouter } from './modules/data';
// Side effects only: registers the email digest job (PLUS-05).
import './modules/digests';
import { oneOnOnesRouter, profileRouter, scorecardsRouter } from './modules/growth';
import { insightRouter, publicWallRouter } from './modules/insight';
import { leadPipelinesRouter, leadsRouter } from './modules/leads';
import { leaveRouter } from './modules/leave';
import { csLogRouter, siteNumbersRouter } from './modules/sites';
import { pushRouter } from './modules/push';
import { notesRouter, sopsRouter, templatesRouter } from './modules/library';
import { notificationsRouter } from './modules/notifications';
import { searchRouter } from './modules/search';
import { jobsRouter } from './modules/jobs';
import { commentsRouter, reviewRouter, tasksRouter } from './modules/tasks';
import { timeEntriesRouter, timerRouter } from './modules/time';

export interface AppOptions {
  /** Shown by the health check. */
  version?: string;
  /** Folder of the built client; when set, the API also serves the app (one origin). */
  clientDistDir?: string;
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // one proxy in front (Vercel or Nginx): needed for real client IPs

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com'],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
    }),
  );
  app.use(
    pinoHttp({
      logger,
      // Tokens in URLs (wall link, website-form key) never reach the logs.
      serializers: { req: (req: { url?: string }) => ({ ...req, url: redactUrl(req.url ?? '') }) },
      genReqId: (req, res) => {
        const id = requestIdFor(req);
        res.setHeader('X-Request-Id', id);
        return id;
      },
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const api = express.Router();
  api.use('/health', healthRouter(options.version ?? '0.0.0'));
  api.use(csrfProtection, authenticate, apiRateLimit);
  api.use('/auth', authRouter());
  api.use('/jobs', jobsRouter());
  api.use('/client-errors', clientErrorsRouter());
  api.use('/wall', publicWallRouter());
  // Leads mount their own sign-in check so website forms can post to /leads/webhook.
  api.use('/leads', leadsRouter());

  // Everything below needs a signed-in person who has finished account setup.
  const signedIn = requireAuth();
  api.use('/boot', signedIn, bootRouter());
  api.use('/people', signedIn, peopleRouter());
  api.use('/settings', signedIn, settingsRouter());
  api.use('/departments', signedIn, departmentsRouter());
  api.use('/sites', signedIn, sitesRouter());
  api.use('/holidays', signedIn, holidaysRouter());
  api.use('/tasks', signedIn, tasksRouter());
  api.use('/comments', signedIn, commentsRouter());
  api.use('/review', signedIn, reviewRouter());
  api.use('/notifications', signedIn, notificationsRouter());
  api.use('/search', signedIn, searchRouter());
  api.use('/checkins', signedIn, checkinsRouter());
  api.use('/attendance', signedIn, attendanceRouter());
  api.use('/leave', signedIn, leaveRouter());
  api.use('/sops', signedIn, sopsRouter());
  api.use('/templates', signedIn, templatesRouter());
  api.use('/notes', signedIn, notesRouter());
  api.use('/people', signedIn, profileRouter());
  api.use('/scorecards', signedIn, scorecardsRouter());
  api.use('/one-on-ones', signedIn, oneOnOnesRouter());
  api.use('/push', signedIn, pushRouter());
  api.use('/insight', signedIn, insightRouter());
  api.use('/lead-pipelines', signedIn, leadPipelinesRouter());
  api.use('/data', signedIn, dataRouter());
  api.use('/site-numbers', signedIn, siteNumbersRouter());
  api.use('/cs-log', signedIn, csLogRouter());
  api.use('/day', signedIn, dayRouter());
  api.use('/boards', signedIn, boardsRouter());
  api.use('/timer', signedIn, timerRouter());
  api.use('/time-entries', signedIn, timeEntriesRouter());
  api.use(notFoundHandler);
  app.use('/api/v1', api);

  if (options.clientDistDir) serveClient(app, options.clientDistDir);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

/** Serves the built React app and falls back to index.html for client-side routes. */
function serveClient(app: Express, clientDistDir: string): void {
  const root = path.resolve(clientDistDir);
  const indexFile = path.join(root, 'index.html');
  if (!existsSync(indexFile)) {
    logger.warn({ root }, 'CLIENT_DIST_DIR has no index.html; the app will not be served');
    return;
  }
  app.use(express.static(root, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api\/).*/, (_req, res) => res.sendFile(indexFile));
}
