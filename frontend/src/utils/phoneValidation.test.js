import { describe, expect, it } from 'vitest'
import {
  formatPhoneForDisplay,
  getDialingCode,
  parsePhoneForCountry,
  toInternationalPhone,
  toNationalInput,
  validatePhoneForCountry,
} from './phoneValidation'

describe('getDialingCode', () => {
  it('returns the international dialing code for a country', () => {
    expect(getDialingCode('NG')).toBe('+234')
    expect(getDialingCode('US')).toBe('+1')
    expect(getDialingCode('GB')).toBe('+44')
  })

  it('returns an empty string for an unknown country', () => {
    expect(getDialingCode('')).toBe('')
    expect(getDialingCode('XX')).toBe('')
  })
})

describe('validatePhoneForCountry', () => {
  it('accepts valid national numbers for the selected country', () => {
    expect(validatePhoneForCountry('08031234567', 'NG')).toBe('')
    expect(validatePhoneForCountry('2125551234', 'US')).toBe('')
    expect(validatePhoneForCountry('20 7946 0958', 'GB')).toBe('')
  })

  it('accepts valid international numbers for the selected country', () => {
    expect(validatePhoneForCountry('+2348031234567', 'NG')).toBe('')
    expect(validatePhoneForCountry('+12125551234', 'US')).toBe('')
  })

  it('rejects numbers that are too short', () => {
    expect(validatePhoneForCountry('12345', 'NG')).not.toBe('')
    expect(validatePhoneForCountry('123', 'US')).not.toBe('')
  })

  it('rejects a valid number from a different country', () => {
    // A Nigerian number is not a valid US number, and
    // vice versa — validation follows the selected country.
    expect(validatePhoneForCountry('08031234567', 'US')).not.toBe('')
    expect(validatePhoneForCountry('2125551234', 'NG')).not.toBe('')
  })

  it('requires a phone number', () => {
    expect(validatePhoneForCountry('', 'NG')).toBe(
      'Phone number is required.',
    )
    expect(validatePhoneForCountry('   ', 'NG')).toBe(
      'Phone number is required.',
    )
  })

  it('asks for a country first when none is selected', () => {
    expect(validatePhoneForCountry('08031234567', '')).toBe(
      'Please select your country.',
    )
  })
})

describe('toInternationalPhone', () => {
  it('converts national numbers to E.164', () => {
    expect(toInternationalPhone('08031234567', 'NG')).toBe('+2348031234567')
    expect(toInternationalPhone('2125551234', 'US')).toBe('+12125551234')
  })

  it('keeps an existing E.164 number unchanged (no double prefix)', () => {
    expect(toInternationalPhone('+2348031234567', 'NG')).toBe('+2348031234567')
    expect(toInternationalPhone('+12125551234', 'US')).toBe('+12125551234')
  })

  it('converts legacy numbers stored without the plus sign', () => {
    expect(toInternationalPhone('2348031234567', 'NG')).toBe('+2348031234567')
  })

  it('returns an empty string for an empty input', () => {
    expect(toInternationalPhone('', 'NG')).toBe('')
  })

  it('keeps unparseable input as entered instead of rewriting it', () => {
    expect(toInternationalPhone('not-a-number', 'NG')).toBe('not-a-number')
  })
})

describe('toNationalInput', () => {
  it('strips a matching international prefix for editing', () => {
    expect(toNationalInput('+2348031234567', 'NG')).toBe('8031234567')
    expect(toNationalInput('+12125551234', 'US')).toBe('2125551234')
  })

  it('strips a legacy prefix stored without the plus sign', () => {
    expect(toNationalInput('2348031234567', 'NG')).toBe('8031234567')
  })

  it('keeps national numbers with a trunk prefix as entered', () => {
    expect(toNationalInput('08031234567', 'NG')).toBe('08031234567')
  })

  it('keeps numbers from another country untouched', () => {
    // Stored under the wrong country: digits must not be rewritten.
    expect(toNationalInput('+12125551234', 'NG')).toBe('+12125551234')
  })

  it('keeps unparseable input as entered', () => {
    expect(toNationalInput('abc', 'NG')).toBe('abc')
  })
})

describe('formatPhoneForDisplay', () => {
  it('shows stored international numbers in spaced format', () => {
    expect(formatPhoneForDisplay('+2348031234567', 'NG')).toBe(
      '+234 803 123 4567',
    )
    expect(formatPhoneForDisplay('+12125551234', 'US')).toBe(
      '+1 212 555 1234',
    )
  })

  it('keeps unparseable legacy values unchanged', () => {
    expect(formatPhoneForDisplay('not-a-number', 'NG')).toBe(
      'not-a-number',
    )
  })

  it('returns an empty string for an empty input', () => {
    expect(formatPhoneForDisplay('', 'NG')).toBe('')
  })
})

describe('saved-data compatibility', () => {
  it('validates legacy national-format records', () => {
    // Records created before per-country validation stored
    // national numbers such as "08031234567".
    expect(validatePhoneForCountry('08031234567', 'NG')).toBe('')
  })

  it('validates legacy E.164 records and round-trips them safely', () => {
    const stored = '+2348031234567'
    expect(validatePhoneForCountry(stored, 'NG')).toBe('')
    expect(toInternationalPhone(stored, 'NG')).toBe(stored)
    expect(toNationalInput(stored, 'NG')).toBe('8031234567')
  })

  it('round-trips a national number entered in a form', () => {
    const entered = '08031234567'
    const stored = toInternationalPhone(entered, 'NG')
    expect(stored).toBe('+2348031234567')
    expect(toNationalInput(stored, 'NG')).toBe('8031234567')
    expect(validatePhoneForCountry(toNationalInput(stored, 'NG'), 'NG')).toBe('')
  })

  it('parses stored values with parsePhoneForCountry', () => {
    const parsed = parsePhoneForCountry('+442079460958', 'GB')
    expect(parsed).not.toBeNull()
    expect(parsed.isValid()).toBe(true)
    expect(parsed.country).toBe('GB')
    expect(parsed.format('E.164')).toBe('+442079460958')
  })
})
