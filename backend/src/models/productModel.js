import { withTimestamps } from './common.js'

export const COLLECTION = 'products'

export const PRODUCT_STATUSES = ['draft', 'published', 'archived']
export const STOCK_TRACKING_MODES = ['tracked', 'untracked']
export const SPECIAL_DELIVERY_TYPES = [
  'fresh-flowers',
  'pizza-drink',
  'dinner-box',
  'cake',
]
export const VERIFICATION_STATUSES = ['unverified', 'verified', 'rejected']

const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const SKU_MAX_LENGTH = 100
const MAX_IMAGES = 12
const MAX_VARIANTS = 100
const MAX_OPTIONS = 100
const LOCAL_IMAGE_PATTERN = /^\/(?:products|special-delivery)\/[A-Za-z0-9_-]+\.(?:png|jpe?g|webp|svg)$/i

const SUPPORTED_TOP_LEVEL_FIELDS = new Set([
  '_id',
  'id',
  'firebaseProductId',
  'name',
  'slug',
  'sku',
  'shortDescription',
  'description',
  'categoryId',
  'category',
  'categorySlug',
  'subcategoryId',
  'subcategory',
  'subcategorySlug',
  'tags',
  'baseCurrency',
  'priceKobo',
  'priceVerification',
  'images',
  'variants',
  'inventory',
  'availability',
  'specialDeliveryType',
  'seo',
  'status',
  'createdBy',
  'updatedBy',
  'revision',
  'createdAt',
  'updatedAt',
  'publishedAt',
  'archivedAt',
  'supplier',
  'supplierName',
  'supplierDescription',
  'supplierProductId',
  'supplierProductName',
  'supplierCurrency',
  'supplierPrice',
  'supplierStock',
  'supplierStockStatus',
  'supplierShippingInfo',
  'supplierLastCheckedAt',
  'supplierImages',
  'supplierVariants',
  'supplierCategory',
  'supplierBrand',
  'supplierSourceUrl',
  'supplierUrl',
  'importStatus',
  'importSource',
  'verificationStatus',
  'verifiedAt',
  'verifiedBy',
  'supplierId',
  'costPriceKobo',
  'supplierSku',
  'supplierUrl',
  'inspectionNotes',
  'rejectionReason',
])

const SUPPORTED_SUPPLIER_FIELDS = new Set([
  'supplierProductId',
  'supplierProductName',
  'supplierName',
  'supplierDescription',
  'supplierCurrency',
  'supplierPrice',
  'supplierStock',
  'supplierStockStatus',
  'supplierShippingInfo',
  'supplierLastCheckedAt',
  'supplierImages',
  'supplierVariants',
  'supplierCategory',
  'supplierBrand',
  'supplierSourceUrl',
  'supplierUrl',
  'importStatus',
  'importSource',
])

function isValidDate(value) {
  if (value instanceof Date) return Number.isFinite(value.getTime())
  if (typeof value === 'string') return value.trim().length > 0 && Number.isFinite(Date.parse(value))
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  if (typeof value.toDate === 'function') {
    try {
      const date = value.toDate()
      return date instanceof Date && Number.isFinite(date.getTime())
    } catch {
      return false
    }
  }
  if (typeof value.toMillis === 'function') {
    try {
      const millis = value.toMillis()
      return Number.isSafeInteger(millis) && Number.isFinite(new Date(millis).getTime())
    } catch {
      return false
    }
  }
  const timestampFields = Object.keys(value)
  if (timestampFields.some((field) => !['seconds', 'nanoseconds', '_seconds', '_nanoseconds'].includes(field))) {
    return false
  }
  const seconds = value.seconds ?? value._seconds
  const nanoseconds = value.nanoseconds ?? value._nanoseconds ?? 0
  return Number.isSafeInteger(seconds) &&
    Number.isSafeInteger(nanoseconds) &&
    nanoseconds >= 0 &&
    nanoseconds < 1000000000 &&
    Number.isFinite(new Date(seconds * 1000 + Math.floor(nanoseconds / 1000000)).getTime())
}

function isText(value, maxLength, { allowNull = false, required = false } = {}) {
  if (allowNull && value == null) return true
  return typeof value === 'string' &&
    (value.trim().length > 0 || !required) &&
    value.length <= maxLength
}

function isSafeKobo(value) {
  return Number.isSafeInteger(value) && value > 0
}

function isValidEvidenceRef(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 500) return false
  const trimmed = value.trim()
  if (!trimmed || trimmed.length === 0) return false
  return /^(https:\/\/\S+|[A-Za-z0-9][A-Za-z0-9._:/#?=&%-]{2,499})$/.test(trimmed)
}

function isVerification(value) {
  if (!value || typeof value !== 'object') return false
  if (!['verified', 'unverified'].includes(value.status)) return false
  if (value.status === 'unverified') {
    return value.sourceRef == null &&
      value.verificationMethod == null &&
      value.verifiedBy == null &&
      value.verifiedAt == null
  }
  return typeof value.sourceRef === 'string' &&
    isValidEvidenceRef(value.sourceRef) &&
    value.verificationMethod === 'admin-attestation-v1' &&
    typeof value.verifiedBy === 'string' && value.verifiedBy.trim().length > 0 &&
    isValidDate(value.verifiedAt)
}

function isCredentialLikeField(field) {
  return /(?:credential|credentials|password|passcode|secret|api[_-]?key|app[_-]?secret|access[_-]?token|auth[_-]?token|private[_-]?key|authorization)/i.test(field)
}

function findCredentialLikeFields(value, path, errors, visited = new WeakSet()) {
  if (!value || typeof value !== 'object') return
  if (visited.has(value)) return
  visited.add(value)
  for (const [key, nested] of Object.entries(value)) {
    if (isCredentialLikeField(key)) {
      errors.push(`credential-like field at ${path}.${key}`)
    }
    if (nested && typeof nested === 'object') {
      findCredentialLikeFields(nested, `${path}.${key}`, errors, visited)
    }
  }
}

function validateSupplierImageList(images, path, errors) {
  if (!Array.isArray(images) || images.length > MAX_IMAGES) {
    errors.push(`${path} must be a list of no more than ${MAX_IMAGES} entries`)
    return
  }
  for (const [index, image] of images.entries()) {
    if (!image || typeof image !== 'object' || Array.isArray(image)) {
      errors.push(`${path}[${index}] must be an object`)
      continue
    }
    const unsupported = Object.keys(image).filter((field) => !['url', 'altText'].includes(field))
    const credentialFields = Object.keys(image).filter(isCredentialLikeField)
    if (unsupported.length > 0) {
      errors.push(`unsupported field in ${path}[${index}]: ${unsupported.sort().join(', ')}`)
    }
    if (credentialFields.length > 0) {
      errors.push(`credential-like field in ${path}[${index}]: ${credentialFields.sort().join(', ')}`)
    }
    if (typeof image.url !== 'string' || !/^https:\/\/[^\s]+$/i.test(image.url)) {
      errors.push(`${path}[${index}].url must be an HTTPS URL`)
    }
    if (!isText(image.altText, 250, { required: true })) {
      errors.push(`${path}[${index}].altText is invalid`)
    }
  }
}

function validateSupplierVariantList(variants, path, errors) {
  if (!Array.isArray(variants) || variants.length > MAX_VARIANTS) {
    errors.push(`${path} must be a list of no more than ${MAX_VARIANTS} entries`)
    return
  }
  const supported = new Set([
    'supplierVariantId',
    'supplierSku',
    'supplierPrice',
    'supplierCurrency',
    'supplierStock',
    'supplierStatus',
  ])
  for (const [index, variant] of variants.entries()) {
    if (!variant || typeof variant !== 'object' || Array.isArray(variant)) {
      errors.push(`${path}[${index}] must be an object`)
      continue
    }
    const unsupported = Object.keys(variant).filter((field) => !supported.has(field))
    const credentialFields = Object.keys(variant).filter(isCredentialLikeField)
    if (unsupported.length > 0) {
      errors.push(`unsupported field in ${path}[${index}]: ${unsupported.sort().join(', ')}`)
    }
    if (credentialFields.length > 0) {
      errors.push(`credential-like field in ${path}[${index}]: ${credentialFields.sort().join(', ')}`)
    }
    if (variant.supplierVariantId !== undefined && variant.supplierVariantId !== null &&
      (!isText(variant.supplierVariantId, 128) || variant.supplierVariantId.length === 0)) {
      errors.push(`${path}[${index}].supplierVariantId is invalid`)
    }
    if (variant.supplierSku !== undefined && variant.supplierSku !== null &&
      !isText(variant.supplierSku, SKU_MAX_LENGTH)) {
      errors.push(`${path}[${index}].supplierSku is invalid`)
    }
    if (variant.supplierPrice !== undefined && variant.supplierPrice !== null &&
      (typeof variant.supplierPrice !== 'number' || !Number.isFinite(variant.supplierPrice) || variant.supplierPrice < 0)) {
      errors.push(`${path}[${index}].supplierPrice is invalid`)
    }
    if (variant.supplierCurrency !== undefined && variant.supplierCurrency !== null &&
      !isText(variant.supplierCurrency, 10)) {
      errors.push(`${path}[${index}].supplierCurrency is invalid`)
    }
    if (variant.supplierStock !== undefined && variant.supplierStock !== null &&
      (!Number.isSafeInteger(variant.supplierStock) || variant.supplierStock < 0)) {
      errors.push(`${path}[${index}].supplierStock is invalid`)
    }
    if (variant.supplierStatus !== undefined && variant.supplierStatus !== null &&
      !['active', 'inactive'].includes(variant.supplierStatus)) {
      errors.push(`${path}[${index}].supplierStatus is invalid`)
    }
  }
}

function validateSupplier(supplier, errors) {
  if (supplier === undefined) return
  if (!supplier || typeof supplier !== 'object' || Array.isArray(supplier)) {
    errors.push('supplier must be an object')
    return
  }
  const unsupportedFields = Object.keys(supplier).filter((field) => !SUPPORTED_SUPPLIER_FIELDS.has(field))
  const credentialFields = Object.keys(supplier).filter(isCredentialLikeField)
  findCredentialLikeFields(supplier, 'supplier', errors)
  if (unsupportedFields.length > 0) {
    errors.push(`unsupported supplier field: ${unsupportedFields.sort().join(', ')}`)
  }
  if (credentialFields.length > 0) {
    errors.push(`credential-like supplier field: ${credentialFields.sort().join(', ')}`)
  }

  for (const field of ['supplierProductId', 'supplierProductName', 'supplierName']) {
    if (supplier[field] !== undefined && supplier[field] !== null &&
      (!isText(supplier[field], field === 'supplierProductId' ? 128 : 200) || supplier[field].length === 0)) {
      errors.push(`supplier.${field} is invalid`)
    }
  }
  if (supplier.supplierDescription !== undefined && supplier.supplierDescription !== null &&
    !isText(supplier.supplierDescription, 5000)) {
    errors.push('supplier.supplierDescription is invalid')
  }
  if (supplier.supplierPrice !== undefined && supplier.supplierPrice !== null &&
    (typeof supplier.supplierPrice !== 'number' || !Number.isFinite(supplier.supplierPrice) || supplier.supplierPrice < 0)) {
    errors.push('supplier.supplierPrice is invalid')
  }
  if (supplier.supplierCurrency !== undefined && supplier.supplierCurrency !== null &&
    !isText(supplier.supplierCurrency, 10)) {
    errors.push('supplier.supplierCurrency is invalid')
  }
  if (supplier.supplierStock !== undefined && supplier.supplierStock !== null &&
    (!Number.isSafeInteger(supplier.supplierStock) || supplier.supplierStock < 0)) {
    errors.push('supplier.supplierStock is invalid')
  }
  if (supplier.supplierStockStatus !== undefined && supplier.supplierStockStatus !== null &&
    !isText(supplier.supplierStockStatus, 100)) {
    errors.push('supplier.supplierStockStatus is invalid')
  }
  if (supplier.supplierShippingInfo !== undefined && supplier.supplierShippingInfo !== null &&
    !isText(supplier.supplierShippingInfo, 500)) {
    errors.push('supplier.supplierShippingInfo is invalid')
  }
  if (supplier.supplierLastCheckedAt !== undefined && supplier.supplierLastCheckedAt !== null &&
    !isValidDate(supplier.supplierLastCheckedAt)) {
    errors.push('supplier.supplierLastCheckedAt must be a valid Date or Firebase timestamp')
  }
  if (supplier.supplierImages !== undefined) {
    validateSupplierImageList(supplier.supplierImages, 'supplier.supplierImages', errors)
  }
  if (supplier.supplierVariants !== undefined) {
    validateSupplierVariantList(supplier.supplierVariants, 'supplier.supplierVariants', errors)
  }
  if (supplier.supplierCategory !== undefined && supplier.supplierCategory !== null &&
    !isText(supplier.supplierCategory, 100)) {
    errors.push('supplier.supplierCategory is invalid')
  }
  if (supplier.supplierBrand !== undefined && supplier.supplierBrand !== null &&
    !isText(supplier.supplierBrand, 200)) {
    errors.push('supplier.supplierBrand is invalid')
  }
  for (const field of ['supplierSourceUrl', 'supplierUrl']) {
    if (supplier[field] !== undefined && supplier[field] !== null &&
      (typeof supplier[field] !== 'string' || !/^https:\/\/[^\s]+$/i.test(supplier[field]))) {
      errors.push(`supplier.${field} must be an HTTPS URL`)
    }
  }
  if (supplier.importStatus !== undefined && supplier.importStatus !== null &&
    !isText(supplier.importStatus, 50)) {
    errors.push('supplier.importStatus is invalid')
  }
  if (supplier.importSource !== undefined && supplier.importSource !== null &&
    !isText(supplier.importSource, 100)) {
    errors.push('supplier.importSource is invalid')
  }
}

function normalizeImages(images) {
  if (!Array.isArray(images)) return []
  const enriched = images.some((image) =>
    image && typeof image === 'object' &&
    (Object.hasOwn(image, 'order') || Object.hasOwn(image, 'primary')))
  const normalized = images.map((image, index) => ({
    url: image?.url,
    altText: image?.altText,
    order: Number.isSafeInteger(image?.order) && image.order >= 0 ? image.order : index,
    primary: typeof image?.primary === 'boolean' ? image.primary : false,
  }))
  if (!enriched) return normalized.map((image, index) => ({ ...image, primary: index === 0 }))
  if (!normalized.some((image) => image.primary)) {
    normalized.sort((a, b) => a.order - b.order)[0].primary = true
  }
  return normalized.sort((a, b) => a.order - b.order)
}

function validateImages(images, errors) {
  if (images === undefined) return
  if (!Array.isArray(images) || images.length > MAX_IMAGES) {
    errors.push(`images must be a list of no more than ${MAX_IMAGES} entries`)
    return
  }

  const enriched = images.some((image) =>
    image && typeof image === 'object' &&
    (Object.hasOwn(image, 'order') || Object.hasOwn(image, 'primary')))
  let primaryCount = 0
  const orders = new Set()
  for (const [index, image] of images.entries()) {
    if (!image || typeof image !== 'object') {
      errors.push('each image must be an object')
      continue
    }
    const unsupported = Object.keys(image).filter((field) =>
      !['url', 'altText', 'order', 'primary'].includes(field))
    if (unsupported.length > 0) {
      errors.push(`unsupported image field: ${unsupported.sort().join(', ')}`)
    }
    const validUrl = typeof image.url === 'string' &&
      (LOCAL_IMAGE_PATTERN.test(image.url) || /^https:\/\/[^\s]+$/i.test(image.url))
    if (!validUrl) errors.push('image.url must be a safe local asset path or HTTPS URL')
    if (!isText(image.altText, 250, { required: true })) {
      errors.push('image.altText is required and must be at most 250 characters')
    }
    if (image.order !== undefined && (!Number.isSafeInteger(image.order) || image.order < 0)) {
      errors.push('image.order must be a non-negative integer')
    } else if (image.order !== undefined && orders.has(image.order)) {
      errors.push('image.order values must be unique')
    } else if (image.order !== undefined) {
      orders.add(image.order)
    }
    if (image.primary !== undefined && typeof image.primary !== 'boolean') {
      errors.push('image.primary must be a boolean')
    } else if (image.primary === true) {
      primaryCount += 1
    }
    if (enriched && !Object.hasOwn(image, 'order') && !Object.hasOwn(image, 'primary')) {
      continue
    }
  }
  if (images.length > 0 && enriched && primaryCount === 0 &&
    !images.some((image) => image && Object.hasOwn(image, 'primary'))) {
    primaryCount = 0
  }
  if (images.length > 0 && enriched && primaryCount !== 1 &&
    images.every((image) => image && !Object.hasOwn(image, 'primary'))) {
    primaryCount = 1
  } else if (images.length > 0 && enriched && primaryCount !== 1) {
    errors.push('exactly one product image must be primary')
  }
}

function validateVariants(variants, errors) {
  if (variants === undefined) return
  if (!Array.isArray(variants) || variants.length > MAX_VARIANTS) {
    errors.push(`variants must be a list of no more than ${MAX_VARIANTS} entries`)
    return
  }

  const variantIds = new Set()
  for (const variant of variants) {
    if (!variant || typeof variant !== 'object') {
      errors.push('each variant must be an object')
      continue
    }
    if (typeof variant.id !== 'string' || !ID_PATTERN.test(variant.id)) {
      errors.push('variant.id is invalid')
    } else if (variantIds.has(variant.id)) {
      errors.push('variant IDs must be unique within a product')
    } else {
      variantIds.add(variant.id)
    }
    if (!isText(variant.name, 100, { required: true })) {
      errors.push('variant.name is required and must be at most 100 characters')
    }
    if (typeof variant.required !== 'boolean') errors.push('variant.required must be a boolean')
    if (!['active', 'inactive'].includes(variant.status)) {
      errors.push('variant.status must be active or inactive')
    }
    if (!Array.isArray(variant.options) || variant.options.length === 0 || variant.options.length > MAX_OPTIONS) {
      errors.push(`variant.options must contain between 1 and ${MAX_OPTIONS} entries`)
      continue
    }

    const optionIds = new Set()
    const optionLabels = new Set()
    for (const option of variant.options) {
      if (!option || typeof option !== 'object') {
        errors.push('each variant option must be an object')
        continue
      }
      if (typeof option.id !== 'string' || !ID_PATTERN.test(option.id)) {
        errors.push('variant option id is invalid')
      } else if (optionIds.has(option.id)) {
        errors.push('variant option IDs must be unique within a variant')
      } else {
        optionIds.add(option.id)
      }
      if (!isText(option.label, 100, { required: true })) {
        errors.push('variant option label is required and must be at most 100 characters')
      } else {
        const normalizedLabel = option.label.trim().toLocaleLowerCase('en')
        if (optionLabels.has(normalizedLabel)) {
          errors.push('variant option labels must be unique within a variant')
        } else {
          optionLabels.add(normalizedLabel)
        }
      }
      if (option.sku !== undefined && option.sku !== null &&
        (!isText(option.sku, SKU_MAX_LENGTH) || option.sku.length === 0)) {
        errors.push(`variant option SKU must be at most ${SKU_MAX_LENGTH} characters`)
      }
      if (!['active', 'inactive'].includes(option.status)) {
        errors.push('variant option status must be active or inactive')
      }
      if (!STOCK_TRACKING_MODES.includes(option.stockTrackingMode)) {
        errors.push('variant option stockTrackingMode is invalid')
      } else if (option.stockTrackingMode === 'tracked') {
        if (!Number.isSafeInteger(option.stockQuantity) || option.stockQuantity < 0) {
          errors.push('tracked variant option stockQuantity must be a non-negative integer')
        }
      } else if (option.stockQuantity !== null && option.stockQuantity !== undefined) {
        errors.push('untracked variant option stockQuantity must be null')
      }

      if (option.priceOverrideKobo !== undefined && option.priceOverrideKobo !== null) {
        if (!isSafeKobo(option.priceOverrideKobo)) {
          errors.push('variant option priceOverrideKobo must be a positive integer kobo value')
        } else if (!isVerification(option.priceVerification) ||
          option.priceVerification.status !== 'verified') {
          errors.push('verified variant option priceOverrideKobo requires private verification evidence')
        }
      } else if (option.priceVerification?.status === 'verified') {
        errors.push('variant option price verification requires a price override')
      }
    }
  }
}

export function validate(data = {}) {
  const errors = []

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['product document must be an object'] }
  }
  const status = data.status || 'draft'
  const unsupportedFields = Object.keys(data).filter((field) => !SUPPORTED_TOP_LEVEL_FIELDS.has(field))
  if (unsupportedFields.length > 0) {
    errors.push(`unsupported product field: ${unsupportedFields.sort().join(', ')}`)
  }

  if (!isText(data.name, 200, { required: true })) {
    errors.push('name is required and must be at most 200 characters')
  }
  if (typeof data.slug !== 'string' || !SLUG_PATTERN.test(data.slug) || data.slug.length > 180) {
    errors.push('slug must be lowercase, hyphen-separated, and at most 180 characters')
  }
  if (!PRODUCT_STATUSES.includes(status)) errors.push('status is invalid')
  if (data.firebaseProductId !== undefined && data.firebaseProductId !== null &&
    (typeof data.firebaseProductId !== 'string' || !ID_PATTERN.test(data.firebaseProductId))) {
    errors.push('firebaseProductId is invalid')
  }
  if (data.sku !== undefined && data.sku !== null &&
    (!isText(data.sku, SKU_MAX_LENGTH) || data.sku.length === 0)) {
    errors.push(`sku must be at most ${SKU_MAX_LENGTH} characters`)
  }

  if (data.description !== undefined && data.description !== null &&
    !isText(data.description, 5000)) {
    errors.push('description must be at most 5000 characters')
  }
  if (data.shortDescription !== undefined && data.shortDescription !== null &&
    !isText(data.shortDescription, 500)) {
    errors.push('shortDescription must be at most 500 characters')
  }
  if (data.categoryId !== undefined && data.categoryId !== null &&
    typeof data.categoryId !== 'string' && typeof data.categoryId !== 'object') {
    errors.push('categoryId is invalid')
  }
  if (data.category !== undefined && data.category !== null && !isText(data.category, 100)) {
    errors.push('category must be at most 100 characters')
  }
  if (data.categorySlug !== undefined && data.categorySlug !== null &&
    (typeof data.categorySlug !== 'string' || !SLUG_PATTERN.test(data.categorySlug))) {
    errors.push('categorySlug must be a lowercase hyphen-separated slug')
  }
  if (data.subcategoryId !== undefined && data.subcategoryId !== null &&
    typeof data.subcategoryId !== 'string' && typeof data.subcategoryId !== 'object') {
    errors.push('subcategoryId is invalid')
  }
  if (data.subcategory !== undefined && data.subcategory !== null && !isText(data.subcategory, 100)) {
    errors.push('subcategory must be at most 100 characters')
  }
  if (data.subcategorySlug !== undefined && data.subcategorySlug !== null &&
    (typeof data.subcategorySlug !== 'string' || !SLUG_PATTERN.test(data.subcategorySlug))) {
    errors.push('subcategorySlug must be a lowercase hyphen-separated slug')
  }
  if (data.tags !== undefined) {
    if (!Array.isArray(data.tags) || data.tags.length > 100 ||
      data.tags.some((tag) => !isText(tag, 100, { required: true }))) {
      errors.push('tags must contain no more than 100 non-empty strings of at most 100 characters')
    }
  }

  if (data.baseCurrency !== undefined && data.baseCurrency !== 'NGN') {
    errors.push('baseCurrency must be NGN')
  }
  if (data.priceKobo !== undefined && data.priceKobo !== null && !isSafeKobo(data.priceKobo)) {
    errors.push('priceKobo must be a positive integer kobo value')
  }
  if (data.priceVerification !== undefined && !isVerification(data.priceVerification)) {
    errors.push('priceVerification is invalid')
  } else if (data.priceKobo != null && data.priceVerification?.status !== 'verified') {
    errors.push('customer-facing product prices require verified private price evidence')
  }

  validateImages(data.images, errors)
  validateVariants(data.variants, errors)
  validateSupplier(data.supplier, errors)
  const flatSupplierFields = SUPPORTED_SUPPLIER_FIELDS
  const supplierFlat = Object.fromEntries(
    [...flatSupplierFields].filter((field) => data[field] !== undefined).map((field) => [field, data[field]])
  )
  if (Object.keys(supplierFlat).length > 0) {
    validateSupplier(supplierFlat, errors)
  }

  if (data.inventory !== undefined && data.inventory !== null) {
    if (!data.inventory || typeof data.inventory !== 'object') {
      errors.push('inventory must be an object')
    } else if (!STOCK_TRACKING_MODES.includes(data.inventory.trackingMode)) {
      errors.push('inventory.trackingMode is invalid')
    } else if (data.inventory.trackingMode === 'tracked') {
      if (!Number.isSafeInteger(data.inventory.quantity) || data.inventory.quantity < 0) {
        errors.push('tracked inventory.quantity must be a non-negative integer')
      }
    } else if (data.inventory.quantity !== null && data.inventory.quantity !== undefined) {
      errors.push('untracked inventory.quantity must be null')
    }
  }
  if (data.availability !== undefined && data.availability !== null && !isVerification(data.availability)) {
    errors.push('availability verification is invalid')
  }
  if (data.specialDeliveryType !== undefined && data.specialDeliveryType !== null &&
    !SPECIAL_DELIVERY_TYPES.includes(data.specialDeliveryType)) {
    errors.push('specialDeliveryType is invalid')
  }

  if (data.verificationStatus !== undefined && data.verificationStatus !== null &&
    !VERIFICATION_STATUSES.includes(data.verificationStatus)) {
    errors.push('verificationStatus is invalid')
  }
  if (data.verifiedAt !== undefined && data.verifiedAt !== null && !isValidDate(data.verifiedAt)) {
    errors.push('verifiedAt must be a valid Date or Firebase timestamp')
  }
  if (data.verifiedBy !== undefined && data.verifiedBy !== null && !isText(data.verifiedBy, 128, { required: true })) {
    errors.push('verifiedBy must be a non-empty string')
  }
  if (data.supplierId !== undefined && data.supplierId !== null && !isText(data.supplierId, 128)) {
    errors.push('supplierId is invalid')
  }
  if (data.costPriceKobo !== undefined && data.costPriceKobo !== null &&
    (typeof data.costPriceKobo !== 'number' || !Number.isFinite(data.costPriceKobo) || data.costPriceKobo < 0)) {
    errors.push('costPriceKobo must be a non-negative number')
  }
  if (data.supplierSku !== undefined && data.supplierSku !== null && !isText(data.supplierSku, 128)) {
    errors.push('supplierSku is invalid')
  }
  if (data.supplierUrl !== undefined && data.supplierUrl !== null &&
    (typeof data.supplierUrl !== 'string' || !/^https:\/\/[^\s]+$/i.test(data.supplierUrl))) {
    errors.push('supplierUrl must be an HTTPS URL')
  }
  if (data.inspectionNotes !== undefined && data.inspectionNotes !== null && !isText(data.inspectionNotes, 5000)) {
    errors.push('inspectionNotes is invalid')
  }
  if (data.rejectionReason !== undefined && data.rejectionReason !== null && !isText(data.rejectionReason, 5000)) {
    errors.push('rejectionReason is invalid')
  }

  if (data.seo !== undefined && data.seo !== null) {
    if (!data.seo || typeof data.seo !== 'object') {
      errors.push('seo must be an object')
    } else {
      if (data.seo.title !== undefined && data.seo.title !== null && !isText(data.seo.title, 200)) {
        errors.push('seo.title must be at most 200 characters')
      }
      if (data.seo.description !== undefined && data.seo.description !== null && !isText(data.seo.description, 500)) {
        errors.push('seo.description must be at most 500 characters')
      }
      if (data.seo.canonicalSlug !== undefined && data.seo.canonicalSlug !== null &&
        (typeof data.seo.canonicalSlug !== 'string' || !SLUG_PATTERN.test(data.seo.canonicalSlug))) {
        errors.push('seo.canonicalSlug must be a lowercase hyphen-separated slug')
      }
      if (data.seo.noindex !== undefined && typeof data.seo.noindex !== 'boolean') {
        errors.push('seo.noindex must be a boolean')
      }
    }
  }

  if (data.revision !== undefined &&
    (!Number.isSafeInteger(data.revision) || data.revision < 1)) {
    errors.push('revision must be a positive integer')
  }
  for (const field of ['createdAt', 'updatedAt', 'publishedAt', 'archivedAt']) {
    if (data[field] !== undefined && data[field] !== null && !isValidDate(data[field])) {
      errors.push(`${field} must be a valid Date or Firebase timestamp`)
    }
  }
  for (const field of ['createdBy', 'updatedBy']) {
    if (data[field] !== undefined && data[field] !== null && !isText(data[field], 128, { required: true })) {
      errors.push(`${field} must be a non-empty string`)
    }
  }

  if (status === 'published') {
    if (!isText(data.description, 5000, { required: true })) {
      errors.push('description is required for published products')
    }
    if (!isText(data.categoryId, 128, { required: true }) && typeof data.categoryId !== 'object') {
      errors.push('categoryId is required for published products')
    }
    if (!isText(data.category, 100, { required: true })) {
      errors.push('category is required for published products')
    }
    if (!isSafeKobo(data.priceKobo)) {
      errors.push('published products require a positive integer priceKobo value')
    }
    if (!isVerification(data.priceVerification) || data.priceVerification.status !== 'verified') {
      errors.push('published products require verified private price evidence')
    }
    if (!Array.isArray(data.images) || data.images.length === 0) {
      errors.push('published products require at least one image with alt text')
    }
    if (!data.inventory || data.inventory.trackingMode !== 'tracked' ||
      !Number.isSafeInteger(data.inventory.quantity) || data.inventory.quantity < 0) {
      errors.push('published products require tracked inventory quantity')
    }
    if (!isVerification(data.availability) || data.availability.status !== 'verified') {
      errors.push('published products require verified private availability evidence')
    }
    if (!isText(data.createdBy, 128, { required: true }) ||
      !isText(data.updatedBy, 128, { required: true }) ||
      !Number.isSafeInteger(data.revision) || data.revision < 1) {
      errors.push('published products require complete audit information')
    }
  }

  if (errors.length) return { valid: false, errors }

  const value = {
    ...data,
    status,
    baseCurrency: 'NGN',
    tags: data.tags || [],
    variants: data.variants || [],
    images: normalizeImages(data.images),
  }
  return { valid: true, value: withTimestamps(value) }
}

export function toPublicProductProjection(product) {
  if (!product || product.status !== 'published') return null

  // Enforce strict verification: only verified products appear in customer catalog
  if (product.verificationStatus !== 'verified') return null

  const inventoryStatus = product.inventory?.trackingMode === 'tracked'
    ? (Number.isSafeInteger(product.inventory.quantity) && product.inventory.quantity > 0
      ? 'in-stock'
      : 'out-of-stock')
    : null
  if (!inventoryStatus) return null

  const variants = (product.variants || [])
    .filter((variant) => variant.status === 'active')
    .map((variant) => ({
      id: variant.id,
      name: variant.name,
      required: variant.required !== false,
      options: (variant.options || [])
        .filter((option) => option.status === 'active')
        .map((option) => ({
          id: option.id,
          label: option.label,
          status: option.status,
          priceOverrideKobo: option.priceOverrideKobo ?? null,
          priceVerified: option.priceVerification?.status === 'verified',
          available: inventoryStatus === 'in-stock' &&
            (option.stockTrackingMode === 'untracked'
              ? false
              : Number.isSafeInteger(option.stockQuantity) && option.stockQuantity > 0),
        })),
    }))
    .filter((variant) => variant.options.length > 0)

  const images = (product.images || [])
    .slice()
    .sort((a, b) => a.order - b.order)
    .map(({ url, altText }) => ({ url, altText }))

  return {
    id: product.id || product.firebaseProductId || String(product._id || ''),
    slug: product.slug,
    name: product.name,
    description: product.description || '',
    category: product.category || '',
    subcategory: product.subcategorySlug || product.subcategory || '',
    status: 'published',
    categorySlug: product.categorySlug ||
      (product.category || '').trim().toLocaleLowerCase('en').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    images,
    image: images[0]?.url || null,
    variants,
    baseCurrency: 'NGN',
    catalogPriceKobo: product.priceKobo,
    catalogProjectionVersion: 1,
    catalogAvailability: { status: inventoryStatus },
    specialDeliveryType: product.specialDeliveryType || null,
    deliveryClassification: product.specialDeliveryType || 'standard',
  }
}

export const indexes = [{ key: { slug: 1 }, unique: true, sparse: true }, { key: { status: 1 } }, { key: { name: 'text' } }]

export { isText, isValidDate, validateSupplierImageList, validateSupplierVariantList }
