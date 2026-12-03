import { requireString, optionalString, withTimestamps } from './common.js'

export const COLLECTION = 'addresses'

export const ADDRESS_LABELS = Object.freeze(['Home', 'Work', 'Other'])

const MAX_STRING_LENGTH = 200

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0
}

function checkOptionalString(value, field, errors) {
  optionalString(value, field, errors)
  if (typeof value === 'string' && value.length > MAX_STRING_LENGTH) {
    errors.push(`${field} must not exceed ${MAX_STRING_LENGTH} characters`)
  }
}

export function validateAddress(data = {}) {
  const errors = []
  requireString(data.userId, 'userId', errors)
  requireString(data.firstName, 'firstName', errors)
  requireString(data.lastName, 'lastName', errors)
  requireString(data.phone, 'phone', errors)
  requireString(data.country, 'country', errors)
  requireString(data.street, 'street', errors)
  requireString(data.city, 'city', errors)
  requireString(data.stateRegion, 'stateRegion', errors)
  requireString(data.postalCode, 'postalCode', errors)

  ;['firstName', 'lastName', 'phone', 'country', 'street', 'city', 'stateRegion', 'postalCode'].forEach((field) => {
    if (typeof data[field] === 'string' && data[field].length > MAX_STRING_LENGTH) {
      errors.push(`${field} must not exceed ${MAX_STRING_LENGTH} characters`)
    }
  })

  checkOptionalString(data.countryCode, 'countryCode', errors)
  checkOptionalString(data.apartment, 'apartment', errors)

  if (data.label !== undefined && data.label !== null && !ADDRESS_LABELS.includes(data.label)) {
    errors.push('label is invalid')
  }

  if (errors.length) return { valid: false, errors }

  const value = withTimestamps({
    ...data,
    label: ADDRESS_LABELS.includes(data.label) ? data.label : 'Other',
    countryCode: typeof data.countryCode === 'string' ? data.countryCode : '',
    apartment: typeof data.apartment === 'string' ? data.apartment : '',
    isDefault: data.isDefault === true,
  })

  return { valid: true, value }
}

export function toPublicAddress(address) {
  if (!address) return null
  return {
    id: String(address._id),
    label: address.label,
    firstName: address.firstName,
    lastName: address.lastName,
    phone: address.phone,
    country: address.country,
    countryCode: address.countryCode || '',
    street: address.street,
    apartment: address.apartment || '',
    city: address.city,
    stateRegion: address.stateRegion,
    postalCode: address.postalCode,
    isDefault: address.isDefault === true,
  }
}

export const indexes = [
  { key: { userId: 1, createdAt: 1 } },
]