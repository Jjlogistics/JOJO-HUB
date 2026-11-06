import { requireString, withTimestamps } from './common.js'

export const COLLECTION = 'orders'
export function validate(data = {}) {
  const errors = []
  requireString(data.customerId, 'customerId', errors)
  const allowedStatuses = ['pending_payment', 'paid', 'cancelled', 'expired', 'fulfilled']
  if (data.status !== undefined && !allowedStatuses.includes(data.status)) errors.push('status is invalid')
  const allowedPayment = ['unpaid', 'paid', 'failed', 'refunded']
  if (data.paymentStatus !== undefined && !allowedPayment.includes(data.paymentStatus)) errors.push('paymentStatus is invalid')
  if (typeof data.totalAmount === 'number' && data.totalAmount < 0) errors.push('totalAmount cannot be negative')
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, status: data.status || 'pending_payment', paymentStatus: data.paymentStatus || 'unpaid' }) }
}
export const indexes = [{ key: { customerId: 1, createdAt: -1 } }, { key: { idempotencyKey: 1 }, unique: true, sparse: true }]
