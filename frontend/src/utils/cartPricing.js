import { getProductBySlug } from '../data/products'
import { roundToMinorUnits } from './currency'
import { getCatalogPrice } from '../data/catalogConfig'

// Cart lines are persisted in localStorage, which a
// customer can edit. Always price a line from the
// trusted product catalog; fall back to the stored
// price only when the product no longer exists.
export function resolveCartLinePrice(item) {
  const product = getProductBySlug(item.productSlug)
  const price = getCatalogPrice(product, item.selectedVariants || {})
  return price
    ? { price: price.amount, currency: price.currency, available: true }
    : { price: null, currency: null, available: false }
}

export function hasUnavailableCartPrices(items) {
  return items.some((item) => !resolveCartLinePrice(item).available)
}

// Subtotals are kept per source currency so amounts
// in different currencies are never mixed into one
// number. The underlying price and quantity are
// unaffected by the selected display currency.
export function calculateCartSubtotals(items) {
  const subtotals = {}
  items.forEach((item) => {
    const { price, currency } = resolveCartLinePrice(item)
    if (price === null) return
    subtotals[currency] =
      (subtotals[currency] || 0) + price * item.quantity
  })
  return subtotals
}

// Sums per-currency subtotals and an optional shipping
// fee into a single display-currency total. convert maps
// (amount, sourceCurrency) to the display currency and
// returns null when no verified rate exists. The total
// is null when any amount cannot be converted, so
// callers never show a fabricated cross-currency total.
export function calculateOrderTotal(
  subtotals,
  shippingFee,
  shippingCurrency,
  convert,
) {
  const lines = Object.entries(subtotals || {}).map(
    ([currency, amount]) => ({ amount, currency }),
  )
  if (shippingFee !== null && shippingFee !== undefined) {
    lines.push({ amount: shippingFee, currency: shippingCurrency })
  }

  let total = 0
  for (const line of lines) {
    const converted = convert(line.amount, line.currency)
    if (converted === null || Number.isNaN(converted)) return null
    total += converted
  }
  return roundToMinorUnits(total)
}
