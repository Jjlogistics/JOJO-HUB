import { ObjectId } from 'mongodb'

export function now() { return new Date() }

export function toObjectId(value) {
  if (value instanceof ObjectId) return value
  if (typeof value === 'string' && ObjectId.isValid(value)) return new ObjectId(value)
  return null
}

export function requireString(value, field, errors) {
  if (typeof value !== 'string' || value.trim() === '') errors.push(`${field} is required`)
}

export function optionalString(value, field, errors) {
  if (value !== undefined && value !== null && typeof value !== 'string') errors.push(`${field} must be a string`)
}

export function requireNumber(value, field, errors) {
  if (typeof value !== 'number' || !Number.isFinite(value)) errors.push(`${field} must be a number`)
}

export function withTimestamps(doc) {
  const timestamp = now()
  return { ...doc, createdAt: doc.createdAt || timestamp, updatedAt: timestamp }
}
