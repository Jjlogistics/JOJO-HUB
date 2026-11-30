// Public (unauthenticated) catalogue service.
//
// Fetches the published, verified product catalogue from the configured JOJO HUB
// backend and adapts the backend public projection into the shape the existing
// storefront components already consume. Only the public projection is used —
// supplier cost, OAuth tokens and internal verification metadata are never read
// or exposed here.

const API_BASE_URL =
  typeof import.meta.env.VITE_API_URL === 'string' && import.meta.env.VITE_API_URL.trim().length > 0
    ? import.meta.env.VITE_API_URL.trim()
    : ''

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 50

function toNaira(catalogPriceKobo) {
  if (!Number.isSafeInteger(catalogPriceKobo) || catalogPriceKobo <= 0) return null
  // Convert NGN kobo to naira exactly once.
  return catalogPriceKobo / 100
}

function safeImageUrl(value) {
  return typeof value === 'string' && /^(https?:\/\/|\/)/i.test(value) ? value : null
}

function adaptVariant(variant) {
  if (!variant || typeof variant !== 'object') return null
  const options = Array.isArray(variant.options)
    ? variant.options
        .filter((option) => option && typeof option === 'object')
        .map((option) => {
          const mapped = {
            id: String(option.id ?? option.label ?? ''),
            label: String(option.label ?? option.id ?? ''),
            status: option.status === 'inactive' ? 'inactive' : 'active',
          }
          if (Number.isSafeInteger(option.priceOverrideKobo) && option.priceOverrideKobo > 0) {
            mapped.priceNgn = option.priceOverrideKobo / 100
          }
          return mapped
        })
    : []
  if (options.length === 0) return null
  return {
    id: String(variant.id ?? variant.name ?? ''),
    name: String(variant.name ?? ''),
    required: variant.required !== false,
    status: variant.status === 'inactive' ? 'inactive' : 'active',
    options,
  }
}

export function adaptBackendProduct(raw) {
  if (!raw || typeof raw !== 'object') return null
  const slug = typeof raw.slug === 'string' ? raw.slug : ''
  const id = String(raw.id ?? slug ?? '')
  if (!slug || !id) return null

  const naira = toNaira(raw.catalogPriceKobo)
  const availabilityStatus = raw.catalogAvailability?.status === 'out-of-stock'
    ? 'out-of-stock'
    : raw.catalogAvailability?.status === 'in-stock'
      ? 'in-stock'
      : null
  const checkedAt = new Date().toISOString()

  const images = (Array.isArray(raw.images) ? raw.images : [])
    .map((image) => {
      const url = safeImageUrl(image?.url)
      return url ? { url, altText: String(image?.altText ?? raw.name ?? 'Product image') } : null
    })
    .filter(Boolean)
  const image = safeImageUrl(raw.image) || images[0]?.url || null

  const variants = (Array.isArray(raw.variants) ? raw.variants : [])
    .map(adaptVariant)
    .filter(Boolean)

  return {
    id,
    slug,
    name: String(raw.name ?? ''),
    description: typeof raw.description === 'string' ? raw.description : '',
    category: String(raw.category ?? ''),
    categorySlug: String(raw.categorySlug ?? ''),
    subcategory: typeof raw.subcategory === 'string' ? raw.subcategory : '',
    image,
    images,
    variants,
    isFeatured: false,
    specialDeliveryType: raw.specialDeliveryType || undefined,
    supplierId: null,
    source: 'backend',
    // Authoritative selling price (NGN). Never supplier cost.
    catalogPriceKobo: Number.isSafeInteger(raw.catalogPriceKobo) ? raw.catalogPriceKobo : null,
    catalogAvailability: availabilityStatus
      ? { status: availabilityStatus, lastCheckedAt: checkedAt }
      : null,
    // Mirror the static catalogue pricing/availability shapes so every existing
    // consumer (cards, grids, detail page, currency selector) keeps working.
    samplePrice: naira != null ? { amount: naira, currency: 'NGN' } : undefined,
    pricing: naira != null
      ? {
          baseCurrency: 'NGN',
          basePriceNgn: naira,
          variantPricesNgn: {},
          status: 'verified',
          lastConfirmedAt: checkedAt,
        }
      : undefined,
    inventory: availabilityStatus
      ? {
          status: availabilityStatus,
          quantity: availabilityStatus === 'in-stock' ? 1 : 0,
          source: 'jojo-hub-backend',
          lastCheckedAt: checkedAt,
        }
      : undefined,
  }
}

async function publicFetch(path) {
  if (typeof fetch !== 'function') {
    const error = new Error('Fetch is not available in this environment.')
    error.code = 'CATALOG_FETCH_UNAVAILABLE'
    throw error
  }
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  })
  const text = await response.text()
  let parsed
  try {
    parsed = text.length > 0 ? JSON.parse(text) : {}
  } catch {
    parsed = { error: { code: 'INVALID_RESPONSE', message: 'Invalid response from server.' } }
  }
  if (!response.ok) {
    const error = new Error(parsed.error?.message || 'Catalogue request failed.')
    error.code = parsed.error?.code || 'REQUEST_FAILED'
    error.status = response.status
    throw error
  }
  return parsed
}

export async function fetchCatalogProducts({ page = 1, limit = DEFAULT_LIMIT } = {}) {
  const safeLimit = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, MAX_LIMIT) : DEFAULT_LIMIT
  const safePage = Number.isSafeInteger(page) && page > 0 ? page : 1
  const params = new URLSearchParams({ page: String(safePage), limit: String(safeLimit) })
  const result = await publicFetch(`/api/catalog/products?${params.toString()}`)
  const items = Array.isArray(result?.data)
    ? result.data
    : Array.isArray(result?.products)
      ? result.products
      : []
  return items.map(adaptBackendProduct).filter(Boolean)
}

export async function fetchCatalogCategories() {
  const result = await publicFetch('/api/catalog/categories')
  return Array.isArray(result?.data) ? result.data : []
}