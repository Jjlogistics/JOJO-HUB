import { formatPrice } from './formatters'

// JOJO HUB currency system.
//
// NGN is the authoritative base currency: every exchange
// rate is expressed as NGN per 1 unit of the currency,
// and every conversion routes through the NGN pivot.
// Product and shipping amounts are never rewritten —
// conversion only produces display values.

export const BASE_CURRENCY = 'NGN'

export const DISPLAY_CURRENCIES = ['NGN', 'USD', 'EUR']

export const CURRENCY_OPTION_LABELS = {
  NGN: 'NGN — Nigerian naira',
  USD: 'USD — US dollar',
  EUR: 'EUR — euro',
}

export const DEFAULT_DISPLAY_CURRENCY = 'USD'

// Rates older than this are still usable for conversion
// but are flagged as possibly out of date.
export const RATE_STALENESS_MS = 24 * 60 * 60 * 1000

// A rate table must come from a trusted source. It stays
// empty until one is configured, which leaves every
// foreign-currency conversion unavailable instead of
// falling back to guessed rates.
export const EMPTY_RATE_TABLE = Object.freeze({
  rates: Object.freeze({}),
  updatedAt: null,
  source: null,
})

export function isSupportedCurrency(currency) {
  return DISPLAY_CURRENCIES.includes(currency)
}

export function normalizeCurrency(currency, fallback = BASE_CURRENCY) {
  return isSupportedCurrency(currency) ? currency : fallback
}

export function normalizeDisplayCurrency(currency) {
  return normalizeCurrency(currency, DEFAULT_DISPLAY_CURRENCY)
}

function rateFor(currency, rates) {
  // The base currency is the pivot: its rate is 1 by
  // definition and never needs to be supplied.
  if (currency === BASE_CURRENCY) return 1
  const rate = rates?.[currency]
  return typeof rate === 'number' && rate > 0 ? rate : null
}

export function canConvert(from, to, rateTable = EMPTY_RATE_TABLE) {
  if (from === to) return true
  return (
    rateFor(from, rateTable?.rates) !== null &&
    rateFor(to, rateTable?.rates) !== null
  )
}

// Returns the converted amount, or null when no verified
// rate exists for the currency pair. Never invents a rate.
export function convertAmount(amount, from, to, rateTable = EMPTY_RATE_TABLE) {
  if (from === to) return amount
  const fromRate = rateFor(from, rateTable?.rates)
  const toRate = rateFor(to, rateTable?.rates)
  if (fromRate === null || toRate === null) return null
  // Route through the NGN base: amount -> NGN -> target.
  return (amount * fromRate) / toRate
}

export function getRateStatus(rateTable = EMPTY_RATE_TABLE) {
  const rates = rateTable?.rates
  const hasRates = Boolean(rates && Object.keys(rates).length > 0)
  if (!hasRates) return 'unavailable'
  const updatedAt = rateTable?.updatedAt
  if (!updatedAt || Date.now() - updatedAt > RATE_STALENESS_MS) {
    return 'stale'
  }
  return 'available'
}

// Rounding happens at display and order boundaries only —
// never on intermediate line calculations.
export function roundToMinorUnits(amount) {
  return Math.round(amount * 100) / 100
}

export { formatPrice }
