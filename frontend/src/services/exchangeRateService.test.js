import { describe, expect, it, vi, beforeEach } from 'vitest'
import { loadExchangeRates, getDevelopmentFallbackRates } from '../services/exchangeRateService'
import { EMPTY_RATE_TABLE } from '../utils/currency'

// Mock fetch globally using vi.stubGlobal
const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

// In test mode, VITE_CATALOG_MODE is set to 'development' (see vite.config.js),
// so the service returns a development fallback rate table on failure.
// We define the expected fallback here for test assertions.
const DEVELOPMENT_FALLBACK_RATES = {
  USD: 1600,
  EUR: 1700,
}

function expectDevelopmentFallback(result) {
  expect(result.rates).toEqual(DEVELOPMENT_FALLBACK_RATES)
  expect(result.source).toBe('development-fallback')
  expect(typeof result.updatedAt).toBe('number')
  expect(result.updatedAt).toBeGreaterThan(0)
}

describe('exchangeRateService', () => {
  beforeEach(() => {
    mockFetch.mockReset()
  })

  it('returns development fallback table on network failure in test mode', async () => {
    mockFetch.mockRejectedValue(new TypeError('Network error'))

    const result = await loadExchangeRates()

    expectDevelopmentFallback(result)
  })

  it('returns development fallback table on HTTP error in test mode', async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500 })

    const result = await loadExchangeRates()

    expectDevelopmentFallback(result)
  })

  it('returns development fallback table on invalid JSON response in test mode', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ invalid: 'response' }),
    })

    const result = await loadExchangeRates()

    expectDevelopmentFallback(result)
  })

  it('returns development fallback table when rates are missing or invalid in test mode', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ rates: { NGN: 'invalid', EUR: 0.9 } }),
    })

    const result = await loadExchangeRates()

    expectDevelopmentFallback(result)
  })

  it('returns development fallback table when rates are zero or negative in test mode', async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ rates: { NGN: 0, EUR: 0.9 } }),
    })

    const result = await loadExchangeRates()

    expectDevelopmentFallback(result)
  })

  it('converts USD-base rates to NGN-base and returns valid table', async () => {
    // exchangerate.fun returns: 1 USD = 1500 NGN, 1 USD = 0.9 EUR
    // Our system needs: 1 USD = X NGN, 1 EUR = Y NGN
    // 1 EUR = 1500 / 0.9 = 1666.67 NGN
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ rates: { NGN: 1500, EUR: 0.9 } }),
    })

    const result = await loadExchangeRates()

    expect(result).not.toEqual(EMPTY_RATE_TABLE)
    expect(result.rates.USD).toBe(1500)
    expect(result.rates.EUR).toBeCloseTo(1666.67, 2)
    expect(result.source).toBe('exchangerate.fun')
    expect(typeof result.updatedAt).toBe('number')
    expect(result.updatedAt).toBeGreaterThan(0)
  })

  it('never throws — always returns a rate table', async () => {
    mockFetch.mockRejectedValue(new Error('Any error'))

    await expect(loadExchangeRates()).resolves.toBeDefined()
  })

  it('getDevelopmentFallbackRates returns correct fallback rates', () => {
    const fallback = getDevelopmentFallbackRates()
    expect(fallback.rates).toEqual(DEVELOPMENT_FALLBACK_RATES)
    expect(fallback.source).toBe('development-fallback')
    expect(typeof fallback.updatedAt).toBe('number')
    expect(fallback.updatedAt).toBeGreaterThan(0)
  })
})