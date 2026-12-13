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

const encryptionKey = z
  .string()
  .min(1, 'Refresh-token encryption key is required')
  .refine(
    (value) => {
      try {
        return Buffer.from(value, 'base64').length === 32;
      } catch {
        return false;
      }
    },
    { message: 'Refresh-token encryption key must be base64 encoding of exactly 32 bytes' },
  );

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().max(65535).default(4000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    CLIENT_ORIGINS: originList,
    LOG_LEVEL: z
      .enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal', 'silent'])
      .default('info'),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    REGISTER_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),
    LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
    REFRESH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
    LOGOUT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
    FAILED_LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(5),

    COOKIE_DOMAIN: z.string().min(1).optional(),
    COOKIE_SAME_SITE: z.enum(['lax', 'none']).optional(),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    FINGERPRINT_HASH_SECRET: z
      .string()
      .min(32, 'FINGERPRINT_HASH_SECRET must be at least 32 characters'),

    REFRESH_TOKEN_ENCRYPTION_KEY: encryptionKey,
    REFRESH_TOKEN_ENCRYPTION_KEY_ID: z.string().min(1, 'Encryption key id is required'),
    REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY: encryptionKey.optional(),
    REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY_ID: z.string().min(1).optional(),

    TRUST_PROXY: z.coerce.number().int().nonnegative().optional(),
  })
  .superRefine((value, ctx) => {
    const hasPreviousKey = Boolean(value.REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY);
    const hasPreviousKeyId = Boolean(value.REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY_ID);
    if (hasPreviousKey !== hasPreviousKeyId) {
      ctx.addIssue({
        code: 'custom',
        path: ['REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY'],
        message:
          'REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY and REFRESH_TOKEN_ENCRYPTION_PREVIOUS_KEY_ID must be configured together',
      });
    }
  });

/** Pure environment parser. Never reads process.env or a .env file. */
function parseEnv(raw = {}) {
  const result = envSchema.safeParse(raw);

  if (!result.success) {
    const details = result.error.flatten().fieldErrors;
    throw new Error(`Invalid environment configuration: ${JSON.stringify(details)}`);
  }

  return result.data;
}

module.exports = { parseEnv };
