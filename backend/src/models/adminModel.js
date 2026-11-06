import { requireString, withTimestamps } from './common.js'

export const COLLECTION = 'admins'
export function validate(data = {}) {
  const errors = []
  if (typeof data.email !== 'string' || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) errors.push('email must be a valid email address')
  const allowedRoles = ['admin', 'catalogAdmin']
  if (data.role !== undefined && !allowedRoles.includes(data.role)) errors.push('role is invalid')
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, role: data.role || 'admin' }) }
}
export const indexes = [{ key: { email: 1 }, unique: true }]
