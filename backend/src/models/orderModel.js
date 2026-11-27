import { requireString, withTimestamps } from './common.js'

export const COLLECTION = 'orders'

export const ORDER_STATUSES = Object.freeze([
  'created',
  'pending_payment',
  'paid',
  'processing',
  'shipped',
  'delivered',
  'failed',
  'expired',
  'cancelled',
  'refunded',
])

export const PAYMENT_STATUSES = Object.freeze([
  'unpaid',
  'processing',
  'paid',
  'failed',
  'expired',
  'cancelled',
  'refunded',
])

export function validate(data = {}) {
  const errors = []
  requireString(data.customerId, 'customerId', errors)
  if (data.status !== undefined && !ORDER_STATUSES.includes(data.status)) errors.push('status is invalid')
  if (data.paymentStatus !== undefined && !PAYMENT_STATUSES.includes(data.paymentStatus)) errors.push('paymentStatus is invalid')
  if (typeof data.totalAmount === 'number' && data.totalAmount < 0) errors.push('totalAmount cannot be negative')
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: withTimestamps({ ...data, status: data.status || 'pending_payment', paymentStatus: data.paymentStatus || 'unpaid' }) }
}
export const indexes = [
  { key: { customerId: 1, createdAt: -1 } },
  { key: { idempotencyKey: 1 }, unique: true, sparse: true },
  // Supports the unpaid-order expiry query:
  //   status == 'pending_payment' && paymentStatus == 'unpaid' && expiresAt <= now
  { key: { status: 1, paymentStatus: 1, expiresAt: 1 } },
  // Supports admin list filtering and sorting by status + createdAt.
  { key: { status: 1, createdAt: -1 } },
  { key: { paymentStatus: 1, createdAt: -1 } },
]
