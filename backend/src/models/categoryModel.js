import { requireString, withTimestamps } from './common.js'
export const COLLECTION = 'categories'
export function validate(data = {}) {
  const errors = []
  requireString(data.name, 'name', errors)
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data }) }
}
export const indexes = [{ key: { name: 1 }, unique: true }, { key: { slug: 1 }, unique: true, sparse: true }]
