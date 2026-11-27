import { requireString, optionalString, withTimestamps } from './common.js'

export const COLLECTION = 'supplierProducts'

const MAX_SUPPLIER_REFERENCE_LENGTH = 200
const MAX_PRODUCT_REFERENCE_LENGTH = 200
const MAX_AVAILABILITY_NOTES_LENGTH = 1000

export function validateSupplierProduct(data = {}) {
  const errors = []

  requireString(data.supplierId, 'supplierId', errors)
  requireString(data.productId, 'productId', errors)
  optionalString(data.supplierReferenceId, 'supplierReferenceId', errors)
  if (typeof data.supplierReferenceId === 'string' && data.supplierReferenceId.length > MAX_SUPPLIER_REFERENCE_LENGTH) {
    errors.push(`supplier reference ID must not exceed ${MAX_SUPPLIER_REFERENCE_LENGTH} characters`)
  }
  optionalString(data.supplierProductReference, 'supplierProductReference', errors)
  if (typeof data.supplierProductReference === 'string' && data.supplierProductReference.length > MAX_PRODUCT_REFERENCE_LENGTH) {
    errors.push(`supplier product reference must not exceed ${MAX_PRODUCT_REFERENCE_LENGTH} characters`)
  }
  if (data.priceKobo !== undefined && data.priceKobo !== null) {
    if (typeof data.priceKobo !== 'number' || !Number.isFinite(data.priceKobo) || data.priceKobo < 0) {
      errors.push('price must be a non-negative number')
    }
  }
  if (data.currency !== undefined && data.currency !== null && typeof data.currency !== 'string') {
    errors.push('currency must be a string')
  }
  optionalString(data.availabilityNotes, 'availabilityNotes', errors)
  if (typeof data.availabilityNotes === 'string' && data.availabilityNotes.length > MAX_AVAILABILITY_NOTES_LENGTH) {
    errors.push(`availability notes must not exceed ${MAX_AVAILABILITY_NOTES_LENGTH} characters`)
  }

  if (data.isAvailable !== undefined && typeof data.isAvailable !== 'boolean') {
    errors.push('isAvailable must be a boolean')
  }

  if (errors.length) return { valid: false, errors }

  return {
    valid: true,
    value: withTimestamps({
      ...data,
      supplierReferenceId: data.supplierReferenceId || null,
      supplierProductReference: data.supplierProductReference || null,
      priceKobo: data.priceKobo || null,
      currency: data.currency || null,
      isAvailable: data.isAvailable !== false,
      availabilityNotes: data.availabilityNotes || null,
      lastVerificationAt: null,
      lastVerifiedBy: null,
    }),
  }
}

export function validateSupplierProductUpdate(data = {}) {
  const errors = []

  optionalString(data.supplierReferenceId, 'supplierReferenceId', errors)
  if (typeof data.supplierReferenceId === 'string' && data.supplierReferenceId.length > MAX_SUPPLIER_REFERENCE_LENGTH) {
    errors.push(`supplier reference ID must not exceed ${MAX_SUPPLIER_REFERENCE_LENGTH} characters`)
  }
  optionalString(data.supplierProductReference, 'supplierProductReference', errors)
  if (typeof data.supplierProductReference === 'string' && data.supplierProductReference.length > MAX_PRODUCT_REFERENCE_LENGTH) {
    errors.push(`supplier product reference must not exceed ${MAX_PRODUCT_REFERENCE_LENGTH} characters`)
  }
  if (data.priceKobo !== undefined && data.priceKobo !== null) {
    if (typeof data.priceKobo !== 'number' || !Number.isFinite(data.priceKobo) || data.priceKobo < 0) {
      errors.push('price must be a non-negative number')
    }
  }
  if (data.isAvailable !== undefined && typeof data.isAvailable !== 'boolean') {
    errors.push('isAvailable must be a boolean')
  }
  optionalString(data.availabilityNotes, 'availabilityNotes', errors)
  if (typeof data.availabilityNotes === 'string' && data.availabilityNotes.length > MAX_AVAILABILITY_NOTES_LENGTH) {
    errors.push(`availability notes must not exceed ${MAX_AVAILABILITY_NOTES_LENGTH} characters`)
  }

  if (errors.length) return { valid: false, errors }
  return { valid: true, value: data }
}

export function sanitize(mapping) {
  if (!mapping) return null
  return {
    ...mapping,
    id: String(mapping._id || mapping.id || ''),
  }
}

export const indexes = [
  { key: { supplierId: 1, productId: 1 }, unique: true },
  { key: { supplierId: 1, updatedAt: -1 } },
  { key: { productId: 1 } },
  { key: { isAvailable: 1 } },
]
