import crypto from 'node:crypto'

const MAX_VARIANT_ENTRIES = 100
const MAX_VARIANT_VALUE_LENGTH = 128
const MAX_PERSONALIZATION_FIELDS = 20
const MAX_PERSONALIZATION_VALUE_LENGTH = 500
const MAX_FILE_NAME_LENGTH = 255
const FIELD_NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/u

export class CartLineValidationError extends Error {
  constructor(message, code = 'INVALID_CART_CONFIGURATION', status = 400) {
    super(message)
    this.name = 'CartLineValidationError'
    this.code = code
    this.status = status
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue)
  if (isPlainObject(value)) {
    return Object.keys(value).sort().reduce((result, key) => {
      if (value[key] !== undefined) result[key] = stableValue(value[key])
      return result
    }, {})
  }
  return value
}

export function stableSerialize(value) {
  return JSON.stringify(stableValue(value))
}

function normalizeVariantSelection(product, selectedVariants) {
  if (selectedVariants === undefined || selectedVariants === null) selectedVariants = {}
  if (!isPlainObject(selectedVariants)) {
    throw new CartLineValidationError('Selected variants must be an object.', 'INVALID_VARIANTS')
  }
  const entries = Object.entries(selectedVariants)
  if (entries.length > MAX_VARIANT_ENTRIES) {
    throw new CartLineValidationError('Too many selected variants.', 'INVALID_VARIANTS')
  }

  const variants = Array.isArray(product?.variants) ? product.variants : []
  const byName = new Map(variants.map((variant) => [String(variant.name).trim().toLocaleLowerCase('en'), variant]))
  const normalized = {}
  const seen = new Set()

  for (const [rawName, rawValue] of entries) {
    if (typeof rawName !== 'string' || !rawName.trim() || typeof rawValue !== 'string' || !rawValue.trim() || rawValue.length > MAX_VARIANT_VALUE_LENGTH) {
      throw new CartLineValidationError('Selected variant values are invalid.', 'INVALID_VARIANTS')
    }
    const variant = byName.get(rawName.trim().toLocaleLowerCase('en'))
    if (!variant || variant.status === 'inactive') {
      throw new CartLineValidationError('Selected variant is invalid.', 'INVALID_VARIANTS')
    }
    const variantName = String(variant.name).trim()
    if (seen.has(variantName)) throw new CartLineValidationError('Duplicate selected variant.', 'INVALID_VARIANTS')
    seen.add(variantName)
    const value = rawValue.trim()
    const option = (variant.options || []).find((candidate) => candidate.id === value || candidate.label === value)
    if (!option || option.status === 'inactive') {
      throw new CartLineValidationError('Selected variant option is invalid.', 'INVALID_VARIANTS')
    }
    if (option.available !== true) {
      throw new CartLineValidationError('Selected variant option is unavailable.', 'VARIANT_UNAVAILABLE', 409)
    }
    normalized[variantName] = option.id
  }

  for (const variant of variants) {
    if (variant.status !== 'inactive' && variant.required !== false && normalized[variant.name] === undefined) {
      throw new CartLineValidationError('A required variant is missing.', 'VARIANT_REQUIRED')
    }
  }

  return normalized
}

function normalizeFileValue(value) {
  if (!isPlainObject(value)) return null
  const keys = Object.keys(value)
  if (keys.some((key) => !['fileName', 'fieldType'].includes(key))) return null
  if (typeof value.fileName !== 'string' || !value.fileName.trim() || value.fileName.length > MAX_FILE_NAME_LENGTH || /[\\/]/u.test(value.fileName) || value.fileName.includes('..')) return null
  if (!['image', 'document'].includes(value.fieldType)) return null
  return { fileName: value.fileName.trim(), fieldType: value.fieldType }
}

export function normalizePersonalization(personalization) {
  if (personalization === undefined || personalization === null) return {}
  if (!isPlainObject(personalization) || Object.keys(personalization).length > MAX_PERSONALIZATION_FIELDS) {
    throw new CartLineValidationError('Personalization must be a small object.', 'INVALID_PERSONALIZATION')
  }
  const normalized = {}
  for (const [key, value] of Object.entries(personalization)) {
    if (!FIELD_NAME_PATTERN.test(key)) throw new CartLineValidationError('Personalization field is invalid.', 'INVALID_PERSONALIZATION')
    if (typeof value === 'string') {
      if (value.length > MAX_PERSONALIZATION_VALUE_LENGTH) throw new CartLineValidationError('Personalization value is too long.', 'INVALID_PERSONALIZATION')
      const trimmed = value.trim()
      if (trimmed) normalized[key] = trimmed
      continue
    }
    const file = normalizeFileValue(value)
    if (file) {
      normalized[key] = file
      continue
    }
    throw new CartLineValidationError('Personalization value is invalid.', 'INVALID_PERSONALIZATION')
  }
  return normalized
}

export function normalizeCartConfiguration(product, selectedVariants, personalization) {
  return {
    selectedVariants: normalizeVariantSelection(product, selectedVariants),
    personalization: normalizePersonalization(personalization),
  }
}

export function calculateVariantPrice(product, selectedVariants, basePriceKobo) {
  let price = basePriceKobo
  let overrides = 0
  for (const variant of product?.variants || []) {
    const selected = selectedVariants?.[variant.name]
    if (selected === undefined) continue
    const option = (variant.options || []).find((candidate) => candidate.id === selected)
    if (option?.priceOverrideKobo != null) {
      if (!Number.isSafeInteger(option.priceOverrideKobo) || option.priceOverrideKobo <= 0 || option.priceVerified !== true) {
        throw new CartLineValidationError('Selected variant pricing is unavailable.', 'VARIANT_PRICE_UNAVAILABLE', 409)
      }
      price = option.priceOverrideKobo
      overrides += 1
    }
  }
  if (overrides > 1) throw new CartLineValidationError('The selected variant price combination is unavailable.', 'VARIANT_PRICE_UNAVAILABLE', 409)
  return price
}

export function createCartLineId(productId, selectedVariants = {}, personalization = {}) {
  const payload = stableSerialize({ productId: String(productId), selectedVariants, personalization })
  return `line_${crypto.createHash('sha256').update(payload).digest('hex').slice(0, 32)}`
}

export function createLegacyCartLineId(item) {
  return createCartLineId(
    item?.productId || item?.slug || '',
    isPlainObject(item?.selectedVariants) ? item.selectedVariants : {},
    isPlainObject(item?.personalization) ? item.personalization : {},
  )
}

export function normalizeCartOperationPayload(payload) {
  if (!isPlainObject(payload)) return payload
  const normalized = { ...payload }
  if (Array.isArray(payload.items)) {
    normalized.items = payload.items.map((item) => {
      if (!isPlainObject(item)) return item
      const result = { ...item }
      if (typeof result.productId === 'string') result.productId = result.productId.trim()
      if (typeof result.quantity === 'number' && Number.isFinite(result.quantity)) result.quantity = Number(result.quantity)
      if (isPlainObject(result.selectedVariants)) {
        result.selectedVariants = Object.entries(result.selectedVariants).reduce((entries, [key, value]) => {
          const normalizedKey = key.trim().toLocaleLowerCase('en')
          entries[normalizedKey] = typeof value === 'string' ? value.trim() : value
          return entries
        }, {})
      }
      if (isPlainObject(result.personalization)) {
        try {
          result.personalization = normalizePersonalization(result.personalization)
        } catch {
          // Semantic validation remains product-aware in normalizeCartConfiguration.
          result.personalization = stableValue(result.personalization)
        }
      }
      return result
    })
  }
  return normalized
}

export function fingerprintCartOperation(operationType, payload) {
  return crypto.createHash('sha256')
    .update(stableSerialize({ operationType, payload: normalizeCartOperationPayload(payload) }))
    .digest('hex')
}


