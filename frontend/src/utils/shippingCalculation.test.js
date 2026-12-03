import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  calculateShippingBreakdownPreview,
  calculateShippingKoboPreview,
  getSpecialDeliveryLinesFromCart,
  SPECIAL_DELIVERY_FEE_KOBO,
} from './shippingCalculation'

vi.mock('../data/products', () => ({
  getProductBySlug: vi.fn(),
}))

vi.mock('../data/specialDelivery', () => ({
  getSpecialDeliveryOptionBySlug: vi.fn(),
}))

vi.mock('../data/catalogConfig', () => ({
  getCatalogPrice: vi.fn(),
}))

vi.mock('../utils/currency', () => ({
  convertAmount: vi.fn(),
  BASE_CURRENCY: 'NGN',
}))

import { getProductBySlug } from '../data/products'
import { getSpecialDeliveryOptionBySlug } from '../data/specialDelivery'
import { getCatalogPrice } from '../data/catalogConfig'
import { convertAmount } from '../utils/currency'

function makeProduct(overrides = {}) {
  return {
    id: 'prod-1',
    slug: 'test-product',
    name: 'Test Product',
    specialDeliveryType: null,
    pricing: {
      status: 'verified',
      baseCurrency: 'NGN',
      basePriceNgn: 100000,
      variantPricesNgn: {},
      lastConfirmedAt: '2026-01-01T00:00:00Z',
    },
    variants: [],
    ...overrides,
  }
}

function makeCartItem(overrides = {}) {
  return {
    key: 'line-1',
    productSlug: 'test-product',
    productId: 'prod-1',
    productName: 'Test Product',
    quantity: 1,
    selectedVariants: {},
    personalization: {},
    image: '/test.svg',
    ...overrides,
  }
}

const defaultRateTable = {
  rates: {
    USD: 1600,
    EUR: 1700,
  },
}

describe('calculateShippingKoboPreview', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    convertAmount.mockImplementation((amount, from, to, rateTable) => {
      if (from === to) return amount
      const rate = rateTable?.rates?.[from]
      if (rate === undefined) return null
      return amount * rate
    })
  })

  it('returns 0 for empty cart', () => {
    const fee = calculateShippingKoboPreview([], [], 'Nigeria', defaultRateTable)
    expect(fee).toBe(0)
  })

  it('returns null when catalog price is unavailable', () => {
    getProductBySlug.mockReturnValue(makeProduct())
    getCatalogPrice.mockReturnValue(null)
    getSpecialDeliveryOptionBySlug.mockReturnValue(null)

    const cartItems = [makeCartItem()]
    const fee = calculateShippingKoboPreview(cartItems, [], 'Nigeria', defaultRateTable)
    expect(fee).toBeNull()
  })

  it('does not calculate shipping before a valid delivery address is supplied', () => {
    getProductBySlug.mockReturnValue(makeProduct())
    getCatalogPrice.mockReturnValue({ amount: 1000, currency: 'NGN' })
    getSpecialDeliveryOptionBySlug.mockReturnValue(null)

    expect(calculateShippingKoboPreview([makeCartItem()], [], '', defaultRateTable)).toBeNull()
    expect(calculateShippingKoboPreview([makeCartItem()], [], null, defaultRateTable)).toBeNull()
  })

  it('charges exactly ₦5,000 for standard delivery regardless of item count or price', () => {
    getProductBySlug.mockImplementation((slug) => {
      if (slug === 'product-1') return makeProduct({ id: 'prod-1', slug: 'product-1', pricing: { ...makeProduct().pricing, basePriceNgn: 300000 } })
      if (slug === 'product-2') return makeProduct({ id: 'prod-2', slug: 'product-2', pricing: { ...makeProduct().pricing, basePriceNgn: 200000 } })
      if (slug === 'product-3') return makeProduct({ id: 'prod-3', slug: 'product-3', pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } })
      return makeProduct()
    })
    getCatalogPrice.mockImplementation((product) => ({
      amount: product.pricing.basePriceNgn / 100,
      currency: 'NGN',
    }))
    getSpecialDeliveryOptionBySlug.mockReturnValue(null)

    const cartItems = [
      makeCartItem({ productSlug: 'product-1', productName: 'Product 1' }),
      makeCartItem({ productSlug: 'product-2', productName: 'Product 2' }),
      makeCartItem({ productSlug: 'product-3', productName: 'Product 3' }),
    ]

    const fee = calculateShippingKoboPreview(cartItems, [], 'Nigeria', defaultRateTable)
    expect(fee).toBe(500000)
  })

  it('charges exactly ₦5,000 for a single standard item', () => {
    getProductBySlug.mockReturnValue(makeProduct({ pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } }))
    getCatalogPrice.mockReturnValue({ amount: 1000, currency: 'NGN' })
    getSpecialDeliveryOptionBySlug.mockReturnValue(null)

    const cartItems = [makeCartItem()]
    const fee = calculateShippingKoboPreview(cartItems, [], 'Nigeria', defaultRateTable)
    expect(fee).toBe(500000)
  })

  it('charges exactly ₦5,000 for foreign-currency-priced standard items', () => {
    getProductBySlug.mockReturnValue(makeProduct({ pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } }))
    getCatalogPrice.mockReturnValue({ amount: 129.99, currency: 'USD' })
    getSpecialDeliveryOptionBySlug.mockReturnValue(null)

    const cartItems = [makeCartItem({ productName: 'Giant Teddy Bear' })]

    // No server promotion preview was supplied, so keep the standard shipping estimate.
    const fee = calculateShippingKoboPreview(cartItems, [], 'Nigeria', defaultRateTable)
    expect(fee).toBe(500000)
  })

  it('returns null when exchange rate is unavailable for foreign currency', () => {
    getProductBySlug.mockReturnValue(makeProduct({ pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } }))
    getCatalogPrice.mockReturnValue({ amount: 129.99, currency: 'USD' })
    getSpecialDeliveryOptionBySlug.mockReturnValue(null)

    const cartItems = [makeCartItem({ productName: 'Giant Teddy Bear' })]

    // Empty rate table - no USD rate available
    const fee = calculateShippingKoboPreview(cartItems, [], 'Nigeria', { rates: {} })
    expect(fee).toBeNull()
  })

  it('applies special delivery fee per special delivery line', () => {
    const specialDeliveryOption = {
      id: 'fresh-flowers',
      name: 'Fresh Flowers',
      countries: ['Nigeria', 'USA', 'Canada'],
    }

    getProductBySlug.mockImplementation((slug) => {
      if (slug === 'standard-product') {
        return makeProduct({ id: 'prod-1', slug: 'standard-product', pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } })
      }
      if (slug === 'special-product') {
        return makeProduct({ id: 'prod-2', slug: 'special-product', specialDeliveryType: 'fresh-flowers', pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } })
      }
      return makeProduct()
    })
    getCatalogPrice.mockImplementation((product) => ({
      amount: product.pricing.basePriceNgn / 100,
      currency: 'NGN',
    }))
    getSpecialDeliveryOptionBySlug.mockImplementation((slug) => {
      if (slug === 'fresh-flowers') return specialDeliveryOption
      return null
    })

    const cartItems = [
      makeCartItem({ productSlug: 'standard-product', productId: 'prod-1', productName: 'Standard Product' }),
      makeCartItem({ productSlug: 'special-product', productId: 'prod-2', productName: 'Special Product', key: 'line-2' }),
    ]

    const specialDeliveryLines = [
      { item: { productId: 'prod-2' }, option: specialDeliveryOption },
    ]

    const fee = calculateShippingKoboPreview(cartItems, specialDeliveryLines, 'Nigeria', defaultRateTable)
    expect(fee).toBe(1000000)
  })

  it('applies special delivery fee per line for multiple special delivery items', () => {
    const specialDeliveryOption = {
      id: 'fresh-flowers',
      name: 'Fresh Flowers',
      countries: ['Nigeria', 'USA', 'Canada'],
    }

    getProductBySlug.mockImplementation((slug) => {
      if (slug === 'special-product-1') {
        return makeProduct({ id: 'prod-1', slug: 'special-product-1', specialDeliveryType: 'fresh-flowers', pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } })
      }
      if (slug === 'special-product-2') {
        return makeProduct({ id: 'prod-2', slug: 'special-product-2', specialDeliveryType: 'fresh-flowers', pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } })
      }
      return makeProduct()
    })
    getCatalogPrice.mockImplementation((product) => ({
      amount: product.pricing.basePriceNgn / 100,
      currency: 'NGN',
    }))
    getSpecialDeliveryOptionBySlug.mockReturnValue(specialDeliveryOption)

    const cartItems = [
      makeCartItem({ productSlug: 'special-product-1', productId: 'prod-1', productName: 'Special Product 1' }),
      makeCartItem({ productSlug: 'special-product-2', productId: 'prod-2', productName: 'Special Product 2', key: 'line-2' }),
    ]

    const specialDeliveryLines = [
      { item: { productId: 'prod-1' }, option: specialDeliveryOption },
      { item: { productId: 'prod-2' }, option: specialDeliveryOption },
    ]

    const fee = calculateShippingKoboPreview(cartItems, specialDeliveryLines, 'Nigeria', defaultRateTable)
    expect(fee).toBe(1000000)
  })

  it('returns null when a special delivery option is unavailable for the destination', () => {
    const specialDeliveryOption = {
      id: 'fresh-flowers',
      name: 'Fresh Flowers',
      countries: ['USA', 'Canada'],
    }

    getProductBySlug.mockImplementation((slug) => {
      if (slug === 'special-product') {
        return makeProduct({ id: 'prod-1', slug: 'special-product', specialDeliveryType: 'fresh-flowers', pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } })
      }
      return makeProduct()
    })
    getCatalogPrice.mockImplementation((product) => ({
      amount: product.pricing.basePriceNgn / 100,
      currency: 'NGN',
    }))
    getSpecialDeliveryOptionBySlug.mockReturnValue(specialDeliveryOption)

    const cartItems = [
      makeCartItem({ productSlug: 'special-product', productId: 'prod-1', productName: 'Special Product' }),
    ]

    const specialDeliveryLines = [
      { item: { productId: 'prod-1' }, option: specialDeliveryOption },
    ]

    const fee = calculateShippingKoboPreview(cartItems, specialDeliveryLines, 'Nigeria', defaultRateTable)
    expect(fee).toBeNull()
  })

  it('handles quantities correctly in line totals', () => {
    getProductBySlug.mockImplementation((slug) => {
      if (slug === 'product-1') return makeProduct({ id: 'prod-1', slug: 'product-1', pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } })
      if (slug === 'product-2') return makeProduct({ id: 'prod-2', slug: 'product-2', pricing: { ...makeProduct().pricing, basePriceNgn: 200000 } })
      return makeProduct()
    })
    getCatalogPrice.mockImplementation((product) => ({
      amount: product.pricing.basePriceNgn / 100,
      currency: 'NGN',
    }))
    getSpecialDeliveryOptionBySlug.mockReturnValue(null)

    const cartItems = [
      makeCartItem({ productSlug: 'product-1', productName: 'Product 1', quantity: 2 }),
      makeCartItem({ productSlug: 'product-2', productName: 'Product 2', quantity: 1 }),
    ]

    const fee = calculateShippingKoboPreview(cartItems, [], 'Nigeria', defaultRateTable)
    expect(fee).toBe(500000)
  })

  it('handles variant pricing correctly', () => {
    const productWithVariant = makeProduct({
      id: 'prod-1',
      slug: 'product-with-variant',
      pricing: {
        ...makeProduct().pricing,
        basePriceNgn: 100000,
        variantPricesNgn: { 'Size=Large': 150000 },
      },
      variants: [{ name: 'Size', options: ['Small', 'Medium', 'Large'] }],
    })

    getProductBySlug.mockReturnValue(productWithVariant)
    getCatalogPrice.mockReturnValue({ amount: 1500, currency: 'NGN' })
    getSpecialDeliveryOptionBySlug.mockReturnValue(null)

    const cartItems = [
      makeCartItem({ productSlug: 'product-with-variant', productName: 'Product with Variant', selectedVariants: { Size: 'Large' } }),
    ]

    const fee = calculateShippingKoboPreview(cartItems, [], 'Nigeria', defaultRateTable)
    expect(fee).toBe(500000)
  })

  it('handles mixed USD and NGN prices in cart', () => {
    getProductBySlug.mockImplementation((slug) => {
      if (slug === 'usd-product') {
        return makeProduct({ id: 'prod-1', slug: 'usd-product', pricing: { ...makeProduct().pricing, basePriceNgn: 100000 } })
      }
      if (slug === 'ngn-product') {
        return makeProduct({ id: 'prod-2', slug: 'ngn-product', pricing: { ...makeProduct().pricing, basePriceNgn: 200000 } })
      }
      return makeProduct()
    })
    getCatalogPrice.mockImplementation((product) => {
      if (product.slug === 'usd-product') return { amount: 100, currency: 'USD' }
      if (product.slug === 'ngn-product') return { amount: 2000, currency: 'NGN' }
      return { amount: 1000, currency: 'NGN' }
    })
    getSpecialDeliveryOptionBySlug.mockReturnValue(null)

    const cartItems = [
      makeCartItem({ productSlug: 'usd-product', productId: 'prod-1', productName: 'USD Product' }),
      makeCartItem({ productSlug: 'ngn-product', productId: 'prod-2', productName: 'NGN Product' }),
    ]

    // No server promotion preview was supplied, so keep the standard estimate.
    const fee = calculateShippingKoboPreview(cartItems, [], 'Nigeria', defaultRateTable)
    expect(fee).toBe(500000)
  })

  it('never waives standard shipping and preserves the special-delivery fee', () => {
    const specialOption = { id: 'express', countries: ['Nigeria'] }
    getProductBySlug.mockImplementation((slug) => makeProduct({
      id: slug,
      slug,
      specialDeliveryType: slug === 'express' ? 'express' : null,
    }))
    getCatalogPrice.mockReturnValue({ amount: 2000, currency: 'NGN' })
    getSpecialDeliveryOptionBySlug.mockReturnValue(specialOption)
    const cartItems = [
      makeCartItem({ productSlug: 'standard', productId: 'standard' }),
      makeCartItem({ productSlug: 'express', productId: 'express', key: 'express-line' }),
    ]
    const lines = [{ item: { productId: 'express' }, option: specialOption }]

    const breakdown = calculateShippingBreakdownPreview(
      cartItems,
      lines,
      'Nigeria',
      defaultRateTable,
      true,
    )

    expect(breakdown).toEqual({
      originalShippingKobo: 1000000,
      freeShippingDiscountKobo: 0,
      shippingKobo: 1000000,
    })
  })
})

describe('getSpecialDeliveryLinesFromCart', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns empty array when no items have special delivery', () => {
    getProductBySlug.mockReturnValue(makeProduct({ specialDeliveryType: null }))
    getSpecialDeliveryOptionBySlug.mockReturnValue(null)

    const cartItems = [makeCartItem(), makeCartItem({ productSlug: 'product-2' })]
    const lines = getSpecialDeliveryLinesFromCart(cartItems)
    expect(lines).toEqual([])
  })

  it('returns special delivery lines for items with special delivery type', () => {
    const specialOption = {
      id: 'fresh-flowers',
      name: 'Fresh Flowers',
      countries: ['Nigeria', 'USA', 'Canada'],
    }

    getProductBySlug.mockImplementation((slug) => {
      if (slug === 'special-product') {
        return makeProduct({ id: 'prod-1', slug: 'special-product', specialDeliveryType: 'fresh-flowers' })
      }
      return makeProduct({ specialDeliveryType: null })
    })
    getSpecialDeliveryOptionBySlug.mockReturnValue(specialOption)

    const cartItems = [
      makeCartItem({ productSlug: 'standard-product', productName: 'Standard' }),
      makeCartItem({ productSlug: 'special-product', productName: 'Special', key: 'line-2' }),
    ]

    const lines = getSpecialDeliveryLinesFromCart(cartItems)
    expect(lines).toHaveLength(1)
    expect(lines[0].option.id).toBe('fresh-flowers')
    expect(lines[0].item.productName).toBe('Special')
  })
})

describe('SPECIAL_DELIVERY_FEE_KOBO', () => {
  it('equals 500000 kobo (₦5,000)', () => {
    expect(SPECIAL_DELIVERY_FEE_KOBO).toBe(500000)
  })
})