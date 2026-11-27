import { withTimestamps } from './common.js'
import { normalizeEmail } from '../utils/emailIdentity.js'

export const COLLECTION = 'users'

const AUTH_PROVIDER_VALUES = new Set(['password', 'google', 'mixed', 'unknown'])

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

export function validate(data = {}) {
  const errors = []
  const emailResult = normalizeEmail(data.email)
  if (!emailResult.valid) errors.push(emailResult.error.message)

  if (data.firebaseUid !== undefined && data.firebaseUid !== null) {
    if (!nonEmptyString(data.firebaseUid)) {
      errors.push('firebaseUid must be a non-empty string')
    }
  }
  if (data.emailNormalized !== undefined && data.emailNormalized !== null) {
    if (!nonEmptyString(data.emailNormalized)) {
      errors.push('emailNormalized must be a non-empty string')
    } else if (data.emailNormalized !== data.emailNormalized.toLowerCase()) {
      errors.push('emailNormalized must be normalized lowercase')
    } else if (emailResult.valid && data.emailNormalized !== emailResult.emailNormalized) {
      errors.push('emailNormalized must match email')
    }
  }
  if (data.authProvider !== undefined && data.authProvider !== null &&
    !AUTH_PROVIDER_VALUES.has(data.authProvider)) {
    errors.push('authProvider is invalid')
  }
  if (data.displayName !== undefined && data.displayName !== null &&
    typeof data.displayName !== 'string') {
    errors.push('displayName must be a string')
  }
  if (data.role !== undefined && data.role !== null && !nonEmptyString(data.role)) {
    errors.push('role must be a non-empty string')
  }
  if (errors.length) return { valid: false, errors }

  const value = { ...data }
  // Keep Firebase-linked profiles and legacy password users structurally valid.
  if (value.firebaseUid != null) value.firebaseUid = value.firebaseUid.trim()
  if (value.emailNormalized == null && emailResult.valid) {
    value.emailNormalized = emailResult.emailNormalized
  }
  if (value.role == null) value.role = 'customer'
  if (value.authProvider == null) value.authProvider = value.firebaseUid ? 'unknown' : 'password'
  if (value.displayName === undefined) value.displayName = null
  return { valid: true, value: withTimestamps(value) }
}

export const indexes = [
  { key: { email: 1 }, unique: true },
  { key: { emailNormalized: 1 }, unique: true, sparse: true },
  { key: { firebaseUid: 1 }, unique: true, sparse: true },
]
