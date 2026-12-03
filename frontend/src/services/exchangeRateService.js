import { EMPTY_RATE_TABLE } from '../utils/currency'

// Replaceable exchange-rate source for the currency system.
//
// This implementation fetches from exchangerate.fun, a free public API
// that does not require an API key. It returns rates with USD as base
// (default), which we convert to NGN-as-base for our internal currency
// system. The provider supports 160+ currencies including NGN, USD, EUR.
//
// In development mode, if the fetch fails, we fall back to a static
// rate table so that shipping calculations and currency conversions
// work with the sample catalog data (which uses USD prices).
// In production, we return an empty rate table so the currency system
// safely remains in 'unavailable' state when rates cannot be verified.
const DEVELOPMENT_FALLBACK_RATES = Object.freeze({
  rates: Object.freeze({
    USD: 1600,
    EUR: 1700,
  }),
  updatedAt: Date.now(),
  source: 'development-fallback',
})

export async function loadExchangeRates() {
  const isDevelopment = import.meta.env.DEV || import.meta.env.VITE_CATALOG_MODE !== 'production'

  // In development, provide immediate fallback rates so there's no
  // race condition where shipping calculation runs before async load completes.
  // The async fetch will update the rates if successful.
  const fallbackRateTable = isDevelopment
    ? DEVELOPMENT_FALLBACK_RATES
    : EMPTY_RATE_TABLE

  const timeoutMs = 5000
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs)

  try {
    // Use USD as base since exchangerate.fun defaults to USD and supports
    // all three required currencies (USD, EUR, NGN) in a single response.
    const response = await fetch(
      'https://api.exchangerate.fun/latest?base=USD&symbols=NGN,EUR',
      { signal: controller.signal },
    )
    clearTimeout(timeoutId)

    if (!response.ok) {
      return fallbackRateTable
    }

    const data = await response.json()

    if (!data?.rates || typeof data.rates !== 'object') {
      return fallbackRateTable
    }

    const usdToNgn = data.rates.NGN
    const usdToEur = data.rates.EUR

    if (
      typeof usdToNgn !== 'number' ||
      typeof usdToEur !== 'number' ||
      usdToNgn <= 0 ||
      usdToEur <= 0
    ) {
      return fallbackRateTable
    }

    // Our system uses NGN as base: rates[currency] = NGN per 1 unit of currency
    // exchangerate.fun gives USD as base: rates[currency] = currency per 1 USD
    // So: NGN per 1 USD = NGN per 1 USD (direct from response)
    // And: NGN per 1 EUR = (NGN per 1 USD) / (EUR per 1 USD)
    const ngnPerUsd = usdToNgn
    const ngnPerEur = usdToNgn / usdToEur

    return Object.freeze({
      rates: Object.freeze({
        USD: ngnPerUsd,
        EUR: ngnPerEur,
      }),
      updatedAt: Date.now(),
      source: 'exchangerate.fun',
    })
  } catch {
    clearTimeout(timeoutId)
    // Network error, CORS, timeout, or any other failure:
    // In development, use fallback rates so sample catalog works.
    // In production, return empty table so conversion stays 'unavailable'.
    return fallbackRateTable
  }
}

export function getDevelopmentFallbackRates() {
  return DEVELOPMENT_FALLBACK_RATES
}