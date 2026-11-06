import { requireString, withTimestamps } from './common.js'
export const COLLECTION = 'wishlists'
export function validate(data = {}) {
  const errors = []
  requireString(data.userId, 'userId', errors)
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, productIds: data.productIds || [] }) }
}
export const indexes = [{ key: { userId: 1 }, unique: true }]
