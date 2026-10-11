import { describe, expect, it } from 'vitest'
import {
  EMPTY_ADDRESS_VALUES,
  validateAddressFields,
} from './addressValidation'

const baseValues = {
  ...EMPTY_ADDRESS_VALUES,
  firstName: 'Chinedu',
  lastName: 'Okafor',
  phone: '08031234567',
  country: 'NG',
  streetAddress: '12 Marina Road',
  city: 'Lagos',
  stateRegion: 'Lagos',
  postalCode: '100001',
}

describe('validateAddressFields phone validation', () => {
  it('accepts a valid number for the selected country', () => {
    const errors = validateAddressFields(baseValues, {
      stateLabel: 'State / Region / Province',
      postalLabel: 'Postal / ZIP Code',
    })
    expect(errors.phone).toBeUndefined()
  })

  it('rejects a number that is invalid for the selected country', () => {
    const errors = validateAddressFields(
      { ...baseValues, phone: '123' },
      { stateLabel: 'State', postalLabel: 'ZIP Code' },
    )
    expect(errors.phone).toBe(
      'Enter a valid phone number for the selected country.',
    )
  })

  it('rejects a valid number from a different country', () => {
    const errors = validateAddressFields(
      { ...baseValues, phone: '2125551234', country: 'NG' },
      { stateLabel: 'State', postalLabel: 'ZIP Code' },
    )
    expect(errors.phone).toBe(
      'Enter a valid phone number for the selected country.',
    )
  })

  it('requires a phone number', () => {
    const errors = validateAddressFields(
      { ...baseValues, phone: '' },
      { stateLabel: 'State', postalLabel: 'ZIP Code' },
    )
    expect(errors.phone).toBe('Phone number is required.')
  })

  it('asks for a country when none is selected', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: '' },
      { stateLabel: 'State', postalLabel: 'ZIP Code' },
    )
    expect(errors.country).toBe('Please select your country.')
    expect(errors.phone).toBe('Please select your country.')
  })

  it('applies per-country rules instead of a fixed digit count', () => {
    // Six digits are invalid everywhere, but a 7-digit
    // number is only valid where the numbering plan
    // allows it — the old digits.length >= 7 rule
    // accepted anything with 7 digits.
    expect(
      validateAddressFields(
        { ...baseValues, phone: '1234567', country: 'NG' },
        { stateLabel: 'State', postalLabel: 'ZIP Code' },
      ).phone,
    ).toBeDefined()
  })
})
