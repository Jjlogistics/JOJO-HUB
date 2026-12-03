import { describe, expect, it } from 'vitest'
import { assertProductionApiBaseUrl } from './apiTargetConfig'

describe('production API target safety', () => {
  it('allows the development loopback API outside production', () => {
    expect(() => assertProductionApiBaseUrl('development', 'http://localhost:5000')).not.toThrow()
  })

  it.each([
    'http://localhost:5000',
    'http://127.0.0.1:5000',
    'http://127.12.0.4:5000',
    'http://[::1]:5000',
    'http://api.localhost:5000',
  ])('rejects local API target %s in production', (apiBaseUrl) => {
    expect(() => assertProductionApiBaseUrl('production', apiBaseUrl)).toThrow(/local API endpoint/i)
  })

  it('allows same-origin and non-local API targets in production', () => {
    expect(() => assertProductionApiBaseUrl('production', '')).not.toThrow()
    expect(() => assertProductionApiBaseUrl('production', '/')).not.toThrow()
    expect(() => assertProductionApiBaseUrl('production', 'https://api.example.invalid')).not.toThrow()
  })
})
