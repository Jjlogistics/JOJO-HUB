import 'dotenv/config'
import { z } from 'zod'

const optionalTrimmedString = z.preprocess(
  (value) => typeof value === 'string' && !value.trim() ? undefined : value,
  z.string().trim().optional(),
)
const optionalEncryptionKey = z.preprocess(
  (value) => typeof value === 'string' && !value.trim() ? undefined : value,
  z.string().trim().min(32, 'ALIEXPRESS_ENCRYPTION_KEY must be at least 32 characters').optional(),
)
const optionalUrl = z.preprocess(
  (value) => typeof value === 'string' && !value.trim() ? undefined : value,
  z.string().url().optional(),
)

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
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().trim().min(1, 'CORS_ORIGIN is required'),
  JWT_SECRET: z.string().trim().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().trim().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  EMAIL_HOST: optionalTrimmedString,
  EMAIL_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  EMAIL_USER: optionalTrimmedString,
  EMAIL_PASS: z.string().optional(),
  RESEND_API_KEY: optionalTrimmedString,
  CLIENT_URL: optionalUrl,
  FRONTEND_BASE_URL: optionalUrl,
  ALIEXPRESS_APP_KEY: optionalTrimmedString,
  ALIEXPRESS_APP_SECRET: optionalTrimmedString,
  ALIEXPRESS_ENCRYPTION_KEY: optionalEncryptionKey,
  ALIEXPRESS_API_BASE_URL: z.string().url().default('https://api-sg.aliexpress.com'),
  ALIEXPRESS_REDIRECT_URI: optionalUrl,
  DISABLE_EMAIL_VERIFICATION: z.preprocess(
    (val) => val === 'true' || val === '1' || val === true,
    z.boolean().default(false)
  ),
}).refine((data) => {
  const origins = data.CORS_ORIGIN.split(',').map((origin) => origin.trim())
  if (origins.length === 0 || origins.some((origin) => !origin)) return false
  for (const origin of origins) {
    try {
      const url = new URL(origin)
      if (!['http:', 'https:'].includes(url.protocol) ||
        url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
        return false
      }
    } catch {
      return false
    }
  }
  return true
}, {
  message: 'CORS_ORIGIN must contain comma-separated HTTP(S) origins without paths',
  path: ['CORS_ORIGIN'],
}).superRefine((data, ctx) => {
  if (data.JWT_SECRET === data.JWT_REFRESH_SECRET) {
    ctx.addIssue({
      code: 'custom',
      message: 'JWT_SECRET and JWT_REFRESH_SECRET must be different',
      path: ['JWT_REFRESH_SECRET'],
    })
  }
  if (Boolean(data.EMAIL_USER) !== Boolean(data.EMAIL_PASS)) {
    ctx.addIssue({
      code: 'custom',
      message: 'EMAIL_USER and EMAIL_PASS must be configured together',
      path: ['EMAIL_USER'],
    })
  }
  if (data.NODE_ENV === 'production') {
    if (!data.EMAIL_HOST) {
      ctx.addIssue({
        code: 'custom',
        message: 'EMAIL_HOST is required in production',
        path: ['EMAIL_HOST'],
      })
    }
    if (!data.EMAIL_USER) {
      ctx.addIssue({
        code: 'custom',
        message: 'EMAIL_USER is required in production',
        path: ['EMAIL_USER'],
      })
    }
    if (!data.EMAIL_PASS) {
      ctx.addIssue({
        code: 'custom',
        message: 'EMAIL_PASS is required in production',
        path: ['EMAIL_PASS'],
      })
    }
    const frontendUrl = data.FRONTEND_BASE_URL || data.CLIENT_URL
    if (!frontendUrl) {
      ctx.addIssue({
        code: 'custom',
        message: 'FRONTEND_BASE_URL or CLIENT_URL is required in production',
        path: ['FRONTEND_BASE_URL'],
      })
    } else {
      const url = new URL(frontendUrl)
      if (url.protocol !== 'https:' || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) {
        ctx.addIssue({
          code: 'custom',
          message: 'Production frontend URL must be an HTTPS origin without a path',
          path: ['FRONTEND_BASE_URL'],
        })
      } else {
        const allowedOrigins = data.CORS_ORIGIN
          .split(',')
          .map((origin) => new URL(origin.trim()).origin)
        if (!allowedOrigins.includes(url.origin)) {
          ctx.addIssue({
            code: 'custom',
            message: 'CORS_ORIGIN must include the production frontend origin',
            path: ['CORS_ORIGIN'],
          })
        }
      }
    }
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
