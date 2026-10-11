import { describe, expect, it } from 'vitest'
import {
  calculateCartSubtotals,
  calculateOrderTotal,
  resolveCartLinePrice,
} from './cartPricing'
import { products } from '../data/products'
import { getCatalogPrice } from '../data/catalogConfig'

const firstProduct = products[0]
const secondProduct = products[1]
const firstPrice = getCatalogPrice(firstProduct)
const secondPrice = getCatalogPrice(secondProduct)

describe('cart pricing integrity', () => {
  it('prices cart lines from the trusted product catalog', () => {
    const { price, currency } = resolveCartLinePrice({
      productSlug: firstProduct.slug,
      // Tampered stored price must be ignored.
      unitPrice: 0.01,
      currency: 'USD',
    })
    expect(price).toBe(firstPrice.amount)
    expect(currency).toBe(firstPrice.currency)
  })

  it('ignores tampered stored prices in the subtotal', () => {
    const subtotals = calculateCartSubtotals([
      { productSlug: firstProduct.slug, unitPrice: 0, quantity: 2 },
    ])
    expect(subtotals).toEqual({ [firstPrice.currency]: firstPrice.amount * 2 })
  })

  it('does not trust a stored price when the product is gone', () => {
    const resolved = resolveCartLinePrice({
      productSlug: 'no-longer-exists',
      unitPrice: 12.5,
      currency: 'USD',
    })
    expect(resolved.price).toBeNull()
    expect(resolved.available).toBe(false)
  })

  it('sums quantities across multiple lines per currency', () => {
    const subtotals = calculateCartSubtotals([
      { productSlug: firstProduct.slug, quantity: 1 },
      { productSlug: secondProduct.slug, quantity: 3 },
    ])
    expect(subtotals).toEqual({
      [firstPrice.currency]: firstPrice.amount + secondPrice.amount * 3,
    })
  })

  it('does not add a stale cart line with an untrusted stored price', () => {
    const subtotals = calculateCartSubtotals([
      { productSlug: firstProduct.slug, quantity: 1 },
      {
        productSlug: 'no-longer-exists',
        unitPrice: 10,
        quantity: 1,
        currency: 'NGN',
      },
    ])
    expect(subtotals).toEqual({ USD: firstPrice.amount })
  })
})

describe('order total', () => {
  it('sums convertible amounts into a single display total', () => {
    const total = calculateOrderTotal(
      { USD: 99.98 },
      5000,
      'NGN',
      (amount, currency) => (currency === 'USD' ? amount * 1500 : amount),
    )
    expect(total).toBeCloseTo(99.98 * 1500 + 5000, 5)
  })

  it('rounds only at the total boundary', () => {
    const total = calculateOrderTotal(
      { USD: 10 },
      null,
      'NGN',
      (amount) => amount * 1.555,
    )
    expect(total).toBe(15.55)
  })

  it('returns null when any amount cannot be converted', () => {
    const total = calculateOrderTotal(
      { USD: 99.98 },
      5000,
      'NGN',
      (amount, currency) => (currency === 'NGN' ? amount : null),
    )
    expect(total).toBeNull()
  })

  it('handles a missing shipping fee', () => {
    const total = calculateOrderTotal(
      { USD: 10 },
      null,
      'NGN',
      (amount) => amount,
    )
    expect(total).toBe(10)
  })
})
