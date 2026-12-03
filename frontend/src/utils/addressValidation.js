import { validatePhoneForCountry } from './phoneValidation'
import { validatePostalCode, isPostalCodeRequired } from './postalCodeValidation'
import { getCountryByCode } from '../data/countries'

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

export function validateAddressFields(values, { stateLabel, postalLabel, t }) {
  const translate = t || ((message) => message)
  const errors = {}

  if (!values.country) {
    errors.country = translate('Please select your country.')
  }
  if (!String(values.firstName).trim()) {
    errors.firstName = translate('First name is required.')
  }
  if (!String(values.lastName).trim()) {
    errors.lastName = translate('Last name is required.')
  }

  const phoneError = validatePhoneForCountry(values.phone, values.country, translate)
  if (phoneError) {
    errors.phone = phoneError
  }

  if (!String(values.streetAddress).trim()) {
    errors.streetAddress = translate('Street address is required.')
  }
  if (!String(values.city).trim()) {
    errors.city = translate('City is required.')
  }
  if (!String(values.stateRegion).trim()) {
    errors.stateRegion = translate('{{field}} is required.').replace('{{field}}', stateLabel)
  }

  const postalCodeValue = String(values.postalCode).trim()
  if (isPostalCodeRequired(values.country)) {
    if (!postalCodeValue) {
      errors.postalCode = translate('{{field}} is required.').replace('{{field}}', postalLabel)
    } else {
      const postalError = validatePostalCode(postalCodeValue, values.country)
      if (postalError) {
        errors.postalCode = postalError
      }
    }
  } else if (postalCodeValue) {
    const postalError = validatePostalCode(postalCodeValue, values.country)
    if (postalError) {
      errors.postalCode = postalError
    }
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

export function mapAddressFormToOrder(values, isDefault = false) {
  const country = getCountryByCode(values.country)
  return {
    ...mapAddressFormToDocument(values),
    countryCode: country?.callingCode || '',
    isDefault: Boolean(isDefault),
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
