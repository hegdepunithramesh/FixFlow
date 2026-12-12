const { z } = require('zod');

const originList = z
  .string()
  .min(1, 'CLIENT_ORIGINS is required')
  .transform((value) =>
    value
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean),
  )
  .refine((origins) => origins.length > 0, {
    message: 'CLIENT_ORIGINS must contain at least one origin',
  })
  .refine(
    (origins) =>
      origins.every((origin) => {
        try {
          const parsed = new URL(origin);
          return ['http:', 'https:'].includes(parsed.protocol) && parsed.origin === origin;
        } catch {
          return false;
        }
      }),
    {
      message:
        'CLIENT_ORIGINS must contain exact http(s) origins without paths or trailing slashes',
    },
  );

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(4000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  CLIENT_ORIGINS: originList,
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent']).default('info'),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  COOKIE_DOMAIN: z.string().min(1).optional(),
  COOKIE_SAME_SITE: z.enum(['lax', 'none']).optional(),
});

/**
 * Pure environment parser. It never reads process.env or a .env file, so tests
 * can validate configuration with controlled input only.
 */
function parseEnv(raw = {}) {
  const result = envSchema.safeParse(raw);

  if (!result.success) {
    const details = result.error.flatten().fieldErrors;
    throw new Error(`Invalid environment configuration: ${JSON.stringify(details)}`);
  }

  return result.data;
}

module.exports = { parseEnv };
