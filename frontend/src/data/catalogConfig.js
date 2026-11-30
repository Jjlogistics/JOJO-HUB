export const CATALOG_MODE =
  import.meta.env.VITE_CATALOG_MODE === 'production'
    ? 'production'
    : 'development'

export const catalogConfig = Object.freeze({
  mode: CATALOG_MODE,
  isDevelopment: CATALOG_MODE === 'development',
  allowsOrderSubmission: false,
  allowsPayment: false,
})

export function selectCatalog(mode, developmentCatalog, productionCatalog) {
  if (mode === 'development') return developmentCatalog
  return productionCatalog.filter((product) =>
    product.status === 'published' &&
    getCatalogPrice(product, {}, 'production') &&
    getCatalogAvailability(product, 'production'),
  )
}

export function getCatalogNotice(mode = CATALOG_MODE, productCount = 0) {
  if (mode === 'development') {
    return 'Development catalog: product listings and prices are sample data. No supplier availability is confirmed, and checkout cannot place an order or take payment.'
  }

  if (productCount === 0) {
    return 'No verified catalog is configured. Browsing and checkout are unavailable for real purchases; no order or payment can be submitted.'
  }

  return 'Checkout is for address and layout testing only. No order or payment can be submitted.'
}

function isValidAmount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isValidTimestamp(value) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

function getVariantPrice(product, selectedVariants, basePrice) {
  if (!selectedVariants || Object.keys(selectedVariants).length === 0) {
    return basePrice
  }

  const overrides = []
  for (const variant of product.variants || []) {
    const selected = selectedVariants[variant.name]
    if (selected === undefined) continue

    const option = (variant.options || []).find((entry) =>
      typeof entry === 'string'
        ? entry === selected
        : (entry.id === selected || entry.value === selected || entry.label === selected),
    )
    if (!option) continue

    const mapped = product.pricing.variantPricesNgn?.[`${variant.name}=${selected}`]
    const amount = typeof option === 'object' ? option.priceNgn ?? mapped : mapped
    if (amount !== undefined) {
      if (!isValidAmount(amount)) return null
      overrides.push(amount)
    }
  }

  // A single explicit variant price can replace the base price.
  // Multiple price-driving options need an explicitly modeled
  // combination price before the amount can be trusted.
  if (overrides.length > 1) return null
  return overrides[0] ?? basePrice
}

export function getCatalogPrice(
  product,
  selectedVariants = {},
  mode = CATALOG_MODE,
) {
  if (!product) return null

  // Live backend catalogue products carry an authoritative NGN kobo price.
  // This branch is mode-independent so a MongoDB-published product renders a
  // real selling price in both development and production builds. The kobo
  // value is converted to naira exactly once (never divided by 100 twice).
  if (Number.isSafeInteger(product.catalogPriceKobo) && product.catalogPriceKobo > 0) {
    const baseNaira = product.catalogPriceKobo / 100
    const amount = getVariantPrice(product, selectedVariants, baseNaira)
    if (amount === null || !isValidAmount(amount)) return null
    return { amount, currency: 'NGN', isSample: false }
  }

  if (mode === 'development') {
    const sample = product.samplePrice
    if (!sample || !isValidAmount(sample.amount) || !sample.currency) return null
    return {
      amount: sample.amount,
      currency: sample.currency,
      isSample: true,
    }
  }

  const pricing = product.pricing
  if (
    pricing?.status !== 'verified' ||
    pricing.baseCurrency !== 'NGN' ||
    !isValidAmount(pricing.basePriceNgn) ||
    !isValidTimestamp(pricing.lastConfirmedAt)
  ) {
    return null
  }

  const amount = getVariantPrice(product, selectedVariants, pricing.basePriceNgn)
  if (amount === null) return null
  return { amount, currency: 'NGN', isSample: false }
}

export function getCatalogAvailability(product, mode = CATALOG_MODE) {
  // Live backend catalogue products expose an explicit availability status.
  // Honour it in every mode so out-of-stock items are never purchasable.
  if (product?.catalogAvailability?.status) {
    return {
      status: product.catalogAvailability.status,
      lastCheckedAt: product.catalogAvailability.lastCheckedAt ?? null,
    }
  }
  if (mode !== 'production') return null
  const inventory = product?.inventory
  if (
    !['in-stock', 'out-of-stock'].includes(inventory?.status) ||
    typeof inventory.source !== 'string' ||
    !inventory.source.trim() ||
    !isValidTimestamp(inventory.lastCheckedAt)
  ) {
    return null
  }
  return { status: inventory.status, lastCheckedAt: inventory.lastCheckedAt }
}
