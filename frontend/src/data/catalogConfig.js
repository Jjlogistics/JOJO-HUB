import { resolveCatalogMode } from './catalogMode'

// A production Vite build must never select development samples implicitly,
// even when VITE_CATALOG_MODE is missing or mistakenly set to development.
export const CATALOG_MODE = resolveCatalogMode(
  import.meta.env.MODE,
  import.meta.env.VITE_CATALOG_MODE,
)

export const catalogConfig = Object.freeze({
  mode: CATALOG_MODE,
  isDevelopment: CATALOG_MODE === 'development',
  isSandbox: CATALOG_MODE === 'sandbox',
  isStaging: CATALOG_MODE === 'staging',
  allowsOrderSubmission: false,
  allowsPayment: false,
})

export function selectCatalog(mode, developmentCatalog, productionCatalog, stagingCatalog = []) {
  if (mode === 'development') return developmentCatalog
  if (mode === 'staging') return stagingCatalog
  if (mode !== 'production') return []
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

  if (mode === 'sandbox') {
    return 'Sandbox catalog: MongoDB-backed non-production data loaded through the verified Express API. No real order or payment can be submitted.'
  }

  if (mode === 'staging') {
    return productCount === 0
      ? 'Staging catalog is empty. No customer catalog, order, or payment is available.'
      : 'Staging catalog data is for isolated review only. No order or payment can be submitted.'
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
  if (value instanceof Date) return Number.isFinite(value.getTime())
  if (typeof value === 'string') return Number.isFinite(Date.parse(value))
  return false
}

function getVariantPrice(product, selectedVariants, basePrice, isProjection = false) {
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
        : (entry.status !== 'inactive' && (entry.id === selected || entry.value === selected || entry.label === selected)),
    )
    if (!option) return null
    if (typeof option === 'object' && option.available === false) return null
    if (typeof option === 'object' && !isProjection &&
      option.stockTrackingMode === 'untracked') return null
    if (typeof option === 'object' && !isProjection &&
      option.stockTrackingMode === 'tracked' &&
      (!Number.isSafeInteger(option.stockQuantity) || option.stockQuantity <= 0)) return null

    const optionPriceKobo = typeof option === 'object'
      ? option.priceOverrideKobo ?? option.priceKobo
      : undefined
    if (optionPriceKobo != null && (!Number.isSafeInteger(optionPriceKobo) || optionPriceKobo <= 0)) return null
    if (optionPriceKobo != null && !(isProjection ? option.priceVerified === true : isVerifiedPrice(option.priceVerification))) return null
    const amount = typeof option === 'object' && optionPriceKobo != null
      ? optionPriceKobo / 100
      : undefined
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

function isVerifiedPrice(verification) {
  return verification?.status === 'verified' &&
    verification.verificationMethod === 'admin-attestation-v1' &&
    typeof verification.sourceRef === 'string' && verification.sourceRef.trim().length > 0 &&
    typeof verification.verifiedBy === 'string' && verification.verifiedBy.length > 0 &&
    isValidTimestamp(verification.verifiedAt)
}

export function getCatalogPrice(
  product,
  selectedVariants = {},
  mode = CATALOG_MODE,
) {
  if (!product) return null

  if (mode === 'development') {
    const sample = product.samplePrice
    if (!sample || !isValidAmount(sample.amount) || !sample.currency) return null
    return {
      amount: sample.amount,
      currency: sample.currency,
      isSample: true,
    }
  }

  if (mode !== 'production' && mode !== 'sandbox') return null

  if (product.catalogProjectionVersion === 1) {
    if (!Number.isSafeInteger(product.catalogPriceKobo) || product.catalogPriceKobo <= 0) return null
    const amount = getVariantPrice(product, selectedVariants, product.catalogPriceKobo / 100, true)
    return amount === null ? null : { amount, currency: 'NGN', isSample: false }
  }

  if (product.baseCurrency !== 'NGN' ||
    !Number.isSafeInteger(product.priceKobo) || product.priceKobo <= 0 ||
    !isVerifiedPrice(product.priceVerification)) {
    return null
  }

  const amount = getVariantPrice(product, selectedVariants, product.priceKobo / 100)
  if (amount === null) return null
  return { amount, currency: 'NGN', isSample: false }
}

export function getCatalogAvailability(product, mode = CATALOG_MODE) {
  if (product?.catalogProjectionVersion === 1) {
    return ['in-stock', 'out-of-stock'].includes(product.catalogAvailability?.status)
      ? { status: product.catalogAvailability.status }
      : null
  }
  if (mode !== 'production' && mode !== 'sandbox') return null
  const availability = product?.availability
  if (
    availability?.status !== 'verified' ||
    availability.verificationMethod !== 'admin-attestation-v1' ||
    typeof availability.sourceRef !== 'string' || !availability.sourceRef.trim() ||
    typeof availability.verifiedBy !== 'string' || !availability.verifiedBy ||
    !isValidTimestamp(availability.verifiedAt)
  ) return null

  const inventory = product?.inventory
  // Untracked inventory has no explicit stock state. Keep it out of the
  // customer catalog until the canonical record can express that state.
  if (inventory?.trackingMode !== 'tracked' ||
    !Number.isSafeInteger(inventory.quantity) || inventory.quantity < 0) return null
  return { status: inventory.quantity > 0 ? 'in-stock' : 'out-of-stock', verifiedAt: availability.verifiedAt }
}
