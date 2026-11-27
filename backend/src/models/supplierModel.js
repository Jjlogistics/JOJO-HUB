import { requireString, optionalString, withTimestamps } from './common.js'

export const COLLECTION = 'suppliers'

export const SUPPLIER_STATUSES = Object.freeze(['active', 'inactive', 'suspended'])

export const VERIFICATION_STATUSES = Object.freeze(['pending', 'approved', 'rejected'])

const MAX_BUSINESS_NAME_LENGTH = 200
const MAX_DESCRIPTION_LENGTH = 2000
const MAX_CONTACT_NAME_LENGTH = 100
const MAX_CONTACT_EMAIL_LENGTH = 200
const MAX_CONTACT_PHONE_LENGTH = 50
const MAX_WEBSITE_LENGTH = 500
const MAX_ADDRESS_LENGTH = 500
const MAX_COUNTRY_LENGTH = 100
const MAX_CITY_LENGTH = 100
const MAX_CATEGORY_LENGTH = 100
const MAX_NOTES_LENGTH = 3000

function isValidEmail(value) {
  return typeof value === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
}

export function validateSupplier(data = {}) {
  const errors = []

  requireString(data.businessName, 'businessName', errors)
  if (typeof data.businessName === 'string' && data.businessName.length > MAX_BUSINESS_NAME_LENGTH) {
    errors.push(`business name must not exceed ${MAX_BUSINESS_NAME_LENGTH} characters`)
  }

  optionalString(data.description, 'description', errors)
  if (typeof data.description === 'string' && data.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.push(`description must not exceed ${MAX_DESCRIPTION_LENGTH} characters`)
  }

  optionalString(data.contactName, 'contactName', errors)
  if (typeof data.contactName === 'string' && data.contactName.length > MAX_CONTACT_NAME_LENGTH) {
    errors.push(`contact name must not exceed ${MAX_CONTACT_NAME_LENGTH} characters`)
  }

  optionalString(data.contactEmail, 'contactEmail', errors)
  if (data.contactEmail !== undefined && data.contactEmail !== null && data.contactEmail !== '' && !isValidEmail(data.contactEmail)) {
    errors.push('contact email must be a valid email address')
  }

  optionalString(data.contactPhone, 'contactPhone', errors)
  if (typeof data.contactPhone === 'string' && data.contactPhone.length > MAX_CONTACT_PHONE_LENGTH) {
    errors.push(`contact phone must not exceed ${MAX_CONTACT_PHONE_LENGTH} characters`)
  }

  optionalString(data.website, 'website', errors)
  if (typeof data.website === 'string' && data.website.length > MAX_WEBSITE_LENGTH) {
    errors.push(`website must not exceed ${MAX_WEBSITE_LENGTH} characters`)
  }

  optionalString(data.address, 'address', errors)
  if (typeof data.address === 'string' && data.address.length > MAX_ADDRESS_LENGTH) {
    errors.push(`address must not exceed ${MAX_ADDRESS_LENGTH} characters`)
  }

  optionalString(data.country, 'country', errors)
  if (typeof data.country === 'string' && data.country.length > MAX_COUNTRY_LENGTH) {
    errors.push(`country must not exceed ${MAX_COUNTRY_LENGTH} characters`)
  }

  optionalString(data.city, 'city', errors)
  if (typeof data.city === 'string' && data.city.length > MAX_CITY_LENGTH) {
    errors.push(`city must not exceed ${MAX_CITY_LENGTH} characters`)
  }

  if (data.categories !== undefined && data.categories !== null) {
    if (!Array.isArray(data.categories)) {
      errors.push('categories must be an array')
    } else {
      for (const category of data.categories) {
        if (typeof category !== 'string' || category.trim() === '' || category.length > MAX_CATEGORY_LENGTH) {
          errors.push('each category must be a non-empty string')
          break
        }
      }
    }
  }

  if (data.productTypes !== undefined && data.productTypes !== null) {
    if (!Array.isArray(data.productTypes)) {
      errors.push('productTypes must be an array')
    } else {
      for (const productType of data.productTypes) {
        if (typeof productType !== 'string' || productType.trim() === '' || productType.length > MAX_CATEGORY_LENGTH) {
          errors.push('each product type must be a non-empty string')
          break
        }
      }
    }
  }

  optionalString(data.notes, 'notes', errors)
  if (typeof data.notes === 'string' && data.notes.length > MAX_NOTES_LENGTH) {
    errors.push(`notes must not exceed ${MAX_NOTES_LENGTH} characters`)
  }

  if (data.status !== undefined && data.status !== null && !SUPPLIER_STATUSES.includes(data.status)) {
    errors.push('status is invalid')
  }

  if (data.verificationStatus !== undefined && data.verificationStatus !== null && !VERIFICATION_STATUSES.includes(data.verificationStatus)) {
    errors.push('verification status is invalid')
  }

  if (errors.length) return { valid: false, errors }

  return {
    valid: true,
    value: withTimestamps({
      ...data,
      status: data.status || 'active',
      verificationStatus: data.verificationStatus || 'pending',
      contactEmail: data.contactEmail || null,
      contactPhone: data.contactPhone || null,
      website: data.website || null,
      address: data.address || null,
      country: data.country || null,
      city: data.city || null,
      categories: Array.isArray(data.categories) ? data.categories : [],
      productTypes: Array.isArray(data.productTypes) ? data.productTypes : [],
      notes: data.notes || null,
      verifiedAt: null,
      verifiedBy: null,
    }),
  }
}

export function validateVerificationDecision(data = {}) {
  const errors = []

  if (!VERIFICATION_STATUSES.includes(data.verificationStatus)) {
    errors.push('verification status is invalid')
  }

  optionalString(data.notes, 'notes', errors)
  if (typeof data.notes === 'string' && data.notes.length > MAX_NOTES_LENGTH) {
    errors.push(`notes must not exceed ${MAX_NOTES_LENGTH} characters`)
  }

  if (errors.length) return { valid: false, errors }

  return { valid: true, value: data }
}

export function sanitize(supplier) {
  if (!supplier) return null
  return {
    ...supplier,
    id: String(supplier._id || supplier.id || ''),
  }
}

export const indexes = [
  { key: { supplierId: 1 }, unique: true },
  { key: { status: 1, createdAt: -1 } },
  { key: { verificationStatus: 1, createdAt: -1 } },
  { key: { country: 1, city: 1 } },
]
