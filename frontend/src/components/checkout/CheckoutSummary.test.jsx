import { render, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CheckoutSummary from './CheckoutSummary'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { products } from '../../data/products'
import {
  FLAT_SHIPPING_FEE,
  FLAT_SHIPPING_CURRENCY,
} from '../../config/delivery'
import { formatPrice } from '../../utils/formatters'
import { getCatalogPrice } from '../../data/catalogConfig'

const CURRENCY_STORAGE_KEY = 'jojohub.currency'

const catalogProduct = products[0]
const catalogPrice = getCatalogPrice(catalogProduct)

const cartItems = [
  {
    key: 'line-1',
    productSlug: catalogProduct.slug,
    productName: catalogProduct.name,
    quantity: 2,
    // Tampered stored price — the summary must
    // price the line from the catalog instead.
    unitPrice: 0.01,
    currency: 'USD',
    image: catalogProduct.image,
  },
]

const subtotals = { [catalogPrice.currency]: catalogPrice.amount * 2 }

const freshRates = {
  rates: { USD: 1500, EUR: 1650 },
  updatedAt: Date.now(),
  source: 'test-source',
}

function renderSummary({
  loadRates,
  shippingFee = null,
  shippingLabel = 'Calculated after delivery address',
} = {}) {
  return render(
    <AuthProvider>
      <CurrencyProvider loadRates={loadRates}>
        <CheckoutSummary
          cartItems={cartItems}
          subtotals={subtotals}
          shippingLabel={shippingLabel}
          shippingFee={shippingFee}
        />
      </CurrencyProvider>
    </AuthProvider>,
  )
}

describe('CheckoutSummary currency handling', () => {
  it('prices line items from the trusted catalog', () => {
    const { container } = renderSummary()
    expect(
      container.querySelector('.checkout-summary-item-meta')
        .textContent,
    ).toBe(
      `2 × ${formatPrice(catalogPrice.amount, catalogPrice.currency)}`,
    )
    expect(
      container.querySelector('.checkout-summary-item-total')
        .textContent,
    ).toBe(formatPrice(catalogPrice.amount * 2, catalogPrice.currency))
  })

  it('keeps the subtotal in its source currency when rates are unavailable', () => {
    const { container } = renderSummary()
    expect(
      container.querySelector(
        '.checkout-summary-rows .checkout-summary-value',
      ).textContent,
    ).toBe(formatPrice(catalogPrice.amount * 2, catalogPrice.currency))
    expect(
      container.querySelector('.currency-notice').textContent,
    ).toBe(
      'Prices are shown in USD because verified exchange rates to NGN are not yet available.',
    )
  })

  it('shows no shipping fee before the delivery address is provided', () => {
    const { container } = renderSummary()
    expect(
      container.querySelector('.checkout-summary-shipping')
        .textContent,
    ).toBe('Calculated after delivery address')
  })

  it('shows the flat NGN fee once the address is provided', () => {
    const { container } = renderSummary({
      shippingFee: FLAT_SHIPPING_FEE,
    })
    expect(
      container.querySelector('.checkout-summary-shipping')
        .textContent,
    ).toBe(
      `${formatPrice(FLAT_SHIPPING_FEE, FLAT_SHIPPING_CURRENCY)} (flat rate)`,
    )
    // The fee cannot be summed with the USD subtotal
    // without verified rates, so no total is shown.
    expect(
      container.querySelector('.checkout-summary-total-value')
        .textContent,
    ).toBe('Unavailable')
    expect(
      container.querySelector('.checkout-summary-note').textContent,
    ).toBe(
      'A single total in NGN is unavailable until verified exchange rates are configured for every currency in this order.',
    )
  })

  it('converts prices and computes a single total when verified rates exist', async () => {
    const { container } = renderSummary({
      loadRates: async () => freshRates,
      shippingFee: FLAT_SHIPPING_FEE,
    })

    // The rate table loads asynchronously.
    await waitForConversion(container)

    // Subtotal: 99.98 USD × 1500 NGN per USD.
    expect(
      container.querySelector(
        '.checkout-summary-rows .checkout-summary-value',
      ).textContent,
    ).toBe(formatPrice(catalogPrice.amount * 2 * 1500, 'NGN'))

    // The NGN shipping fee is already in the display currency.
    expect(
      container.querySelector('.checkout-summary-shipping')
        .textContent,
    ).toBe(`${formatPrice(FLAT_SHIPPING_FEE, 'NGN')} (flat rate)`)

    // Total: converted subtotal + shipping fee.
    const expectedTotal = catalogPrice.amount * 2 * 1500 + FLAT_SHIPPING_FEE
    expect(
      container.querySelector('.checkout-summary-total-value')
        .textContent,
    ).toBe(formatPrice(expectedTotal, 'NGN'))
    expect(
      container.querySelector('.currency-notice'),
    ).toBeNull()
  })

  it('converts the NGN shipping fee into a foreign display currency', async () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'USD')
    const { container } = renderSummary({
      loadRates: async () => freshRates,
      shippingFee: FLAT_SHIPPING_FEE,
    })

    await waitForConversion(container)

    // Subtotal is already USD: no conversion needed.
    expect(
      container.querySelector(
        '.checkout-summary-rows .checkout-summary-value',
      ).textContent,
    ).toBe(formatPrice(catalogPrice.amount * 2, catalogPrice.currency))

    // Shipping: 5000 NGN / 1500 NGN per USD = $3.33.
    expect(
      container.querySelector('.checkout-summary-shipping')
        .textContent,
    ).toBe(`${formatPrice(5000 / 1500, 'USD')} (flat rate)`)

    // Total: 99.98 + 3.33… rounded at the boundary = $103.31.
    expect(
      container.querySelector('.checkout-summary-total-value')
        .textContent,
    ).toBe(formatPrice(103.31, 'USD'))
  })
})

// Waits until the asynchronously loaded rate table
// has re-rendered the summary in the display currency.
async function waitForConversion(container) {
  await waitFor(() => {
    const total = container.querySelector(
      '.checkout-summary-total-value',
    )
    if (!total || total.textContent === 'Unavailable') {
      throw new Error('total still unavailable')
    }
  })
}
