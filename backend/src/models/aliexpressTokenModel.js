import { requireString, withTimestamps } from './common.js'

export const COLLECTION = 'aliexpressTokens'

const MAX_SCOPE_LENGTH = 500

export function validateAliExpressToken(data = {}) {
  const errors = []

  requireString(data.appKey, 'appKey', errors)
  if (typeof data.appKey === 'string' && data.appKey.length > 200) {
    errors.push('appKey must not exceed 200 characters')
  }

  requireString(data.encryptedAccessToken, 'encryptedAccessToken', errors)
  requireString(data.encryptedRefreshToken, 'encryptedRefreshToken', errors)

  if (data.scope !== undefined && data.scope !== null) {
    if (typeof data.scope !== 'string' || data.scope.length > MAX_SCOPE_LENGTH) {
      errors.push('scope must be a string not exceeding 500 characters')
    }
  }

  if (data.oauthState !== undefined && data.oauthState !== null && typeof data.oauthState !== 'string') {
    errors.push('oauthState must be a string')
  }

  if (data.oauthRedirectUri !== undefined && data.oauthRedirectUri !== null && typeof data.oauthRedirectUri !== 'string') {
    errors.push('oauthRedirectUri must be a string')
  }

  if (data.oauthStateExpiresAt !== undefined && data.oauthStateExpiresAt !== null && !(data.oauthStateExpiresAt instanceof Date) && isNaN(Date.parse(data.oauthStateExpiresAt))) {
    errors.push('oauthStateExpiresAt must be a valid Date or ISO string')
  }

  if (data.expiresAt !== undefined && data.expiresAt !== null && !(data.expiresAt instanceof Date) && isNaN(Date.parse(data.expiresAt))) {
    errors.push('expiresAt must be a valid Date or ISO string')
  }

  if (data.refreshExpiresAt !== undefined && data.refreshExpiresAt !== null && !(data.refreshExpiresAt instanceof Date) && isNaN(Date.parse(data.refreshExpiresAt))) {
    errors.push('refreshExpiresAt must be a valid Date or ISO string')
  }

  if (errors.length) return { valid: false, errors }

  return {
    valid: true,
    value: withTimestamps({
      ...data,
      appKey: data.appKey.trim(),
      scope: data.scope || null,
      expiresAt: data.expiresAt ? new Date(data.expiresAt) : null,
      refreshExpiresAt: data.refreshExpiresAt ? new Date(data.refreshExpiresAt) : null,
    }),
  }
}

export function sanitize(token) {
  if (!token) return null
  return {
    ...token,
    id: String(token._id || token.id || ''),
    encryptedAccessToken: undefined,
    encryptedRefreshToken: undefined,
  }
}

export const indexes = [
  { key: { appKey: 1 }, unique: true },
  { key: { expiresAt: 1 } },
]