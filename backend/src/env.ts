import { z } from 'zod';

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL must be set'),
    CORS_ORIGINS: z
      .string()
      .min(1, 'CORS_ORIGINS must be set')
      .transform((raw) =>
        raw
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      )
      .refine((origins) => origins.length > 0, 'CORS_ORIGINS must contain at least one origin'),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    APP_ENCRYPTION_KEY: z
      .string()
      .min(1, 'APP_ENCRYPTION_KEY must be set (32-byte base64)')
      .refine((val) => {
        try {
          return Buffer.from(val, 'base64').length === 32;
        } catch {
          return false;
        }
      }, 'APP_ENCRYPTION_KEY must decode to 32 bytes from base64'),
    RECEIPT_PRIVATE_KEY: z.string().default(''),
    AI_ENABLED: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    AI_PROVIDER: z.enum(['auto', 'anthropic', 'gemini']).default('auto'),
    AI_MODEL: z.string().default(''),
    AI_MAX_TURNS: z.coerce.number().int().min(1).max(12).default(8),
    AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(15000),
    ANTHROPIC_API_KEY: z.string().default(''),
    GOOGLE_API_KEY: z.string().default(''),
    HASAB_API_KEY: z.string().default(''),
    STAFF_MFA_REQUIRED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    PAYMENT_MODE: z.enum(['mock', 'live']).default('mock'),
    TELEBIRR_MERCHANT_ID: z.string().default(''),
    TELEBIRR_APP_ID: z.string().default(''),
    TELEBIRR_APP_KEY: z.string().default(''),
    TELEBIRR_WEBHOOK_SECRET: z.string().default(''),
    CHAPA_SECRET_KEY: z.string().default(''),
    CHAPA_WEBHOOK_SECRET: z.string().default(''),
    RECEIPT_UPLOAD_DIR: z.string().default('./data/receipts'),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && !env.STAFF_MFA_REQUIRED) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['STAFF_MFA_REQUIRED'],
        message: 'STAFF_MFA_REQUIRED cannot be false when NODE_ENV=production',
      });
    }
  });

export type AppEnv = z.infer<typeof EnvSchema>;

export function parseEnv(rawEnv: Record<string, string | undefined>): AppEnv {
  const parsed = EnvSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid API environment configuration:\n${details}`);
  }
  return parsed.data;
}

export function loadEnv(): AppEnv {
  return parseEnv(process.env);
}
