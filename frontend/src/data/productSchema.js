export const PRODUCT_STATUSES = ['draft', 'published', 'archived']
export const STOCK_TRACKING_MODES = ['untracked', 'tracked']

const MAX_IMAGES = 12
const MAX_VARIANTS = 100
const MAX_PRODUCT_TEXT = 5000

export function parseNgnKobo(value) {
  const text = String(value ?? '').trim()
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null
  const [naira, fraction = ''] = text.split('.')
  const kobo = Number(naira) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(kobo) && kobo > 0 ? kobo : null
}

function validPriceKobo(value, allowEmpty = false) {
  return (allowEmpty && (value === null || value === undefined)) ||
    (Number.isSafeInteger(value) && value > 0)
}

function validTimestamp(value) {
  return value instanceof Date ||
    (typeof value === 'string' && Number.isFinite(Date.parse(value))) ||
    typeof value?.toDate === 'function'
}

function validImage(image) {
  if (!image || typeof image !== 'object') return false
  const safeUrl = typeof image.url === 'string' &&
    (image.url.startsWith('/') || /^https:\/\//i.test(image.url))
  return safeUrl && typeof image.altText === 'string' &&
    image.altText.trim().length > 0 && image.altText.length <= 250
}

function validVariant(variant) {
  return Boolean(variant) &&
    typeof variant.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(variant.id) &&
    typeof variant.name === 'string' && variant.name.trim().length > 0 &&
    variant.name.length <= 100 &&
    validPriceKobo(variant.priceOverrideKobo, true) &&
    (variant.priceOverrideKobo == null ||
      (variant.priceVerification?.status === 'verified' &&
        (variant.priceVerification.verifiedAt instanceof Date ||
          (typeof variant.priceVerification.verifiedAt === 'string' && Number.isFinite(Date.parse(variant.priceVerification.verifiedAt))) ||
          typeof variant.priceVerification.verifiedAt?.toDate === 'function'))) &&
    (variant.sku == null || (typeof variant.sku === 'string' && variant.sku.length <= 100)) &&
    STOCK_TRACKING_MODES.includes(variant.stockTrackingMode) &&
    (variant.stockQuantity == null || (Number.isSafeInteger(variant.stockQuantity) && variant.stockQuantity >= 0)) &&
    (variant.status === 'active' || variant.status === 'inactive')
}

export function validateProduct(product, { forPublication = false } = {}) {
  const errors = {}
  if (!product || typeof product !== 'object') return { valid: false, errors: { product: 'Product data is required.' } }

  if (typeof product.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(product.id)) errors.id = 'Use a stable product ID (letters, numbers, hyphens or underscores).'
  if (typeof product.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug)) errors.slug = 'Use a lowercase URL slug with hyphens.'
  if (typeof product.name !== 'string' || !product.name.trim() || product.name.length > 200) errors.name = 'Product name is required and must be 200 characters or fewer.'
  if (typeof product.description !== 'string' || !product.description.trim() || product.description.length > MAX_PRODUCT_TEXT) errors.description = `Description is required and must be ${MAX_PRODUCT_TEXT} characters or fewer.`
  if (typeof product.category !== 'string' || !product.category.trim() || product.category.length > 100) errors.category = 'A category is required.'
  if (product.subcategory != null && (typeof product.subcategory !== 'string' || product.subcategory.length > 100)) errors.subcategory = 'Subcategory must be 100 characters or fewer.'
  if (!Array.isArray(product.images) || product.images.length > MAX_IMAGES || product.images.some((image) => !validImage(image))) errors.images = `Add up to ${MAX_IMAGES} images with safe URLs and alt text.`
  if (!PRODUCT_STATUSES.includes(product.status)) errors.status = 'Choose draft, published or archived.'
  if (product.baseCurrency !== 'NGN') errors.baseCurrency = 'The catalog base currency must be NGN.'
  if (!validPriceKobo(product.priceKobo)) errors.priceKobo = 'Enter a verified price greater than zero as integer kobo.'
  if (!['verified', 'unverified'].includes(product.priceVerification?.status)) errors.priceVerification = 'Price verification status is required.'
  if (product.priceVerification?.status === 'verified' && !validTimestamp(product.priceVerification.verifiedAt)) errors.priceVerification = 'Verified prices need a verification timestamp.'
  if (!product.availability || !['verified', 'unverified'].includes(product.availability.status)) errors.availability = 'Availability status is required.'
  if (product.availability?.status === 'verified' && !validTimestamp(product.availability.verifiedAt)) errors.availability = 'Verified availability needs a verification timestamp.'
  if (!product.inventory || !STOCK_TRACKING_MODES.includes(product.inventory.trackingMode)) errors.inventory = 'Choose tracked or untracked stock.'
  else if (product.inventory.trackingMode === 'tracked' && (!Number.isSafeInteger(product.inventory.quantity) || product.inventory.quantity < 0)) errors.inventory = 'Tracked stock needs a non-negative whole quantity.'
  if (!validTimestamp(product.createdAt) || !validTimestamp(product.updatedAt)) errors.timestamps = 'Creation and update timestamps are required.'
  if (typeof product.createdBy !== 'string' || !product.createdBy || typeof product.updatedBy !== 'string' || !product.updatedBy) errors.administrator = 'Administrator IDs are required for catalog audit history.'
  if (!Array.isArray(product.variants) || product.variants.length > MAX_VARIANTS || product.variants.some((variant) => !validVariant(variant))) errors.variants = `Variants must be valid and no more than ${MAX_VARIANTS}.`
  else if (new Set(product.variants.map((variant) => variant.id)).size !== product.variants.length) errors.variants = 'Variant IDs must be unique within the product.'

  if (forPublication) {
    if (product.status !== 'published') errors.status = 'Only published products can pass publication validation.'
    if (product.priceVerification?.status !== 'verified' || !validPriceKobo(product.priceKobo)) errors.priceKobo = 'A verified NGN price is required before publishing.'
    if (product.availability?.status !== 'verified') errors.availability = 'Availability must be verified before publishing.'
    if (!Array.isArray(product.images) || product.images.length === 0 || product.images.some((image) => !validImage(image))) errors.images = 'A published product needs at least one image with alt text.'
    if (Array.isArray(product.variants) && product.variants.some((variant) => variant.status === 'active' && !validPriceKobo(variant.priceOverrideKobo, true))) errors.variants = 'Active variants need a valid verified price override or a base price.'
  }

  return { valid: Object.keys(errors).length === 0, errors }
}

export function isPurchasableProduct(product) {
  return Boolean(product && product.status === 'published' &&
    validateProduct(product, { forPublication: true }).valid &&
    (!product.inventory || product.inventory.trackingMode !== 'tracked' || product.inventory.quantity > 0))
}

export function makeDraftProduct({ id, adminId, now = new Date() }) {
  return {
    id,
    slug: '',
    name: '',
    description: '',
    category: '',
    subcategory: '',
    images: [],
    status: 'draft',
    baseCurrency: 'NGN',
    priceKobo: null,
    priceVerification: { status: 'unverified', verifiedAt: null },
    variants: [],
    sku: '',
    inventory: { trackingMode: 'untracked', quantity: null },
    availability: { status: 'unverified', verifiedAt: null },
    createdAt: now,
    updatedAt: now,
    createdBy: adminId,
    updatedBy: adminId,
  }
}
