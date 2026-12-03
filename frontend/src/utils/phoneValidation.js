import { parsePhoneNumberFromString } from 'libphonenumber-js'
import { getCountryByCode } from '../data/countries'

export function getDialingCode(countryCode) {
  const record = getCountryByCode(countryCode)
  return record ? record.callingCode : ''
}

export function parsePhoneForCountry(phone, countryCode) {
  const raw = typeof phone === 'string' ? phone.trim() : ''
  const record = getCountryByCode(countryCode)
  if (!raw || !record) return null
  return parsePhoneNumberFromString(raw, record.code) || null
}

export function validatePhoneForCountry(phone, countryCode, t) {
  const translate = t || ((message) => message)
  if (!getCountryByCode(countryCode)) {
    return translate('Please select your country.')
  }
  const raw = typeof phone === 'string' ? phone.trim() : ''
  if (!raw) {
    return translate('Phone number is required.')
  }
  const parsed = parsePhoneForCountry(raw, countryCode)
  if (!parsed || !parsed.isValid()) {
    return translate('Enter a valid phone number for the selected country.')
  }
  return ''
}

// Returns the phone number in international (E.164) format so
// stored records are unambiguous across countries. Values that
// cannot be parsed are returned as entered — form validation
// prevents saving invalid numbers, and legacy records keep
// their original text instead of being rewritten.
export function toInternationalPhone(phone, countryCode) {
  const raw = typeof phone === 'string' ? phone.trim() : ''
  if (!raw) return ''
  const parsed = parsePhoneForCountry(raw, countryCode)
  if (parsed && parsed.isValid()) {
    return parsed.format('E.164')
  }
  return raw
}

// Formats a stored number for display. International
// numbers are shown in spaced international format;
// values that do not parse (for example legacy records
// in an unexpected format) are returned unchanged.
export function formatPhoneForDisplay(phone, countryCode) {
  const raw = typeof phone === 'string' ? phone.trim() : ''
  if (!raw) return raw
  const parsed = parsePhoneForCountry(raw, countryCode)
  if (parsed && parsed.isValid()) {
    return parsed.formatInternational()
  }
  return raw
}

// Strips a matching international dialing prefix from a stored
// number so editing forms can show the national digits once
// while the read-only prefix supplies the country code. Only
// strips when the stored value parses as a valid number for
// the selected country, so a customer's digits are never
// rewritten based on a guess.
export function toNationalInput(phone, countryCode) {
  const raw = typeof phone === 'string' ? phone.trim() : ''
  if (!raw) return raw
  const record = getCountryByCode(countryCode)
  if (!record) return raw
  const code = record.callingCode.replace(/^\+/, '')
  const withPlus = raw.startsWith('+') ? raw : `+${raw}`
  const parsed = parsePhoneNumberFromString(withPlus)
  if (parsed && parsed.isValid() && parsed.country === record.code) {
    return raw.slice(raw.startsWith('+') ? code.length + 1 : code.length)
  }
  return raw
}
