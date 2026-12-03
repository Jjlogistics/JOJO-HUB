import { describe, it, expect, vi, beforeEach } from 'vitest'
import { API_CLIENT_CONFIG, getRequestTimeout, isSafeReadMethod, updateEndpointTimeout } from './apiClientConfig.js'

describe('apiClientConfig', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('returns default timeout when no path is supplied', () => {
    expect(getRequestTimeout()).toBe(API_CLIENT_CONFIG.DEFAULT_TIMEOUT_MS)
    expect(getRequestTimeout(null)).toBe(API_CLIENT_CONFIG.DEFAULT_TIMEOUT_MS)
    expect(getRequestTimeout('')).toBe(API_CLIENT_CONFIG.DEFAULT_TIMEOUT_MS)
  })

  it('returns default timeout for an unmatched path', () => {
    expect(getRequestTimeout('/api/unknown')).toBe(API_CLIENT_CONFIG.DEFAULT_TIMEOUT_MS)
  })

  it('returns the configured timeout for a matching prefix', () => {
    expect(getRequestTimeout('/api/health')).toBe(5000)
    expect(getRequestTimeout('/api/catalog/products')).toBe(15000)
    expect(getRequestTimeout('/api/customer/me')).toBe(20000)
    expect(getRequestTimeout('/api/cart/items')).toBe(15000)
    expect(getRequestTimeout('/api/admin/catalog/products')).toBe(20000)
    expect(getRequestTimeout('/api/auth/register')).toBe(60000)
  })

  it('prefers the longest prefix match', () => {
    // /api/catalog is 15000; /api/admin/catalog is 20000 and is longer.
    expect(getRequestTimeout('/api/admin/catalog/products')).toBe(20000)
    // /api/auth/login is 15000, longer than /api/auth/refresh (10000).
    expect(getRequestTimeout('/api/auth/login')).toBe(15000)
  })

  it('isSafeReadMethod recognises safe HTTP verbs', () => {
    expect(isSafeReadMethod('GET')).toBe(true)
    expect(isSafeReadMethod('get')).toBe(true)
    expect(isSafeReadMethod('HEAD')).toBe(true)
    expect(isSafeReadMethod('OPTIONS')).toBe(true)
  })

  it('isSafeReadMethod rejects mutating verbs', () => {
    expect(isSafeReadMethod('POST')).toBe(false)
    expect(isSafeReadMethod('PATCH')).toBe(false)
    expect(isSafeReadMethod('PUT')).toBe(false)
    expect(isSafeReadMethod('DELETE')).toBe(false)
    expect(isSafeReadMethod(null)).toBe(false)
  })

  it('updateEndpointTimeout overrides an existing prefix', () => {
    updateEndpointTimeout('/api/health', 8000)
    expect(getRequestTimeout('/api/health')).toBe(8000)
  })

  it('updateEndpointTimeout adds a new prefix', () => {
    updateEndpointTimeout('/api/custom', 42000)
    expect(getRequestTimeout('/api/custom/things')).toBe(42000)
  })

  it('updateEndpointTimeout rejects invalid input', () => {
    expect(() => updateEndpointTimeout('api/health', 5000)).toThrow()
    expect(() => updateEndpointTimeout('/api/health', -1)).toThrow()
    expect(() => updateEndpointTimeout('/api/health', 0)).toThrow()
    expect(() => updateEndpointTimeout('/api/health', 'fast')).toThrow()
  })
})