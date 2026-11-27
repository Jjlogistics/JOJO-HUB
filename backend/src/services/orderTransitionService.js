import { ORDER_STATUSES, PAYMENT_STATUSES } from '../models/orderModel.js'

const TERMINAL_STATUSES = new Set(['cancelled', 'expired', 'refunded', 'failed'])

const FULFILLMENT_CHAIN = Object.freeze({
  paid: 'processing',
  processing: 'shipped',
  shipped: 'delivered',
})

export const ADMIN_TRANSITIONS = Object.freeze({
  'pending_payment': ['cancelled', 'expired'],
  ...Object.fromEntries(
    Object.entries(FULFILLMENT_CHAIN).map(([from, to]) => [from, [to]])
  ),
  'delivered': ['refunded'],
})

export const UNPAID_ORDER_TTL_MS = 30 * 60 * 1000

export function isOrderExpired(order, now = new Date()) {
  if (order.status !== 'pending_payment') return false
  if (order.paymentStatus !== 'unpaid') return false
  const expiresAt = order.expiresAt
  const expiry = expiresAt instanceof Date
    ? expiresAt
    : (expiresAt && typeof expiresAt.toDate === 'function')
      ? expiresAt.toDate()
      : null
  if (!(expiry instanceof Date) || !Number.isFinite(expiry.getTime())) return false
  return expiry.getTime() <= now.getTime()
}

function isValidStatus(status) {
  return ORDER_STATUSES.includes(status)
}

function isValidPaymentStatus(status) {
  return PAYMENT_STATUSES.includes(status)
}

export function validateOrderDocument(order) {
  const errors = []
  if (!order || typeof order !== 'object' || Array.isArray(order)) {
    errors.push('order document is invalid')
    return { valid: false, errors }
  }
  if (order.status !== undefined && !isValidStatus(order.status)) errors.push('status is invalid')
  if (order.paymentStatus !== undefined && !isValidPaymentStatus(order.paymentStatus)) errors.push('paymentStatus is invalid')
  return { valid: errors.length === 0, errors }
}

export function computeAllowedTransitions(order) {
  const { status, paymentStatus } = order
  if (!isValidStatus(status) || !isValidPaymentStatus(paymentStatus)) return []

  if (TERMINAL_STATUSES.has(status)) return []

  const allowed = [...(ADMIN_TRANSITIONS[status] || [])]

  if (status === 'pending_payment' && paymentStatus !== 'unpaid') {
    return []
  }

  if (status === 'delivered' && paymentStatus !== 'paid') {
    return allowed.filter((target) => target !== 'refunded')
  }

  return allowed
}

export function validateAdminOrderTransition(order, changes = {}) {
  const errors = []
  const { status: newStatus } = changes

  const currentStatus = order.status
  const currentPaymentStatus = order.paymentStatus

  if (!isValidStatus(currentStatus)) {
    errors.push('current order status is invalid')
  }
  if (!isValidPaymentStatus(currentPaymentStatus)) {
    errors.push('current payment status is invalid')
  }

  if (newStatus !== undefined) {
    if (typeof newStatus !== 'string' || !isValidStatus(newStatus)) {
      errors.push('target order status is invalid')
    } else if (newStatus === currentStatus) {
      errors.push('order status is unchanged')
    } else if (!computeAllowedTransitions(order).includes(newStatus)) {
      errors.push(`order status cannot transition from ${currentStatus} to ${newStatus}`)
    }
  }

  if (changes.paymentStatus !== undefined) {
    errors.push('payment status cannot be changed by administrators')
  }

  return { valid: errors.length === 0, errors }
}

export function summarizeTransition(from, to) {
  const labels = {
    created: 'Created',
    pending_payment: 'Pending Payment',
    paid: 'Paid',
    processing: 'Processing',
    shipped: 'Shipped',
    delivered: 'Delivered',
    failed: 'Failed',
    expired: 'Expired',
    cancelled: 'Cancelled',
    refunded: 'Refunded',
  }
  return { from: labels[from] || from, to: labels[to] || to }
}
