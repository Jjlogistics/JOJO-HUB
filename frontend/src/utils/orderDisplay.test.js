import { afterEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import {
  formatOrderDate,
  getFulfillmentStatusLabel,
  getOrderDateTime,
  getOrderDisplayState,
  getOrderStatusClass,
  getOrderStatusLabel,
  getPaymentStatusClass,
  getPaymentStatusLabel,
} from './orderDisplay'

describe('order display helpers', () => {
  afterEach(() => {
    i18n.changeLanguage('en')
  })

  it('keeps known order and payment states distinct', () => {
    expect(getOrderStatusLabel('created')).toBe('Order Created')
    expect(getOrderStatusLabel('pending_payment')).toBe('Payment Pending')
    expect(getOrderStatusLabel('expired')).toBe('Payment Expired')
    expect(getOrderStatusLabel('shipped')).toBe('Shipped')
    expect(getOrderStatusClass('cancelled')).toBe('status-cancelled')
    expect(getPaymentStatusLabel('unpaid')).toBe('Payment Pending')
    expect(getPaymentStatusLabel('paid')).toBe('Paid')
    expect(getPaymentStatusLabel('failed')).toBe('Payment Failed')
    expect(getPaymentStatusLabel('expired')).toBe('Payment Expired')
    expect(getPaymentStatusLabel('cancelled')).toBe('Cancelled')
    expect(getPaymentStatusClass('refunded')).toBe('payment-refunded')
  })

  it('displays unknown statuses without disguising them as paid or completed', () => {
    expect(getOrderStatusLabel('awaiting_review')).toBe('Awaiting Review')
    expect(getOrderStatusClass('awaiting_review')).toBe('status-unknown')
    expect(getPaymentStatusLabel('processing_payment')).toBe('Processing Payment')
    expect(getPaymentStatusClass('processing_payment')).toBe('payment-unknown')
  })

  it('formats date strings and timestamp-shaped values safely', () => {
    const value = '2026-10-10T12:00:00.000Z'
    expect(formatOrderDate(value)).toContain('October')
    expect(getOrderDateTime({ _seconds: 1791633600 })).toBe(
      new Date(1791633600 * 1000).toISOString(),
    )
    expect(formatOrderDate(null)).toBe('Date unavailable')
  })

  it('localizes order and payment status labels to the selected language', async () => {
    await i18n.changeLanguage('fr')

    expect(getOrderStatusLabel('pending_payment')).toBe('Paiement en attente')
    expect(getPaymentStatusLabel('paid')).toBe('Payée')
  })

  it('localizes the paid and refunded order states instead of showing a raw status', async () => {
    expect(getOrderStatusLabel('paid')).toBe('Paid')
    expect(getOrderStatusLabel('refunded')).toBe('Refunded')
    expect(getOrderStatusClass('paid')).toBe('status-paid')
    expect(getOrderStatusClass('refunded')).toBe('status-refunded')

    await i18n.changeLanguage('fr')
    expect(getOrderStatusLabel('paid')).toBe('Payée')
    expect(getOrderStatusLabel('refunded')).toBe('Remboursée')
  })

  it('localizes the fulfillment status instead of showing a raw status', async () => {
    expect(getFulfillmentStatusLabel('pending')).toBe('Pending')
    expect(getFulfillmentStatusLabel('cancelled')).toBe('Cancelled')

    await i18n.changeLanguage('fr')
    expect(getFulfillmentStatusLabel('pending')).toBe('En attente')
    expect(getFulfillmentStatusLabel('cancelled')).toBe('Annulée')
  })

  it('derives one customer facing state from the order and payment status together', () => {
    expect(getOrderDisplayState({ status: 'paid', paymentStatus: 'paid' })).toBe('paid')
    expect(getOrderDisplayState({ status: 'pending_payment', paymentStatus: 'unpaid' })).toBe('pending')
    expect(getOrderDisplayState({ status: 'pending_payment', paymentStatus: 'processing' })).toBe('processing')
    expect(getOrderDisplayState({ status: 'paid', paymentStatus: 'refunded' })).toBe('refunded')
    expect(getOrderDisplayState({ status: 'pending_payment', paymentStatus: 'failed' })).toBe('failed')
    expect(getOrderDisplayState({ status: 'expired', paymentStatus: 'expired' })).toBe('expired')
  })

  it('never presents a cancelled or expired order as paid', () => {
    // The order status and the payment status are stored separately, so a
    // terminal order can carry a stale payment state. The terminal order
    // state has to win, otherwise a cancelled order is shown as paid.
    expect(getOrderDisplayState({ status: 'cancelled', paymentStatus: 'unpaid' })).toBe('cancelled')
    expect(getOrderDisplayState({ status: 'cancelled', paymentStatus: 'paid' })).toBe('cancelled')
    expect(getOrderDisplayState({ status: 'expired', paymentStatus: 'paid' })).toBe('expired')
    expect(getOrderDisplayState({ status: 'failed', paymentStatus: 'paid' })).toBe('failed')
    expect(getOrderDisplayState({ status: 'refunded', paymentStatus: 'paid' })).toBe('refunded')
  })

  it('falls back to a non success state for an unknown order', () => {
    expect(getOrderDisplayState({ status: 'awaiting_review', paymentStatus: 'unpaid' })).toBe('pending')
    expect(getOrderDisplayState({})).toBe('unknown')
    expect(getOrderDisplayState(null)).toBe('unknown')
  })
})
