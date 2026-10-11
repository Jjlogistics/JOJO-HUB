import { validatePhoneForCountry } from './phoneValidation'

export const EMPTY_ADDRESS_VALUES = {
  label: 'Home',
  firstName: '',
  lastName: '',
  phone: '',
  country: '',
  streetAddress: '',
  apartment: '',
  city: '',
  stateRegion: '',
  postalCode: '',
}

export function validateAddressFields(values, { stateLabel, postalLabel }) {
  const errors = {}

  if (!values.country) {
    errors.country = 'Please select your country.'
  }
  if (!String(values.firstName).trim()) {
    errors.firstName = 'First name is required.'
  }
  if (!String(values.lastName).trim()) {
    errors.lastName = 'Last name is required.'
  }

  const phoneError = validatePhoneForCountry(values.phone, values.country)
  if (phoneError) {
    errors.phone = phoneError
  }

  if (!String(values.streetAddress).trim()) {
    errors.streetAddress = 'Street address is required.'
  }
  if (!String(values.city).trim()) {
    errors.city = 'City is required.'
  }
  if (!String(values.stateRegion).trim()) {
    errors.stateRegion = `${stateLabel} is required.`
  }
  if (!String(values.postalCode).trim()) {
    errors.postalCode = `${postalLabel} is required.`
  }

  return errors
}

export function mapAddressFormToDocument(values) {
  return {
    label: values.label || 'Other',
    firstName: values.firstName,
    lastName: values.lastName,
    phone: values.phone,
    country: values.country,
    street: values.streetAddress,
    apartment: values.apartment,
    city: values.city,
    stateRegion: values.stateRegion,
    postalCode: values.postalCode,
  }
}

export function mapAddressDocumentToForm(address) {
  return {
    label: address.label || 'Other',
    firstName: address.firstName || '',
    lastName: address.lastName || '',
    phone: address.phone || '',
    country: address.country || '',
    streetAddress: address.street || '',
    apartment: address.apartment || '',
    city: address.city || '',
    stateRegion: address.stateRegion || '',
    postalCode: address.postalCode || '',
  }
}
