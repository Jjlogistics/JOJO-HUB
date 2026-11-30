import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
  // Trim to tolerate copy-paste artifacts (leading/trailing whitespace or a
  // trailing newline) when the connection string is pasted into a host's
  // environment settings. An untrimmed URI makes the MongoDB driver throw
  // MongoParseError at startup, which previously surfaced only as a generic
  // DATABASE_CONNECTION_FAILED. The database name is trimmed for the same
  // reason so a stray space cannot select the wrong database.
  MONGODB_URI: z.string().trim().min(1, 'MONGODB_URI is required'),
  MONGODB_DATABASE: z.string().trim().min(1).default('jojohub'),
  MONGODB_MAX_POOL_SIZE: z.coerce.number().int().positive().max(1000).default(10),
  MONGODB_MIN_POOL_SIZE: z.coerce.number().int().nonnegative().max(1000).default(0),
  MONGODB_MAX_IDLE_TIME_MS: z.coerce.number().int().positive().default(30000),
  MONGODB_SOCKET_TIMEOUT_MS: z.coerce.number().int().positive().default(45000),
  MONGODB_SERVER_SELECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  MONGODB_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
  MONGODB_WAIT_QUEUE_TIMEOUT_MS: z.coerce.number().int().nonnegative().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // DEPLOYMENT_ENV distinguishes staging from production independently of
  // NODE_ENV, because a host such as Render may run both staging and production
  // with NODE_ENV=production. It drives database and CORS isolation rules.
  DEPLOYMENT_ENV: z.enum(['development', 'staging', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().optional(),
  JWT_SECRET: z.string().trim().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().trim().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  FIREBASE_PROJECT_ID: z.string().trim().optional(),
  FIREBASE_EMULATOR_ENABLED: z.enum(['true', 'false']).default('false'),
  FIREBASE_AUTH_EMULATOR_HOST: z.string().trim().optional(),
  FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS: z.enum(['true', 'false']).default('false'),
}).refine((data) => {
  if (!data.CORS_ORIGIN) return true
  const origins = data.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  if (origins.length === 0) return false
  for (const origin of origins) {
    try {
      const parsed = new URL(origin)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
    } catch {
      return false
    }
  }
  return true
}, {
  message: 'CORS_ORIGIN must contain valid comma-separated absolute http(s) URLs',
  path: ['CORS_ORIGIN'],
}).superRefine((data, ctx) => {
  if (data.JWT_SECRET === data.JWT_REFRESH_SECRET) {
    ctx.addIssue({
      code: 'custom',
      message: 'JWT_SECRET and JWT_REFRESH_SECRET must be different',
      path: ['JWT_REFRESH_SECRET'],
    })
  }

  // Database isolation. Staging must never silently fall back to the production
  // database name, and production must never be pointed at the staging name.
  if (data.DEPLOYMENT_ENV === 'staging' && data.MONGODB_DATABASE !== 'jojohub_staging') {
    ctx.addIssue({
      code: 'custom',
      message: 'MONGODB_DATABASE must be "jojohub_staging" when DEPLOYMENT_ENV is "staging"',
      path: ['MONGODB_DATABASE'],
    })
  }
  if (data.DEPLOYMENT_ENV === 'production' && data.MONGODB_DATABASE !== 'jojohub') {
    ctx.addIssue({
      code: 'custom',
      message: 'MONGODB_DATABASE must be "jojohub" when DEPLOYMENT_ENV is "production"',
      path: ['MONGODB_DATABASE'],
    })
  }
})

export function loadEnv() {
  const parsed = envSchema.safeParse(process.env)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Invalid environment configuration: ${issues}`)
  }
  return parsed.data
}
