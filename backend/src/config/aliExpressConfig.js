import { z } from 'zod'

const aliExpressEnvSchema = z.object({
  ALIEXPRESS_APP_KEY: z.string().trim().min(1, 'ALIEXPRESS_APP_KEY is required'),
  ALIEXPRESS_APP_SECRET: z.string().trim().min(1, 'ALIEXPRESS_APP_SECRET is required'),
  ALIEXPRESS_OAUTH_CALLBACK_URL: z.string().trim().min(1, 'ALIEXPRESS_OAUTH_CALLBACK_URL is required').url(),
  ALIEXPRESS_BASE_URL: z.string().trim().min(1, 'ALIEXPRESS_BASE_URL is required').url(),
  ALIEXPRESS_TOKEN_ENCRYPTION_KEY: z.string().trim().min(32, 'ALIEXPRESS_TOKEN_ENCRYPTION_KEY must be at least 32 characters'),
})

export function loadAliExpressConfig(env = process.env) {
  const parsed = aliExpressEnvSchema.safeParse(env)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Invalid AliExpress configuration: ${issues}`)
  }
  return parsed.data
}

export const ALIEXPRESS_API_VERSION = '2.0'
export const ALIEXPRESS_SIGN_METHOD = 'hmac-sha256'
export const ALIEXPRESS_SIGN_VERSION = '2'

// AliExpress Open Platform overseas (Singapore) endpoint.
// Individual APIs use either TOP or GOP protocol; the client selects per API.
export const ALIEXPRESS_OAUTH_AUTHORIZE_URL = 'https://api-sg.aliexpress.com/oauth/authorize'
export const ALIEXPRESS_OAUTH_TOKEN_CREATE = '/auth/token/create'
export const ALIEXPRESS_OAUTH_TOKEN_REFRESH = '/auth/token/refresh'

// Protocol mapping for documented AliExpress APIs.
// TOP protocol: parameter signing via app_secret + sorted params.
// GOP protocol: JSON body + access token in Authorization header.
export const API_PROTOCOL = Object.freeze({
  'aliexpress.ds.text.search': 'TOP',
  'aliexpress.ds.product.get': 'TOP',
  'aliexpress.ds.freight.query': 'TOP',
  'aliexpress.ds.order.create': 'TOP',
  'aliexpress.ds.order.afterpay': 'TOP',
  'aliexpress.trade.ds.order.get': 'TOP',
  'aliexpress.ds.order.tracking.get': 'TOP',
})

// APIs that are financially sensitive and must never be invoked by this integration.
export const BLOCKED_FINANCIAL_APIS = Object.freeze([
  'aliexpress.ds.order.create',
  'aliexpress.ds.order.afterpay',
])

// APIs that initiate shipment bookings and are blocked.
export const BLOCKED_SHIPMENT_APIS = Object.freeze([
  // aliexpress.ds.order.tracking.get is read-only and may be used later.
])
