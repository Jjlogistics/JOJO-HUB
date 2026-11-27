import { requireString, optionalString, withTimestamps } from './common.js'

export const COLLECTION = 'refundRequests'

export const REFUND_STATUSES = Object.freeze(['requested', 'under_review', 'additional_info_required', 'approved', 'rejected', 'completed'])

export const REFUND_REASONS = Object.freeze([
  'damaged_product',
  'wrong_product',
  'missing_item',
  'significantly_different',
  'other',
])

const MAX_EXPLANATION_LENGTH = 5000
const MAX_ADMIN_NOTES_LENGTH = 5000

export function validateRefundRequest(data = {}) {
  const errors = []
  requireString(data.customerId, 'customerId', errors)
  requireString(data.orderId, 'orderId', errors)
  requireString(data.reason, 'reason', errors)
  if (!REFUND_REASONS.includes(data.reason)) errors.push('reason is invalid')
  requireString(data.explanation, 'explanation', errors)
  if (typeof data.explanation === 'string' && data.explanation.length > MAX_EXPLANATION_LENGTH) {
    errors.push(`explanation must not exceed ${MAX_EXPLANATION_LENGTH} characters`)
  }
  if (data.amountKobo !== undefined && data.amountKobo !== null) {
    if (typeof data.amountKobo !== 'number' || !Number.isFinite(data.amountKobo) || data.amountKobo < 0) {
      errors.push('amount must be a non-negative number')
    }
  }
  if (errors.length) return { valid: false, errors }
  return {
    valid: true,
    value: withTimestamps({
      ...data,
      status: 'requested',
      amountKobo: data.amountKobo || null,
      adminNotes: null,
      decisionBy: null,
      decisionAt: null,
      history: [{ status: 'requested', at: new Date(), by: data.customerId }],
    }),
  }
}

export function validateRefundDecision(data = {}) {
  const errors = []
  if (!REFUND_STATUSES.includes(data.status)) errors.push('status is invalid')
  optionalString(data.adminNotes, 'adminNotes', errors)
  if (typeof data.adminNotes === 'string' && data.adminNotes.length > MAX_ADMIN_NOTES_LENGTH) {
    errors.push(`admin notes must not exceed ${MAX_ADMIN_NOTES_LENGTH} characters`)
  }
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: data }
}

export function sanitize(r) {
  if (!r) return null
  return { ...r, id: String(r._id || r.id || '') }
}

export const indexes = [
  { key: { customerId: 1, createdAt: -1 } },
  { key: { orderId: 1 } },
  { key: { status: 1, createdAt: -1 } },
]
