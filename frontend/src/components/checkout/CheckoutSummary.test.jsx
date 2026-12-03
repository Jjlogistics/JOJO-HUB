import { render, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CheckoutSummary from './CheckoutSummary'
import { AuthProvider } from '../../context/AuthProvider'
import { CurrencyProvider } from '../../context/CurrencyProvider'
import { products } from '../../data/products'
import { formatPrice } from '../../utils/formatters'
import { getCatalogPrice } from '../../data/catalogConfig'
import { EMPTY_RATE_TABLE } from '../../utils/currency'

const CURRENCY_STORAGE_KEY = 'jojohub.currency'

// Use the first product from the demo catalog (Gold Pendant Necklace, $89.00)
const catalogProduct = products[0]
const catalogPrice = getCatalogPrice(catalogProduct)

// 2 × $89.00 = $178.00
const cartItems = [
  {
    key: 'line-1',
    productSlug: catalogProduct.slug,
    productName: catalogProduct.name,
    quantity: 2,
    selectedVariants: { 'Chain Length': '16 in' },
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
  originalShippingFee = null,
  freeShippingDiscountKobo = 0,
  welcomePromotion = null,
  authoritativeSubtotalKobo = null,
  promotionPreview = null,
} = {}) {
  return render(
    <AuthProvider>
      <CurrencyProvider loadRates={loadRates}>
        <CheckoutSummary
          cartItems={cartItems}
          subtotals={subtotals}
          shippingLabel={shippingLabel}
          shippingFee={shippingFee}
          originalShippingFee={originalShippingFee}
          freeShippingDiscountKobo={freeShippingDiscountKobo}
          welcomePromotion={welcomePromotion}
          authoritativeSubtotalKobo={authoritativeSubtotalKobo}
          promotionPreview={promotionPreview}
        />
      </CurrencyProvider>
    </AuthProvider>,
  )
}

describe('CheckoutSummary currency handling', () => {
  it('prices line items from the trusted catalog, not the stored cart', async () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'NGN')
    // With development fallback rates, prices are converted to NGN
    const { container } = renderSummary()
    await waitFor(() =>
      expect(container.querySelector('.checkout-summary-item-total').textContent).toMatch(/NGN/),
    )
    // The line item uses the catalog price ($89.00), not the tampered stored price ($0.01)
    // With development fallback rates (1 USD = 1600 NGN), line total = 89 * 2 * 1600 = 284,800 NGN
    expect(
      container.querySelector('.checkout-summary-item-total')
        .textContent,
    ).not.toContain('0.02') // Not the tampered price
    expect(
      container.querySelector('.checkout-summary-item-total')
        .textContent,
    ).toContain('284,800') // 89 * 2 * 1600 = 284,800 NGN
  })

  it('keeps the subtotal in its source currency when rates are unavailable', async () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'NGN')
    const { container } = renderSummary({
      loadRates: async () => ({ ...EMPTY_RATE_TABLE }),
    })
    await waitFor(() =>
      expect(container.querySelector('.currency-notice').textContent).toBe(
        'Prices are shown in USD because verified exchange rates to NGN are not yet available.',
      ),
    )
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

  it('shows the estimated NGN shipping fee once the address is provided', async () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'NGN')
    // Shipping fee is now in kobo (minor units)
    const shippingFeeKobo = 500000 // ₦5,000
    const { container } = renderSummary({
      loadRates: async () => ({ ...EMPTY_RATE_TABLE }),
      shippingFee: shippingFeeKobo,
    })
    await waitFor(() =>
      expect(container.querySelector('.checkout-summary-total-value').textContent).toBe('Unavailable'),
    )
    expect(
      container.querySelector('.checkout-summary-shipping')
        .textContent,
    ).toBe(formatPrice(shippingFeeKobo / 100, 'NGN'))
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
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'NGN')
    const shippingFeeKobo = 500000 // ₦5,000
    const { container } = renderSummary({
      loadRates: async () => freshRates,
      shippingFee: shippingFeeKobo,
    })

    // The rate table loads asynchronously.
    await waitForConversion(container)

    // Subtotal: 178.00 USD × 1500 NGN per USD.
    expect(
      container.querySelector(
        '.checkout-summary-rows .checkout-summary-value',
      ).textContent,
    ).toBe(formatPrice(catalogPrice.amount * 2 * 1500, 'NGN'))

    // The NGN shipping fee is already in the display currency.
    expect(
      container.querySelector('.checkout-summary-shipping')
        .textContent,
    ).toBe(formatPrice(shippingFeeKobo / 100, 'NGN'))

    // Total: converted subtotal + shipping fee.
    const expectedTotal = catalogPrice.amount * 2 * 1500 + shippingFeeKobo / 100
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
    const shippingFeeKobo = 500000 // ₦5,000
    const { container } = renderSummary({
      loadRates: async () => freshRates,
      shippingFee: shippingFeeKobo,
    })

    await waitForConversion(container)

    // Subtotal is already USD: no conversion needed (178.00 USD).
    expect(
      container.querySelector(
        '.checkout-summary-rows .checkout-summary-value',
      ).textContent,
    ).toBe(formatPrice(catalogPrice.amount * 2, catalogPrice.currency))

    // Shipping: 5000 NGN / 1500 NGN per USD = $3.33...
    expect(
      container.querySelector('.checkout-summary-shipping')
        .textContent,
    ).toBe(formatPrice(5000 / 1500, 'USD'))

    // Total: 178.00 + 3.33... rounded at the boundary = $181.33.
    expect(
      container.querySelector('.checkout-summary-total-value')
        .textContent,
    ).toBe(formatPrice(181.33, 'USD'))
  })

  it('reconciles authoritative subtotal, welcome discount, flat shipping, and final total', async () => {
    window.localStorage.setItem(CURRENCY_STORAGE_KEY, 'NGN')
    const { container } = renderSummary({
      loadRates: async () => ({ ...EMPTY_RATE_TABLE }),
      shippingFee: 500000,
      originalShippingFee: 500000,
      freeShippingDiscountKobo: 0,
      welcomePromotion: {
        id: 'WELCOME10',
        discountKobo: 2000000,
      },
      authoritativeSubtotalKobo: 20000000,
    })

    await waitFor(() =>
      expect(container.querySelector('.checkout-summary-total-value').textContent).toBe(
        formatPrice(185000, 'NGN'),
      ),
    )
    expect(container.textContent).toContain('Welcome discount (10%)')
    expect(container.querySelector('.checkout-summary-shipping').textContent).toBe(
      formatPrice(5000, 'NGN'),
    )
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