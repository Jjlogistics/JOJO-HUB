import { describe, expect, it } from 'vitest'
import {
  EMPTY_ADDRESS_VALUES,
  mapAddressFormToOrder,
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
    expect(
      validateAddressFields(
        { ...baseValues, phone: '1234567', country: 'NG' },
        { stateLabel: 'State', postalLabel: 'ZIP Code' },
      ).phone,
    ).toBeDefined()
  })
})

describe('mapAddressFormToOrder', () => {
  it('maps final edited form values to the order address without checkout-only fields', () => {
    const values = {
      ...baseValues,
      streetAddress: 'Edited street 4',
      city: 'Abuja',
      stateRegion: 'FCT',
      postalCode: '900001',
      addressSearch: 'old autocomplete query',
    }
    const address = mapAddressFormToOrder(values, true)

    expect(address).toEqual({
      label: 'Home',
      firstName: 'Chinedu',
      lastName: 'Okafor',
      phone: '08031234567',
      country: 'NG',
      street: 'Edited street 4',
      apartment: '',
      city: 'Abuja',
      stateRegion: 'FCT',
      postalCode: '900001',
      countryCode: '+234',
      isDefault: true,
    })
    expect(address).not.toHaveProperty('addressSearch')
  })
})

describe('validateAddressFields postal code validation', () => {
  it('accepts valid Nigerian postal code', () => {
    const errors = validateAddressFields(baseValues, {
      stateLabel: 'State',
      postalLabel: 'Postal Code',
    })
    expect(errors.postalCode).toBeUndefined()
  })

  it('rejects invalid Nigerian postal code (too short)', () => {
    const errors = validateAddressFields(
      { ...baseValues, postalCode: '12345' },
      { stateLabel: 'State', postalLabel: 'Postal Code' },
    )
    expect(errors.postalCode).toBe('Enter a valid Postal Code.')
  })

  it('rejects invalid Nigerian postal code (too long)', () => {
    const errors = validateAddressFields(
      { ...baseValues, postalCode: '1234567' },
      { stateLabel: 'State', postalLabel: 'Postal Code' },
    )
    expect(errors.postalCode).toBe('Enter a valid Postal Code.')
  })

  it('requires postal code for countries that require it', () => {
    const errors = validateAddressFields(
      { ...baseValues, postalCode: '' },
      { stateLabel: 'State', postalLabel: 'Postal Code' },
    )
    expect(errors.postalCode).toBe('Postal Code is required.')
  })

  it('accepts valid US ZIP code', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'US', postalCode: '10001' },
      { stateLabel: 'State', postalLabel: 'ZIP Code' },
    )
    expect(errors.postalCode).toBeUndefined()
  })

  it('accepts valid US ZIP+4 code', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'US', postalCode: '10001-1234' },
      { stateLabel: 'State', postalLabel: 'ZIP Code' },
    )
    expect(errors.postalCode).toBeUndefined()
  })

  it('rejects invalid US ZIP code', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'US', postalCode: '1234' },
      { stateLabel: 'State', postalLabel: 'ZIP Code' },
    )
    expect(errors.postalCode).toBe('Enter a valid ZIP Code.')
  })

  it('accepts valid CA postal code', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'CA', postalCode: 'V5K 0A1' },
      { stateLabel: 'Province', postalLabel: 'Postal Code' },
    )
    expect(errors.postalCode).toBeUndefined()
  })

  it('rejects invalid CA postal code', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'CA', postalCode: '12345' },
      { stateLabel: 'Province', postalLabel: 'Postal Code' },
    )
    expect(errors.postalCode).toBe('Enter a valid Postal Code.')
  })

  it('accepts valid GB postcode', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'GB', postalCode: 'SW1A 1AA' },
      { stateLabel: 'Region / County', postalLabel: 'Postcode' },
    )
    expect(errors.postalCode).toBeUndefined()
  })

  it('rejects invalid GB postcode', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'GB', postalCode: '12345' },
      { stateLabel: 'Region / County', postalLabel: 'Postcode' },
    )
    expect(errors.postalCode).toBe('Enter a valid Postcode.')
  })

  it('does not require postal code for countries without postal codes (IE)', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'IE', postalCode: '' },
      { stateLabel: 'County', postalLabel: 'Eircode' },
    )
    expect(errors.postalCode).toBeUndefined()
  })

  it('validates format when provided for countries without required postal code (IE)', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'IE', postalCode: 'D02 X285' },
      { stateLabel: 'County', postalLabel: 'Eircode' },
    )
    expect(errors.postalCode).toBeUndefined()
  })

  it('rejects invalid format when provided for countries without required postal code (IE)', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'IE', postalCode: 'INVALID' },
      { stateLabel: 'County', postalLabel: 'Eircode' },
    )
    expect(errors.postalCode).toBe('Enter a valid Eircode.')
  })

  it('does not validate format for unknown countries', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'XX', postalCode: 'anything' },
      { stateLabel: 'State', postalLabel: 'Postal Code' },
    )
    expect(errors.postalCode).toBeUndefined()
  })

  it('handles case insensitivity for postal codes', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'CA', postalCode: 'v5k 0a1' },
      { stateLabel: 'Province', postalLabel: 'Postal Code' },
    )
    expect(errors.postalCode).toBeUndefined()
  })

  it('handles whitespace in postal codes', () => {
    const errors = validateAddressFields(
      { ...baseValues, country: 'US', postalCode: '  10001  ' },
      { stateLabel: 'State', postalLabel: 'ZIP Code' },
    )
    expect(errors.postalCode).toBeUndefined()
  })
})