import { requireString, withTimestamps } from './common.js'
export const COLLECTION = 'coupons'
export function validate(data = {}) {
  const errors = []
  requireString(data.code, 'code', errors)
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, active: data.active !== false }) }
}
export const indexes = [{ key: { code: 1 }, unique: true }]
