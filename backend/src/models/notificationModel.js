import { requireString, withTimestamps } from './common.js'
export const COLLECTION = 'notifications'
export function validate(data = {}) {
  const errors = []
  requireString(data.userId, 'userId', errors)
  requireString(data.message, 'message', errors)
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, read: data.read === true }) }
}
export const indexes = [{ key: { userId: 1, createdAt: -1 } }]
