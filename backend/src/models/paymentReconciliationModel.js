import { requireString, withTimestamps } from './common.js'

// Administrative payment reconciliation layer.
//
// This collection stores reconciliation *decisions* for existing payment
// records (the `payments` collection). It never moves money, triggers refunds,
// or mutates the underlying payment/order. Each document is a one-to-one
// companion to a payment and carries an append-only audit history.
export const COLLECTION = 'paymentReconciliations'

// Reconciliation workflow statuses.
export const RECONCILIATION_STATUSES = Object.freeze([
  'pending',
  'matched',
  'mismatched',
  'under_investigation',
  'resolved',
])

// The administrative decision attached to a reconciliation entry.
export const RECONCILIATION_DECISIONS = Object.freeze([
  'reconciled',
  'pending_investigation',
  'disputed',
])

// Supported payment methods surfaced by transaction monitoring.
export const PAYMENT_METHODS = Object.freeze([
  'card',
  'usdt',
  'btc',
  'eth',
  'bank_transfer',
])

// Integrity flags that can be raised against a payment record.
export const PAYMENT_FLAGS = Object.freeze([
  'amount_mismatch',
  'missing_reference',
  'duplicate_reference',
  'inconsistent_status',
])

const MAX_REASON_LENGTH = 5000

// Validate an administrative reconciliation decision. A reason is mandatory so
// every status change is explained in the audit history.
export function validateDecision(data = {}) {
  const errors = []
  if (!RECONCILIATION_STATUSES.includes(data.status)) errors.push('status is invalid')
  if (!RECONCILIATION_DECISIONS.includes(data.decision)) errors.push('decision is invalid')
  requireString(data.reason, 'reason', errors)
  if (typeof data.reason === 'string' && data.reason.length > MAX_REASON_LENGTH) {
    errors.push(`reason must not exceed ${MAX_REASON_LENGTH} characters`)
  }
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: data }
}

export function sanitize(record) {
  if (!record) return null
  return { ...record, id: String(record._id || record.id || '') }
}

export const indexes = [
  { key: { paymentId: 1 }, unique: true },
  { key: { orderId: 1 } },
  { key: { reconciliationStatus: 1, createdAt: -1 } },
]