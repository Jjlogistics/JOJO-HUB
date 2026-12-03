import { getProductBySlug } from '../data/products'
import { roundToMinorUnits } from './currency'
import { getCatalogAvailability, getCatalogPrice } from '../data/catalogConfig'

// Cart lines are persisted in localStorage, which a
// customer can edit. Always price a line from the
// trusted product catalog; fall back to the stored
// price only when the product no longer exists.
export function resolveCartLinePrice(item) {
  if (!item || typeof item !== 'object') return { price: null, currency: null, available: false }
  const product = getProductBySlug(item.productSlug)
  const hasStoredProductId = typeof item.productId === 'string' && item.productId.trim().length > 0
  if (
    !product ||
    (hasStoredProductId && item.productId !== product.id) ||
    item.productSlug !== product.slug ||
    !Number.isSafeInteger(item.quantity) ||
    item.quantity < 1 ||
    item.quantity > 99
  ) return { price: null, currency: null, available: false }

  let selectedVariants = item.selectedVariants
  if (!selectedVariants || typeof selectedVariants !== 'object' || Array.isArray(selectedVariants)) {
    selectedVariants = {}
  }

  const productVariants = product.variants || []
  if (getCatalogAvailability(product)?.status === 'out-of-stock') {
    return { price: null, currency: null, available: false }
  }
  const normalizedVariants = { ...selectedVariants }
  for (const variant of productVariants) {
    if (variant.status === 'inactive') continue
    const hasSelection = Object.hasOwn(normalizedVariants, variant.name)
    if (hasSelection) {
      const selectedValue = normalizedVariants[variant.name]
      const option = variant.options?.find((entry) => typeof entry === 'string'
        ? entry === selectedValue
        : entry.status !== 'inactive' &&
          (entry.id === selectedValue || entry.value === selectedValue || entry.label === selectedValue))
      if (!option) return { price: null, currency: null, available: false }
      continue
    }
    if (variant.required !== false) {
      return { price: null, currency: null, available: false }
    }
    const fallbackOption = (variant.options || []).find((entry) => {
      if (typeof entry === 'string') return true
      return entry && entry.status !== 'inactive'
    })
    if (fallbackOption !== undefined) {
      normalizedVariants[variant.name] = typeof fallbackOption === 'string'
        ? fallbackOption
        : (fallbackOption.id ?? fallbackOption.value ?? fallbackOption.label)
    }
  }

  const price = getCatalogPrice(product, normalizedVariants)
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
