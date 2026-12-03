import { apiClient } from './apiClient'
import { getCountryByCode } from '../data/countries'
import { toInternationalPhone } from '../utils/phoneValidation'
import { BASE_CURRENCY, isSupportedCurrency } from '../utils/currency'

const EDITABLE_FIELDS = [
  'firstName',
  'lastName',
  'country',
  'phone',
]

function assertUid(uid) {
  if (typeof uid !== 'string' || uid.length === 0) {
    throw new Error('A signed-in account is required.')
  }
}

function sanitizeString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function buildProfileDocument({
  uid,
  firstName,
  lastName,
  email,
  country,
  phone,
  preferredCurrency = BASE_CURRENCY,
}) {
  const countryRecord = getCountryByCode(country)
  return {
    uid,
    firstName: sanitizeString(firstName),
    lastName: sanitizeString(lastName),
    email: sanitizeString(email),
    country: sanitizeString(country),
    countryCode: countryRecord ? countryRecord.callingCode : '',
    phone: toInternationalPhone(phone, country),
    preferredCurrency: isSupportedCurrency(preferredCurrency)
      ? preferredCurrency
      : BASE_CURRENCY,
  }
}

export function pickEditableProfileFields(fields) {
  const result = {}
  EDITABLE_FIELDS.forEach((field) => {
    if (fields[field] !== undefined) {
      result[field] = fields[field]
    }
  })
  return result
}

export async function createProfile(uid, data) {
  assertUid(uid)
  const profile = buildProfileDocument({ uid, ...data })
  await apiClient.patch('/api/auth/me', {
    firstName: profile.firstName,
    lastName: profile.lastName,
    country: profile.country,
    phone: profile.phone,
    name: `${profile.firstName} ${profile.lastName}`.trim(),
  })
  return { uid, created: false }
}

export async function getProfile(uid) {
  assertUid(uid)
  const response = await apiClient.get('/api/customer/me')
  return response?.data || null
}

export async function updateProfile(uid, fields) {
  assertUid(uid)
  const editable = pickEditableProfileFields(fields)
  if (Object.keys(editable).length === 0) throw new Error('No editable profile fields were provided.')
  const countryRecord = editable.country ? getCountryByCode(editable.country) : null
  await apiClient.patch('/api/auth/me', {
    ...editable,
    ...(countryRecord ? { countryCode: countryRecord.callingCode } : {}),
  })
  return { uid }
}
