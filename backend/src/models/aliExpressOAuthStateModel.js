import { withTimestamps } from './common.js'

export const COLLECTION = 'aliExpressOAuthStates'

// Pending OAuth authorization states are short-lived: ten minutes mirrors the
// AliExpress authorization code lifetime and bounds the replay window.
export const STATE_TTL_MS = 10 * 60 * 1000

const MAX_STATE_LENGTH = 128
const MAX_ADMIN_ID_LENGTH = 128

function isValidState(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_STATE_LENGTH
}

function isValidAdminId(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= MAX_ADMIN_ID_LENGTH
}

export function validateAliExpressOAuthState(data = {}) {
  const errors = []

  if (!isValidState(data.state)) {
    errors.push('state is required and must be a non-empty string')
  }

  if (!isValidAdminId(data.adminId)) {
    errors.push('adminId is required and must be a non-empty string')
  }

  if (data.expiresAt !== undefined && data.expiresAt !== null && !(data.expiresAt instanceof Date) && Number.isNaN(Date.parse(data.expiresAt))) {
    errors.push('expiresAt must be a valid date')
  }

  if (errors.length) return { valid: false, errors }

  return {
    valid: true,
    value: withTimestamps({
      state: data.state,
      adminId: data.adminId,
      expiresAt: data.expiresAt || new Date(Date.now() + STATE_TTL_MS),
      ...data,
    }),
  }
}

export function sanitizeOAuthState(state) {
  if (!state) return null
  return {
    state: state.state,
    adminId: state.adminId,
    expiresAt: state.expiresAt,
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  }
}

export const indexes = [
  { key: { state: 1 }, unique: true },
]
