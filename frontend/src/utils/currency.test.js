import { describe, expect, it } from 'vitest'
import {
  BASE_CURRENCY,
  DISPLAY_CURRENCIES,
  EMPTY_RATE_TABLE,
  RATE_STALENESS_MS,
  canConvert,
  convertAmount,
  formatPrice,
  getRateStatus,
  isSupportedCurrency,
  normalizeCurrency,
  roundToMinorUnits,
} from './currency'

const freshRates = {
  rates: { USD: 1500, EUR: 1650 },
  updatedAt: Date.now(),
  source: 'test-source',
}

describe('currency configuration', () => {
  it('uses NGN as the base and supports NGN, USD and EUR', () => {
    expect(BASE_CURRENCY).toBe('NGN')
    expect(DISPLAY_CURRENCIES).toEqual(['NGN', 'USD', 'EUR'])
  })

  it('falls back to NGN for unsupported or missing currencies when no fallback is given', () => {
    expect(isSupportedCurrency('NGN')).toBe(true)
    expect(isSupportedCurrency('GBP')).toBe(false)
    expect(normalizeCurrency('GBP')).toBe('NGN')
    expect(normalizeCurrency(undefined)).toBe('NGN')
  })

  it('uses USD as the default display currency fallback', () => {
    expect(normalizeCurrency('GBP', 'USD')).toBe('USD')
  })
})

describe('currency formatting', () => {
  it('formats NGN, USD and EUR with their currency symbols', () => {
    // The exact symbol depends on the runtime's ICU data:
    // NGN renders as "₦5,000.00" with full ICU data and
    // as "NGN 5,000.00" with the currency-code fallback.
    expect(formatPrice(5000, 'NGN')).toMatch(/^(₦|NGN\s?)5,000\.00$/)
    expect(formatPrice(49.99, 'USD')).toBe('$49.99')
    expect(formatPrice(42, 'EUR')).toMatch(/^(€|EUR\s?)42\.00$/)
  })
})

describe('conversion', () => {
  it('returns the amount unchanged for the same currency', () => {
    expect(convertAmount(49.99, 'USD', 'USD', freshRates)).toBe(49.99)
  })

  it('converts through the NGN pivot', () => {
    // USD -> NGN: 100 × 1500
    expect(convertAmount(100, 'USD', 'NGN', freshRates)).toBe(150000)
    // NGN -> USD: 150000 / 1500
    expect(convertAmount(150000, 'NGN', 'USD', freshRates)).toBe(100)
    // USD -> EUR via NGN: 100 × 1500 / 1650
    expect(convertAmount(100, 'USD', 'EUR', freshRates)).toBeCloseTo(
      90.90909,
      5,
    )
  })

  it('returns null instead of guessing when rates are missing', () => {
    expect(convertAmount(100, 'USD', 'NGN', EMPTY_RATE_TABLE)).toBeNull()
    expect(convertAmount(100, 'USD', 'EUR', EMPTY_RATE_TABLE)).toBeNull()
    // The NGN shipping fee cannot be shown in a foreign
    // currency without a verified rate either.
    expect(convertAmount(5000, 'NGN', 'USD', EMPTY_RATE_TABLE)).toBeNull()
  })

  it('returns null when only one side of the pair is rated', () => {
    const partial = { rates: { USD: 1500 }, updatedAt: Date.now() }
    expect(convertAmount(100, 'USD', 'NGN', partial)).toBe(150000)
    expect(convertAmount(100, 'EUR', 'NGN', partial)).toBeNull()
  })

  it('reports whether a pair can convert', () => {
    expect(canConvert('USD', 'NGN', freshRates)).toBe(true)
    expect(canConvert('NGN', 'NGN', EMPTY_RATE_TABLE)).toBe(true)
    expect(canConvert('USD', 'NGN', EMPTY_RATE_TABLE)).toBe(false)
  })

  it('never mutates the rate table or the amount', () => {
    const amount = 49.99
    convertAmount(amount, 'USD', 'NGN', freshRates)
    expect(amount).toBe(49.99)
    expect(freshRates.rates).toEqual({ USD: 1500, EUR: 1650 })
  })
})

describe('rate status', () => {
  it('is unavailable without rates', () => {
    expect(getRateStatus(EMPTY_RATE_TABLE)).toBe('unavailable')
    expect(getRateStatus(undefined)).toBe('unavailable')
  })

  it('is available for fresh rates', () => {
    expect(getRateStatus(freshRates)).toBe('available')
  })

  it('is stale for old rates', () => {
    const stale = {
      rates: { USD: 1500 },
      updatedAt: Date.now() - RATE_STALENESS_MS - 1000,
    }
    expect(getRateStatus(stale)).toBe('stale')
  })

  it('treats rates without a timestamp as stale', () => {
    expect(getRateStatus({ rates: { USD: 1500 } })).toBe('stale')
  })
})

describe('display rounding', () => {
  it('rounds to minor units at display and order boundaries', () => {
    expect(roundToMinorUnits(90.90909)).toBe(90.91)
    expect(roundToMinorUnits(150000)).toBe(150000)
  })
})
