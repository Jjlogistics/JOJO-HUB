import { withTimestamps } from './common.js'
import { normalizeEmail } from '../utils/emailIdentity.js'

export const COLLECTION = 'users'
export function validate(data = {}) {
  const errors = []
  const emailResult = normalizeEmail(data.email)
  if (!emailResult.valid) errors.push(emailResult.error.message)

  if (data.firebaseUid !== undefined) {
    if (typeof data.firebaseUid !== 'string' || data.firebaseUid.trim() === '') {
      errors.push('firebaseUid must be a non-empty string')
    }
  }
  if (data.emailNormalized !== undefined) {
    if (typeof data.emailNormalized !== 'string' || data.emailNormalized.trim() === '') {
      errors.push('emailNormalized must be a non-empty string')
    } else if (data.emailNormalized !== data.emailNormalized.toLowerCase()) {
      errors.push('emailNormalized must be normalized lowercase')
    }
  }
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data }) }
}
export const indexes = [{ key: { email: 1 }, unique: true }]
