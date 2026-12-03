import { describe, expect, it } from 'vitest'
import {
  validatePostalCode,
  isPostalCodeRequired,
  getPostalCodePattern,
} from './postalCodeValidation'

describe('postalCodeValidation', () => {
  describe('getPostalCodePattern', () => {
    it('returns pattern for US', () => {
      const pattern = getPostalCodePattern('US')
      expect(pattern).toBeDefined()
      expect(pattern.test('12345')).toBe(true)
      expect(pattern.test('12345-6789')).toBe(true)
      expect(pattern.test('1234')).toBe(false)
      expect(pattern.test('ABCDE')).toBe(false)
    })

    it('returns pattern for CA', () => {
      const pattern = getPostalCodePattern('CA')
      expect(pattern).toBeDefined()
      expect(pattern.test('V5K 0A1')).toBe(true)
      expect(pattern.test('V5K0A1')).toBe(true)
      expect(pattern.test('12345')).toBe(false)
    })

    it('returns pattern for GB', () => {
      const pattern = getPostalCodePattern('GB')
      expect(pattern).toBeDefined()
      expect(pattern.test('SW1A 1AA')).toBe(true)
      expect(pattern.test('M1 1AE')).toBe(true)
      expect(pattern.test('B33 8TH')).toBe(true)
      expect(pattern.test('12345')).toBe(false)
    })

    it('returns pattern for DE', () => {
      const pattern = getPostalCodePattern('DE')
      expect(pattern).toBeDefined()
      expect(pattern.test('10115')).toBe(true)
      expect(pattern.test('1234')).toBe(false)
      expect(pattern.test('123456')).toBe(false)
    })

    it('returns pattern for NG', () => {
      const pattern = getPostalCodePattern('NG')
      expect(pattern).toBeDefined()
      expect(pattern.test('100001')).toBe(true)
      expect(pattern.test('12345')).toBe(false)
      expect(pattern.test('1234567')).toBe(false)
    })

    it('returns null for unknown country', () => {
      const pattern = getPostalCodePattern('XX')
      expect(pattern).toBeNull()
    })
  })

  describe('isPostalCodeRequired', () => {
    it('returns true for countries with postal codes', () => {
      expect(isPostalCodeRequired('US')).toBe(true)
      expect(isPostalCodeRequired('CA')).toBe(true)
      expect(isPostalCodeRequired('GB')).toBe(true)
      expect(isPostalCodeRequired('NG')).toBe(true)
      expect(isPostalCodeRequired('DE')).toBe(true)
    })

    it('returns false for countries without postal codes', () => {
      expect(isPostalCodeRequired('IE')).toBe(false)
      expect(isPostalCodeRequired('AO')).toBe(false)
      expect(isPostalCodeRequired('AG')).toBe(false)
      expect(isPostalCodeRequired('BS')).toBe(false)
    })
  })

  describe('validatePostalCode', () => {
    it('returns null for empty postal code (required check handled separately)', () => {
      expect(validatePostalCode('', 'US')).toBeNull()
      expect(validatePostalCode('   ', 'US')).toBeNull()
    })

    it('validates US ZIP codes', () => {
      expect(validatePostalCode('12345', 'US')).toBeNull()
      expect(validatePostalCode('12345-6789', 'US')).toBeNull()
      expect(validatePostalCode('1234', 'US')).toBe('Enter a valid ZIP Code.')
      expect(validatePostalCode('ABCDE', 'US')).toBe('Enter a valid ZIP Code.')
      expect(validatePostalCode('123456', 'US')).toBe('Enter a valid ZIP Code.')
    })

    it('validates CA postal codes', () => {
      expect(validatePostalCode('V5K 0A1', 'CA')).toBeNull()
      expect(validatePostalCode('V5K0A1', 'CA')).toBeNull()
      expect(validatePostalCode('12345', 'CA')).toBe('Enter a valid Postal Code.')
    })

    it('validates GB postcodes', () => {
      expect(validatePostalCode('SW1A 1AA', 'GB')).toBeNull()
      expect(validatePostalCode('M1 1AE', 'GB')).toBeNull()
      expect(validatePostalCode('B33 8TH', 'GB')).toBeNull()
      expect(validatePostalCode('12345', 'GB')).toBe('Enter a valid Postcode.')
    })

    it('validates DE postal codes', () => {
      expect(validatePostalCode('10115', 'DE')).toBeNull()
      expect(validatePostalCode('1234', 'DE')).toBe('Enter a valid Postal Code.')
      expect(validatePostalCode('123456', 'DE')).toBe('Enter a valid Postal Code.')
    })

    it('validates NG postal codes', () => {
      expect(validatePostalCode('100001', 'NG')).toBeNull()
      expect(validatePostalCode('12345', 'NG')).toBe('Enter a valid Postal Code.')
      expect(validatePostalCode('1234567', 'NG')).toBe('Enter a valid Postal Code.')
    })

    it('validates JP postal codes', () => {
      expect(validatePostalCode('100-0001', 'JP')).toBeNull()
      expect(validatePostalCode('1000001', 'JP')).toBe('Enter a valid Postal Code.')
    })

    it('returns null for countries without pattern (no format validation)', () => {
      expect(validatePostalCode('anything', 'XX')).toBeNull()
      expect(validatePostalCode('123', 'ZZ')).toBeNull()
    })

    it('handles case insensitivity', () => {
      expect(validatePostalCode('v5k 0a1', 'CA')).toBeNull()
      expect(validatePostalCode('sw1a 1aa', 'GB')).toBeNull()
    })

    it('handles whitespace', () => {
      expect(validatePostalCode('  12345  ', 'US')).toBeNull()
      expect(validatePostalCode('  V5K 0A1  ', 'CA')).toBeNull()
    })
  })
})