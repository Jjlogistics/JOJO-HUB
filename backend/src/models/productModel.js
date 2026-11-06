import { requireString, requireNumber, withTimestamps } from './common.js'

export const COLLECTION = 'products'
export function validate(data = {}) {
  const errors = []
  requireString(data.name, 'name', errors)
  requireNumber(data.price, 'price', errors)
  if (typeof data.price === 'number' && data.price < 0) errors.push('price cannot be negative')
  const allowedStatuses = ['draft', 'published', 'archived']
  if (data.status !== undefined && !allowedStatuses.includes(data.status)) errors.push('status is invalid')
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, status: data.status || 'draft' }) }
}
export const indexes = [{ key: { slug: 1 }, unique: true, sparse: true }, { key: { status: 1 } }, { key: { name: 'text' } }]
