import { requireString, withTimestamps } from './common.js'

export const COLLECTION = 'payments'
export function validate(data = {}) {
  const errors = []
  requireString(data.orderId, 'orderId', errors)
  requireString(data.provider, 'provider', errors)
  const allowed = ['pending', 'succeeded', 'failed', 'refunded']
  if (data.status !== undefined && !allowed.includes(data.status)) errors.push('status is invalid')
  if (typeof data.amount === 'number' && data.amount < 0) errors.push('amount cannot be negative')
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, status: data.status || 'pending' }) }
}
export const indexes = [{ key: { orderId: 1 } }, { key: { reference: 1 }, unique: true, sparse: true }]
