import { apiClient } from './apiClient'
import { getCountryByCode } from '../data/countries'
import { toInternationalPhone } from '../utils/phoneValidation'

export const MAX_SAVED_ADDRESSES = 15

const ADDRESS_LABELS = ['Home', 'Work', 'Other']

function assertUid(uid) {
  if (typeof uid !== 'string' || uid.length === 0) {
    throw new Error('A signed-in account is required.')
  }
}

function assertAddressId(addressId) {
  if (typeof addressId !== 'string' || addressId.length === 0) {
    throw new Error('A valid address identifier is required.')
  }
}

function sanitizeString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function normalizeAddressInput(input) {
  const country = sanitizeString(input.country)
  const countryRecord = getCountryByCode(country)
  const label = sanitizeString(input.label)
  const normalized = {
    label: ADDRESS_LABELS.includes(label) ? label : 'Other',
    firstName: sanitizeString(input.firstName),
    lastName: sanitizeString(input.lastName),
    phone: toInternationalPhone(input.phone, country),
    country,
    countryCode: countryRecord ? countryRecord.callingCode : '',
    street: sanitizeString(input.street),
    apartment: sanitizeString(input.apartment),
    city: sanitizeString(input.city),
    stateRegion: sanitizeString(input.stateRegion),
    postalCode: sanitizeString(input.postalCode),
    isDefault: Boolean(input.isDefault),
  }

  const required = [
    'firstName',
    'lastName',
    'phone',
    'country',
    'street',
    'city',
    'stateRegion',
    'postalCode',
  ]
  const hasEmptyRequired = required.some((field) => !normalized[field])
  if (hasEmptyRequired) {
    throw new Error('Address is missing required fields.')
  }

  return normalized
}

export async function listAddresses(uid) {
  assertUid(uid)
  const response = await apiClient.get('/api/customer/addresses')
  if (!Array.isArray(response?.data)) throw new Error('Address service returned an invalid list.')
  return response.data
}

export async function addAddress(uid, input) {
  assertUid(uid)
  const data = normalizeAddressInput(input)
  const response = await apiClient.post('/api/customer/addresses', data)
  return response?.data
}

export async function updateAddress(uid, addressId, input) {
  assertUid(uid)
  assertAddressId(addressId)
  const data = normalizeAddressInput(input)
  const response = await apiClient.patch(`/api/customer/addresses/${encodeURIComponent(addressId)}`, data)
  return response?.data
}

export async function deleteAddress(uid, addressId) {
  assertUid(uid)
  assertAddressId(addressId)
  const response = await apiClient.delete(`/api/customer/addresses/${encodeURIComponent(addressId)}`)
  return response?.data
}

export async function setDefaultAddress(uid, addressId) {
  assertUid(uid)
  assertAddressId(addressId)
  const response = await apiClient.post(`/api/customer/addresses/${encodeURIComponent(addressId)}/default`)
  return response?.data
}
