import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  MONGODB_DATABASE: z.string().min(1).default('jojohub'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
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
      new URL(origin)
    } catch {
      return false
    }
  }
  return true
}, {
  message: 'CORS_ORIGIN must contain valid comma-separated URLs',
  path: ['CORS_ORIGIN'],
}).superRefine((data, ctx) => {
  if (data.JWT_SECRET === data.JWT_REFRESH_SECRET) {
    ctx.addIssue({
      code: 'custom',
      message: 'JWT_SECRET and JWT_REFRESH_SECRET must be different',
      path: ['JWT_REFRESH_SECRET'],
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
