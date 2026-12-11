/**
 * Configuration, read once from environment variables and validated at start-up.
 * If anything is missing or wrong the process stops with a clear message instead of
 * failing later in a confusing way. Never read `process.env` anywhere else.
 */
import { z } from 'zod';

/** Development and test fall back to this key; production must set its own (checked below). */
const DEV_ONLY_ENCRYPTION_KEY = 'Z2Vla29zLWRldmVsb3BtZW50LW9ubHkta2V5LTAwMzI=';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    /** API_PORT wins over PORT, because many tools and hosts set PORT for their own use. */
    PORT: z.coerce.number().int().min(1).max(65_535).default(4200),
    MONGODB_URI: z
      .string()
      .regex(/^mongodb(\+srv)?:\/\//, 'MONGODB_URI must start with mongodb:// or mongodb+srv://'),
    APP_URL: z.url().default('http://localhost:5200'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
    CLIENT_DIST_DIR: z.string().min(1).optional(),

    /** 32 random bytes, base64. Encrypts two-step sign-in secrets. `openssl rand -base64 32` */
    MFA_ENCRYPTION_KEY: z.string().default(DEV_ONLY_ENCRYPTION_KEY),
    /** AUTH-07: the Owner must use two-step sign-in. Turn off only on a local machine. */
    OWNER_MFA_REQUIRED: booleanString.default(true),

    /** Shared secret for the scheduler calling POST /api/v1/jobs/tick. */
    JOB_SECRET: z.string().min(24).optional(),
    /** Shared secret for website forms posting leads (LEAD-06). */
    LEAD_WEBHOOK_SECRET: z.string().min(24).optional(),

    /** Email (nodemailer, SMTP). Leave SMTP_HOST empty to turn email off. */
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_SECURE: booleanString.optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().optional(),

    /** Web Push (PLUS-02). Generate with `npx web-push generate-vapid-keys`. */
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    VAPID_SUBJECT: z.string().default('mailto:admin@example.com'),

    // NFR-25: errors go to Sentry (free plan) when set; otherwise they are only logged.
    SENTRY_DSN: z.url().optional(),
    // Docker or a plain server: run the scheduled jobs in-process every N minutes.
    // Leave unset on Vercel, where GitHub Actions calls /jobs/tick instead.
    RUN_JOBS_EVERY_MINUTES: z.coerce.number().int().min(1).max(1440).optional(),
  })
  .superRefine((config, context) => {
    if (Buffer.from(config.MFA_ENCRYPTION_KEY, 'base64').length !== 32) {
      context.addIssue({ code: 'custom', path: ['MFA_ENCRYPTION_KEY'], message: 'Must be 32 bytes, base64' });
    }
    if (config.NODE_ENV === 'production' && config.MFA_ENCRYPTION_KEY === DEV_ONLY_ENCRYPTION_KEY) {
      context.addIssue({
        code: 'custom',
        path: ['MFA_ENCRYPTION_KEY'],
        message: 'Set a real key in production',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

/** Parses an environment object; exported separately so tests can check the rules. */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse({ ...source, PORT: source.API_PORT ?? source.PORT });
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment configuration:\n${problems.join('\n')}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** The validated configuration for this process. */
export function env(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}

/** Tests change settings (e.g. turn on email) and reset afterwards. */
export function overrideEnvForTests(values: Partial<Env>): void {
  cached = { ...env(), ...values };
}
