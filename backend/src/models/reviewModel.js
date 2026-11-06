import { requireString, withTimestamps } from './common.js'
export const COLLECTION = 'reviews'
export function validate(data = {}) {
  const errors = []
  requireString(data.productId, 'productId', errors)
  requireString(data.userId, 'userId', errors)
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, rating: data.rating || 0 }) }
}
export const indexes = [{ key: { productId: 1, createdAt: -1 } }]
