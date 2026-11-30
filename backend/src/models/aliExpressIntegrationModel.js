import { withTimestamps } from './common.js'

export const COLLECTION = 'aliExpressIntegrations'

export const CONNECTION_STATUS = Object.freeze([
  'disconnected',
  'pending',
  'connected',
  'error',
  'expired',
])

export const INTEGRATION_PROVIDER = Object.freeze('aliexpress')

export const ALIEXPRESS_PERMISSIONS = Object.freeze([
  'aliexpress:read',
  'aliexpress:write',
  'aliexpress:authorize',
  'aliexpress:manage',
])

const MAX_ACCOUNT_ID_LENGTH = 128
const MAX_ERROR_MESSAGE_LENGTH = 1000

function isValidStatus(value) {
  return CONNECTION_STATUS.includes(value)
}

export function validateAliExpressIntegration(data = {}) {
  const errors = []

  if (data.provider !== undefined && data.provider !== null && data.provider !== INTEGRATION_PROVIDER) {
    errors.push('provider must be "aliexpress"')
  }

  if (data.status !== undefined && data.status !== null && !isValidStatus(data.status)) {
    errors.push('status is invalid')
  }

  if (data.aliexpressAccountId !== undefined && data.aliexpressAccountId !== null &&
    (typeof data.aliexpressAccountId !== 'string' || data.aliexpressAccountId.trim().length === 0 ||
      data.aliexpressAccountId.length > MAX_ACCOUNT_ID_LENGTH)) {
    errors.push('aliexpress account ID is invalid')
  }

  if (data.encryptedAccessToken !== undefined && data.encryptedAccessToken !== null &&
    typeof data.encryptedAccessToken !== 'string') {
    errors.push('encrypted access token must be a string')
  }

  if (data.encryptedRefreshToken !== undefined && data.encryptedRefreshToken !== null &&
    typeof data.encryptedRefreshToken !== 'string') {
    errors.push('encrypted refresh token must be a string')
  }

  if (data.accessTokenExpiresAt !== undefined && data.accessTokenExpiresAt !== null &&
    !(data.accessTokenExpiresAt instanceof Date) && Number.isNaN(Date.parse(data.accessTokenExpiresAt))) {
    errors.push('access token expiry must be a valid date')
  }

  if (data.refreshTokenExpiresAt !== undefined && data.refreshTokenExpiresAt !== null &&
    !(data.refreshTokenExpiresAt instanceof Date) && Number.isNaN(Date.parse(data.refreshTokenExpiresAt))) {
    errors.push('refresh token expiry must be a valid date')
  }

  if (data.lastError !== undefined && data.lastError !== null &&
    (typeof data.lastError !== 'string' || data.lastError.length > MAX_ERROR_MESSAGE_LENGTH)) {
    errors.push('last error must be a string of at most 1000 characters')
  }

  if (errors.length) return { valid: false, errors }

  return {
    valid: true,
    value: withTimestamps({
      provider: INTEGRATION_PROVIDER,
      status: data.status || 'disconnected',
      aliexpressAccountId: data.aliexpressAccountId || null,
      encryptedAccessToken: data.encryptedAccessToken || null,
      encryptedRefreshToken: data.encryptedRefreshToken || null,
      accessTokenExpiresAt: data.accessTokenExpiresAt || null,
      refreshTokenExpiresAt: data.refreshTokenExpiresAt || null,
      authorizedAt: data.authorizedAt || null,
      lastSuccessfulConnectionAt: data.lastSuccessfulConnectionAt || null,
      lastRefreshAttemptAt: data.lastRefreshAttemptAt || null,
      lastError: data.lastError || null,
      ...data,
    }),
  }
}

export function validateAliExpressIntegrationUpdate(data = {}) {
  const errors = []

  if (data.status !== undefined && data.status !== null && !isValidStatus(data.status)) {
    errors.push('status is invalid')
  }
  if (data.aliexpressAccountId !== undefined && data.aliexpressAccountId !== null &&
    (typeof data.aliexpressAccountId !== 'string' || data.aliexpressAccountId.trim().length === 0)) {
    errors.push('aliexpress account ID is invalid')
  }
  if (data.lastError !== undefined && data.lastError !== null &&
    (typeof data.lastError !== 'string' || data.lastError.length > MAX_ERROR_MESSAGE_LENGTH)) {
    errors.push('last error must be a string of at most 1000 characters')
  }

  if (errors.length) return { valid: false, errors }
  return { valid: true, value: data }
}

export function sanitize(integration) {
  if (!integration) return null
  return {
    id: String(integration._id || integration.id || ''),
    provider: integration.provider,
    status: integration.status,
    aliexpressAccountId: integration.aliexpressAccountId,
    accessTokenExpiresAt: integration.accessTokenExpiresAt,
    refreshTokenExpiresAt: integration.refreshTokenExpiresAt,
    authorizedAt: integration.authorizedAt,
    lastSuccessfulConnectionAt: integration.lastSuccessfulConnectionAt,
    lastRefreshAttemptAt: integration.lastRefreshAttemptAt,
    lastError: integration.lastError,
    hasAccessToken: Boolean(integration.encryptedAccessToken),
    hasRefreshToken: Boolean(integration.encryptedRefreshToken),
    createdAt: integration.createdAt,
    updatedAt: integration.updatedAt,
  }
}

export const indexes = [
  { key: { provider: 1 }, unique: true },
  { key: { status: 1, updatedAt: -1 } },
]
