/**
 * The process-wide logger. Request handlers use `req.log`, which adds the request id.
 * Never log passwords, tokens, cookies or personal data; the redact list is a safety net.
 */
import pino from 'pino';

const isDevelopment = process.env.NODE_ENV === 'development';

export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : (process.env.LOG_LEVEL ?? 'info'),
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      'req.headers["x-lead-secret"]',
      'req.headers["x-job-secret"]',
      'res.headers["set-cookie"]',
      '*.password',
    ],
    censor: '[redacted]',
  },
  ...(isDevelopment ? { transport: { target: 'pino-pretty', options: { singleLine: true } } } : {}),
});
