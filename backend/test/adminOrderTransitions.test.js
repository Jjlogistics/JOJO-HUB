import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  validateAdminOrderTransition,
  computeAllowedTransitions,
  validateOrderDocument,
  isOrderExpired,
  ADMIN_TRANSITIONS,
  UNPAID_ORDER_TTL_MS,
} from '../src/services/orderTransitionService.js'
import { ORDER_STATUSES, PAYMENT_STATUSES } from '../src/models/orderModel.js'

const baseOrder = {
  status: 'pending_payment',
  paymentStatus: 'unpaid',
}

test('order model statuses and payment statuses are defined', () => {
  assert.ok(Array.isArray(ORDER_STATUSES) && ORDER_STATUSES.length > 0)
  assert.ok(Array.isArray(PAYMENT_STATUSES) && PAYMENT_STATUSES.length > 0)
  assert.ok(ORDER_STATUSES.includes('pending_payment'))
  assert.ok(ORDER_STATUSES.includes('paid'))
  assert.ok(ORDER_STATUSES.includes('processing'))
  assert.ok(ORDER_STATUSES.includes('shipped'))
  assert.ok(ORDER_STATUSES.includes('delivered'))
  assert.ok(PAYMENT_STATUSES.includes('unpaid'))
  assert.ok(PAYMENT_STATUSES.includes('paid'))
})

test('unpaid order TTL is 30 minutes', () => {
  assert.equal(UNPAID_ORDER_TTL_MS, 30 * 60 * 1000)
})

test('ADMIN_TRANSITIONS maps pending_payment to cancellable states', () => {
  assert.deepEqual(ADMIN_TRANSITIONS.pending_payment, ['cancelled', 'expired'])
})

test('ADMIN_TRANSITIONS maps fulfilled chain forward only', () => {
  assert.deepEqual(ADMIN_TRANSITIONS.paid, ['processing'])
  assert.deepEqual(ADMIN_TRANSITIONS.processing, ['shipped'])
  assert.deepEqual(ADMIN_TRANSITIONS.shipped, ['delivered'])
})

test('computeAllowedTransitions returns empty for terminal statuses', () => {
  for (const terminal of ['cancelled', 'expired', 'refunded', 'failed']) {
    assert.deepEqual(computeAllowedTransitions({ status: terminal, paymentStatus: 'paid' }), [])
  }
})

test('computeAllowedTransitions allows cancellation/expiry from pending_payment', () => {
  assert.deepEqual(
    computeAllowedTransitions({ status: 'pending_payment', paymentStatus: 'unpaid' }),
    ['cancelled', 'expired']
  )
})

test('computeAllowedTransitions allows fulfillment chain forward', () => {
  assert.deepEqual(computeAllowedTransitions({ status: 'paid', paymentStatus: 'paid' }), ['processing'])
  assert.deepEqual(computeAllowedTransitions({ status: 'processing', paymentStatus: 'paid' }), ['shipped'])
  assert.deepEqual(computeAllowedTransitions({ status: 'shipped', paymentStatus: 'paid' }), ['delivered'])
})

test('computeAllowedTransitions allows refund only from delivered paid', () => {
  assert.deepEqual(computeAllowedTransitions({ status: 'delivered', paymentStatus: 'paid' }), ['refunded'])
  assert.deepEqual(computeAllowedTransitions({ status: 'delivered', paymentStatus: 'unpaid' }), [])
})

test('computeAllowedTransitions returns empty for invalid documents', () => {
  assert.deepEqual(computeAllowedTransitions({ status: 'bogus', paymentStatus: 'paid' }), [])
  assert.deepEqual(computeAllowedTransitions({ status: 'paid', paymentStatus: 'bogus' }), [])
})

test('validateAdminOrderTransition blocks paymentStatus changes', () => {
  const result = validateAdminOrderTransition(
    { status: 'pending_payment', paymentStatus: 'unpaid' },
    { paymentStatus: 'paid' }
  )
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('payment status cannot be changed')))
})

test('validateAdminOrderTransition blocks unchanged status', () => {
  const result = validateAdminOrderTransition(
    { status: 'pending_payment', paymentStatus: 'unpaid' },
    { status: 'pending_payment' }
  )
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('unchanged')))
})

test('validateAdminOrderTransition blocks invalid target status', () => {
  const result = validateAdminOrderTransition(
    { status: 'pending_payment', paymentStatus: 'unpaid' },
    { status: 'bogus' }
  )
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('invalid')))
})

test('validateAdminOrderTransition allows valid forward transitions', () => {
  assert.equal(
    validateAdminOrderTransition({ status: 'paid', paymentStatus: 'paid' }, { status: 'processing' }).valid,
    true
  )
  assert.equal(
    validateAdminOrderTransition({ status: 'pending_payment', paymentStatus: 'unpaid' }, { status: 'cancelled' }).valid,
    true
  )
  assert.equal(
    validateAdminOrderTransition({ status: 'delivered', paymentStatus: 'paid' }, { status: 'refunded' }).valid,
    true
  )
})

test('validateAdminOrderTransition blocks backward transitions', () => {
  assert.equal(
    validateAdminOrderTransition({ status: 'processing', paymentStatus: 'paid' }, { status: 'paid' }).valid,
    false
  )
  assert.equal(
    validateAdminOrderTransition({ status: 'shipped', paymentStatus: 'paid' }, { status: 'processing' }).valid,
    false
  )
})

test('validateAdminOrderTransition rejects non-transition pending_payment when paid', () => {
  assert.equal(
    validateAdminOrderTransition({ status: 'pending_payment', paymentStatus: 'paid' }, { status: 'cancelled' }).valid,
    false
  )
})

test('validateOrderDocument accepts valid document', () => {
  assert.equal(validateOrderDocument({ status: 'paid', paymentStatus: 'paid' }).valid, true)
})

test('validateOrderDocument rejects invalid status', () => {
  const result = validateOrderDocument({ status: 'bogus', paymentStatus: 'paid' })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('status')))
})

test('isOrderExpired returns false for non-pending_payment', () => {
  assert.equal(isOrderExpired({ status: 'paid', paymentStatus: 'paid', expiresAt: new Date(0) }), false)
})

test('isOrderExpired returns false when not unpaid', () => {
  assert.equal(isOrderExpired({ status: 'pending_payment', paymentStatus: 'paid', expiresAt: new Date(0) }), false)
})

test('isOrderExpired returns false when no expiresAt', () => {
  assert.equal(isOrderExpired({ status: 'pending_payment', paymentStatus: 'unpaid' }), false)
})

test('isOrderExpired returns true when expiresAt is in the past', () => {
  assert.equal(
    isOrderExpired({ status: 'pending_payment', paymentStatus: 'unpaid', expiresAt: new Date(0) }),
    true
  )
})

test('isOrderExpired returns false when expiresAt is in the future', () => {
  const future = new Date(Date.now() + UNPAID_ORDER_TTL_MS * 2)
  assert.equal(isOrderExpired({ status: 'pending_payment', paymentStatus: 'unpaid', expiresAt: future }), false)
})
