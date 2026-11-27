import { withTimestamps } from './common.js'

export const COLLECTION = 'categories'

export function validate(data = {}) {
  const errors = []
  if (typeof data.name !== 'string' || !data.name.trim()) errors.push('name is required')
  if (data.slug !== undefined && data.slug !== null) {
    if (typeof data.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug)) {
      errors.push('slug must be a lowercase hyphen-separated string')
    }
  }
  if (data.description !== undefined && data.description !== null && typeof data.description !== 'string') {
    errors.push('description must be a string')
  }
  if (data.order !== undefined && data.order !== null && (!Number.isInteger(data.order) || data.order < 0)) {
    errors.push('order must be a non-negative integer')
  }
  if (data.enabled !== undefined && typeof data.enabled !== 'boolean') errors.push('enabled must be a boolean')
  if (data.archived !== undefined && typeof data.archived !== 'boolean') errors.push('archived must be a boolean')
  if (errors.length) return { valid: false, errors }
  const value = { ...data }
  if (value.enabled === undefined) value.enabled = true
  if (value.archived === undefined) value.archived = false
  if (value.order === undefined || value.order === null) value.order = 0
  return { valid: true, value: withTimestamps(value) }
}

export const indexes = [
  { key: { name: 1 }, unique: true },
  { key: { slug: 1 }, unique: true, sparse: true },
  { key: { archived: 1, enabled: 1, order: 1 } },
]