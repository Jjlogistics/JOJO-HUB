export const PRODUCT_STATUSES = ['draft', 'published', 'archived']
export const STOCK_TRACKING_MODES = ['untracked', 'tracked']

const MAX_IMAGES = 12
const MAX_VARIANTS = 100
const MAX_PRODUCT_TEXT = 5000
const SPECIAL_DELIVERY_TYPES = new Set([
  'fresh-flowers',
  'pizza-drink',
  'dinner-box',
  'cake',
])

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
  if (value instanceof Date) return Number.isFinite(value.getTime())
  if (typeof value === 'string') return Number.isFinite(Date.parse(value))
  if (typeof value?.toDate === 'function') {
    try { return value.toDate() instanceof Date && Number.isFinite(value.toDate().getTime()) } catch { return false }
  }
  return false
}

function validImage(image) {
  if (!image || typeof image !== 'object') return false
  const safeUrl = typeof image.url === 'string' &&
    (/^\/(?:products|special-delivery)\/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp|svg)$/i.test(image.url) ||
      /^https:\/\/[^\s]+$/i.test(image.url))
  return safeUrl && typeof image.altText === 'string' &&
    image.altText.trim().length > 0 && image.altText.length <= 250
}

function validVariantOption(option) {
  if (!option || typeof option !== 'object' ||
    typeof option.id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(option.id) ||
    typeof option.label !== 'string' || !option.label.trim() || option.label.length > 100 ||
    !['active', 'inactive'].includes(option.status) ||
    !STOCK_TRACKING_MODES.includes(option.stockTrackingMode)) {
    return false
  }

  if (
    (option.stockTrackingMode === 'tracked' &&
      (!Number.isSafeInteger(option.stockQuantity) || option.stockQuantity < 0)) ||
    (option.stockTrackingMode === 'untracked' && option.stockQuantity != null)
  ) {
    return false
  }

  return validPriceKobo(option.priceOverrideKobo, true) &&
    (option.priceOverrideKobo == null ||
      (option.priceVerification?.status === 'verified' &&
        option.priceVerification.verificationMethod === 'admin-attestation-v1' &&
        typeof option.priceVerification.sourceRef === 'string' && option.priceVerification.sourceRef.trim() &&
        typeof option.priceVerification.verifiedBy === 'string' && option.priceVerification.verifiedBy &&
        validTimestamp(option.priceVerification.verifiedAt))) &&
    (option.sku == null || (typeof option.sku === 'string' && option.sku.length <= 100))
}

function validVariant(variant) {
  return Boolean(variant) &&
    typeof variant.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(variant.id) &&
    typeof variant.name === 'string' && variant.name.trim().length > 0 &&
    variant.name.length <= 100 &&
    (variant.required === undefined || typeof variant.required === 'boolean') &&
    (variant.status === 'active' || variant.status === 'inactive') &&
    Array.isArray(variant.options) &&
    variant.options.length > 0 &&
    variant.options.length <= 100 &&
    variant.options.every(validVariantOption) &&
    new Set(variant.options.map((option) => option.id)).size === variant.options.length &&
    new Set(variant.options.map((option) => option.label.trim().toLocaleLowerCase('en'))).size === variant.options.length
}

export function validateProduct(product, { forPublication = false } = {}) {
  const errors = {}
  if (!product || typeof product !== 'object') return { valid: false, errors: { product: 'Product data is required.' } }

  if (typeof product.id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(product.id)) errors.id = 'Use a stable product ID (letters, numbers, hyphens or underscores).'
  const needsPublicationData = forPublication || product.status === 'published'
  if (typeof product.name !== 'string' || (needsPublicationData && !product.name.trim()) || product.name.length > 200) errors.name = 'Product name is required and must be 200 characters or fewer.'
  if (typeof product.description !== 'string' || (needsPublicationData && !product.description.trim()) || product.description.length > MAX_PRODUCT_TEXT) errors.description = `Description is required and must be ${MAX_PRODUCT_TEXT} characters or fewer.`
  if (typeof product.category !== 'string' || (needsPublicationData && !product.category.trim()) || product.category.length > 100) errors.category = 'A category is required.'
  if (typeof product.slug !== 'string' || (needsPublicationData && !product.slug) ||
    (product.slug !== '' && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug))) errors.slug = 'Use a lowercase URL slug with hyphens.'
  if (product.subcategory != null && (typeof product.subcategory !== 'string' || product.subcategory.length > 100)) errors.subcategory = 'Subcategory must be 100 characters or fewer.'
  if (!Array.isArray(product.images) || product.images.length > MAX_IMAGES || product.images.some((image) => !validImage(image))) errors.images = `Add up to ${MAX_IMAGES} images with safe URLs and alt text.`
  if (!PRODUCT_STATUSES.includes(product.status)) errors.status = 'Choose draft, published or archived.'
  if (product.baseCurrency !== 'NGN') errors.baseCurrency = 'The catalog base currency must be NGN.'
  if (product.specialDeliveryType != null && !SPECIAL_DELIVERY_TYPES.has(product.specialDeliveryType)) {
    errors.specialDeliveryType = 'Choose a supported special-delivery type.'
  }
  if (!validPriceKobo(product.priceKobo, !needsPublicationData)) errors.priceKobo = 'Enter a verified price greater than zero as integer kobo.'
  if (!['verified', 'unverified'].includes(product.priceVerification?.status)) errors.priceVerification = 'Price verification status is required.'
  if (product.priceVerification?.status === 'verified' && (
    product.priceVerification.verificationMethod !== 'admin-attestation-v1' ||
    typeof product.priceVerification.sourceRef !== 'string' || !product.priceVerification.sourceRef.trim() ||
    typeof product.priceVerification.verifiedBy !== 'string' || !product.priceVerification.verifiedBy ||
    !validTimestamp(product.priceVerification.verifiedAt)
  )) errors.priceVerification = 'Verified prices need reviewed source evidence and an administrator attestation.'
  if (product.priceVerification?.status === 'unverified' && product.priceKobo != null) errors.priceVerification = 'Unverified prices cannot have a customer-facing price.'
  if (!product.availability || !['verified', 'unverified'].includes(product.availability.status)) errors.availability = 'Availability status is required.'
  if (product.availability?.status === 'verified' && (
    product.availability.verificationMethod !== 'admin-attestation-v1' ||
    typeof product.availability.sourceRef !== 'string' || !product.availability.sourceRef.trim() ||
    typeof product.availability.verifiedBy !== 'string' || !product.availability.verifiedBy ||
    !validTimestamp(product.availability.verifiedAt)
  )) errors.availability = 'Verified availability needs reviewed source evidence and an administrator attestation.'
  if (!product.inventory || !STOCK_TRACKING_MODES.includes(product.inventory.trackingMode)) errors.inventory = 'Choose tracked or untracked stock.'
  else if (product.inventory.trackingMode === 'tracked' && (!Number.isSafeInteger(product.inventory.quantity) || product.inventory.quantity < 0)) errors.inventory = 'Tracked stock needs a non-negative whole quantity.'
  if (!validTimestamp(product.createdAt) || !validTimestamp(product.updatedAt)) errors.timestamps = 'Creation and update timestamps are required.'
  if (typeof product.createdBy !== 'string' || !product.createdBy || typeof product.updatedBy !== 'string' || !product.updatedBy) errors.administrator = 'Administrator IDs are required for catalog audit history.'
  if (!Number.isSafeInteger(product.revision) || product.revision < 1) errors.revision = 'A positive catalog revision is required.'
  if (!Array.isArray(product.variants) || product.variants.length > MAX_VARIANTS || product.variants.some((variant) => !validVariant(variant))) errors.variants = `Variants must be valid and no more than ${MAX_VARIANTS}.`
  else if (new Set(product.variants.map((variant) => variant.id)).size !== product.variants.length) errors.variants = 'Variant IDs must be unique within the product.'

  if (needsPublicationData) {
    if (product.status !== 'published') errors.status = 'Only published products can pass publication validation.'
    if (product.priceVerification?.status !== 'verified' || !validPriceKobo(product.priceKobo)) errors.priceKobo = 'A verified NGN price is required before publishing.'
    if (product.availability?.status !== 'verified') errors.availability = 'Availability must be verified before publishing.'
    if (!Array.isArray(product.images) || product.images.length === 0 || product.images.some((image) => !validImage(image))) errors.images = 'A published product needs at least one image with alt text.'
    if (Array.isArray(product.variants) && product.variants.some((variant) =>
      variant.status === 'active' &&
      variant.options.some((option) => option.status === 'active' &&
        option.priceOverrideKobo != null && option.priceVerification?.status !== 'verified'),
    )) errors.variants = 'Active variant option prices must be verified.'
  }

  return { valid: Object.keys(errors).length === 0, errors }
}

export function isPurchasableProduct(product) {
  return Boolean(product && product.status === 'published' &&
    validateProduct(product, { forPublication: true }).valid &&
    product.inventory?.trackingMode === 'tracked' && product.inventory.quantity > 0)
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
    priceVerification: { status: 'unverified', sourceRef: null, verificationMethod: null, verifiedBy: null, verifiedAt: null },
    variants: [],
    specialDeliveryType: null,
    sku: '',
    inventory: { trackingMode: 'untracked', quantity: null },
    availability: { status: 'unverified', sourceRef: null, verificationMethod: null, verifiedBy: null, verifiedAt: null },
    createdAt: now,
    updatedAt: now,
    createdBy: adminId,
    updatedBy: adminId,
    revision: 1,
  }
}
