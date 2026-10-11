import { EMPTY_RATE_TABLE } from '../utils/currency'

// Replaceable exchange-rate source for the currency system.
//
// No verified rate provider is configured yet, so this
// returns an empty rate table and every foreign-currency
// conversion stays unavailable. To enable NGN, USD and EUR
// display conversions, return a table from a trusted source
// (for example a server endpoint or a backend-for-frontend):
//
//   {
//     rates: { USD: <NGN per 1 USD>, EUR: <NGN per 1 EUR> },
//     updatedAt: <epoch milliseconds>,
//     source: '<provider name>',
//   }
//
// Rates must never be hardcoded guesses, and a paid API or
// API key must not be added without approval.
export async function loadExchangeRates() {
  return EMPTY_RATE_TABLE
}
