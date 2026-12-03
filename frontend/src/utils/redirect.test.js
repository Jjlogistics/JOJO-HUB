import { describe, expect, it } from 'vitest'
import { getSafeRedirect } from './redirect'

describe('getSafeRedirect', () => {
  it('uses the fallback for missing or invalid values', () => {
    expect(getSafeRedirect(null)).toBe('/account')
    expect(getSafeRedirect('')).toBe('/account')
    expect(getSafeRedirect(undefined)).toBe('/account')
    expect(getSafeRedirect(123)).toBe('/account')
  })

  it('preserves safe internal paths and query strings', () => {
    expect(getSafeRedirect('/account/orders')).toBe('/account/orders')
    expect(getSafeRedirect('/checkout?step=address')).toBe(
      '/checkout?step=address',
    )
  })

  it('rejects external and protocol-relative URLs', () => {
    expect(getSafeRedirect('https://evil.example')).toBe('/account')
    expect(getSafeRedirect('//evil.example/path')).toBe('/account')
  })

  it('supports a custom fallback', () => {
    expect(getSafeRedirect('https://evil.example', '/shop')).toBe('/shop')
  })
})