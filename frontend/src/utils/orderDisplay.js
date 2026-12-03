import i18n from '../i18n'

const ORDER_STATUS_LABELS = {
  created: 'order.orderCreated',
  pending_payment: 'order.pending',
  paid: 'order.paid',
  processing: 'order.processing',
  shipped: 'order.shipped',
  delivered: 'order.delivered',
  cancelled: 'order.cancelled',
  failed: 'order.failedStatus',
  expired: 'order.expired',
  refunded: 'order.refunded',
}

const PAYMENT_STATUS_LABELS = {
  unpaid: 'order.pending',
  pending: 'order.pending',
  processing: 'order.paymentProcessing',
  paid: 'order.paid',
  failed: 'order.paymentFailed',
  refunded: 'order.refunded',
  expired: 'order.expired',
  cancelled: 'order.cancelled',
}

const FULFILLMENT_STATUS_LABELS = {
  pending: 'order.fulfillmentPending',
  cancelled: 'order.cancelled',
}

function readableStatus(status) {
  if (typeof status !== 'string' || !status.trim()) return 'Status unavailable'
  return status
    .trim()
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

export function getOrderStatusLabel(status) {
  return ORDER_STATUS_LABELS[status]
    ? i18n.t(ORDER_STATUS_LABELS[status])
    : readableStatus(status)
}

export function getOrderStatusClass(status) {
  return ORDER_STATUS_LABELS[status]
    ? `status-${status}`
    : 'status-unknown'
}

export function getPaymentStatusLabel(status) {
  return PAYMENT_STATUS_LABELS[status]
    ? i18n.t(PAYMENT_STATUS_LABELS[status])
    : readableStatus(status)
}

export function getPaymentStatusClass(status) {
  return PAYMENT_STATUS_LABELS[status]
    ? `payment-${status}`
    : 'payment-unknown'
}

export function getFulfillmentStatusLabel(status) {
  return FULFILLMENT_STATUS_LABELS[status]
    ? i18n.t(FULFILLMENT_STATUS_LABELS[status])
    : readableStatus(status)
}

// The order status and the payment status are stored separately, so a
// customer can reach a combination that a single field hides: a cancelled
// order keeps a recorded payment state, and an expired order can still be
// recorded as paid. The customer facing state is derived from both, with
// the terminal order states taking precedence, so the headline, the icon
// and the explanatory copy can never disagree with each other.
export const ORDER_DISPLAY_STATES = Object.freeze({
  paid: 'paid',
  refunded: 'refunded',
  processing: 'processing',
  failed: 'failed',
  expired: 'expired',
  cancelled: 'cancelled',
  pending: 'pending',
  unknown: 'unknown',
})

export function getOrderDisplayState(order) {
  const status = typeof order?.status === 'string' ? order.status : ''
  const paymentStatus = typeof order?.paymentStatus === 'string' ? order.paymentStatus : ''

  if (status === 'refunded' || paymentStatus === 'refunded') return ORDER_DISPLAY_STATES.refunded
  if (status === 'cancelled' || paymentStatus === 'cancelled') return ORDER_DISPLAY_STATES.cancelled
  if (status === 'expired' || paymentStatus === 'expired') return ORDER_DISPLAY_STATES.expired
  if (status === 'failed' || paymentStatus === 'failed') return ORDER_DISPLAY_STATES.failed
  if (status === 'paid' || paymentStatus === 'paid') return ORDER_DISPLAY_STATES.paid
  if (status === 'processing' || paymentStatus === 'processing') return ORDER_DISPLAY_STATES.processing
  if (status === 'pending_payment' || status === 'created' || paymentStatus === 'unpaid') {
    return ORDER_DISPLAY_STATES.pending
  }
  return ORDER_DISPLAY_STATES.unknown
}

export function getDateValue(value) {
  if (value && typeof value.toDate === 'function') return value.toDate()
  if (value && typeof value === 'object') {
    const seconds = value.seconds ?? value._seconds
    if (Number.isFinite(seconds)) return new Date(seconds * 1000)
  }
  if (typeof value === 'number' || typeof value === 'string') {
    const date = new Date(value)
    if (Number.isFinite(date.getTime())) return date
  }
  return null
}

export function formatOrderDate(value, options = { dateStyle: 'long' }) {
  const date = getDateValue(value)
  return date
    ? new Intl.DateTimeFormat(i18n.language, options).format(date)
    : i18n.t('common.dateUnavailable')
}

export function getOrderDateTime(value) {
  return getDateValue(value)?.toISOString()
}
