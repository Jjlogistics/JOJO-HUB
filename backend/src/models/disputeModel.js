import { requireString, optionalString, withTimestamps } from './common.js'

export const COLLECTION = 'disputes'

export const DISPUTE_STATUSES = Object.freeze(['open', 'under_investigation', 'awaiting_customer', 'resolved', 'closed'])

export const DISPUTE_CATEGORIES = Object.freeze([
  'product_quality',
  'delivery_issue',
  'billing',
  'service',
  'other',
])

const MAX_DESCRIPTION_LENGTH = 5000
const MAX_EVIDENCE_LENGTH = 5000
const MAX_RESOLUTION_LENGTH = 5000

export function validateDispute(data = {}) {
  const errors = []
  requireString(data.customerId, 'customerId', errors)
  requireString(data.orderId, 'orderId', errors)
  requireString(data.category, 'category', errors)
  if (!DISPUTE_CATEGORIES.includes(data.category)) errors.push('category is invalid')
  requireString(data.description, 'description', errors)
  if (typeof data.description === 'string' && data.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.push(`description must not exceed ${MAX_DESCRIPTION_LENGTH} characters`)
  }
  optionalString(data.evidence, 'evidence', errors)
  if (typeof data.evidence === 'string' && data.evidence.length > MAX_EVIDENCE_LENGTH) {
    errors.push(`evidence must not exceed ${MAX_EVIDENCE_LENGTH} characters`)
  }
  if (errors.length) return { valid: false, errors }
  return {
    valid: true,
    value: withTimestamps({
      ...data,
      status: 'open',
      resolution: null,
      resolvedBy: null,
      resolvedAt: null,
      messages: [{ from: 'customer', text: data.description, at: new Date() }],
      history: [{ status: 'open', at: new Date(), by: data.customerId }],
    }),
  }
}

export function validateDisputeUpdate(data = {}) {
  const errors = []
  if (data.status !== undefined && !DISPUTE_STATUSES.includes(data.status)) errors.push('status is invalid')
  optionalString(data.resolution, 'resolution', errors)
  if (typeof data.resolution === 'string' && data.resolution.length > MAX_RESOLUTION_LENGTH) {
    errors.push(`resolution must not exceed ${MAX_RESOLUTION_LENGTH} characters`)
  }
  optionalString(data.message, 'message', errors)
  if (errors.length) return { valid: false, errors }
  return { valid: true, value: data }
}

export function sanitize(d) {
  if (!d) return null
  return { ...d, id: String(d._id || d.id || '') }
}

export const indexes = [
  { key: { customerId: 1, createdAt: -1 } },
  { key: { orderId: 1 } },
  { key: { status: 1, createdAt: -1 } },
]
