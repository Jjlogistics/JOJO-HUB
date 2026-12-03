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

  it('requires an absolute non-local backend origin in production', () => {
    expect(() => assertProductionApiBaseUrl('production', '')).toThrow(/require VITE_API_BASE_URL/i)
    expect(() => assertProductionApiBaseUrl('production', '/')).toThrow(/absolute HTTP\(S\)/i)
    expect(() => assertProductionApiBaseUrl('production', 'https://api.example.invalid')).not.toThrow()
  })

  it('rejects API base URLs containing paths or credentials', () => {
    expect(() => assertProductionApiBaseUrl('production', 'https://api.example.invalid/api'))
      .toThrow(/without credentials, path/i)
    expect(() => assertProductionApiBaseUrl('production', 'https://user:pass@api.example.invalid'))
      .toThrow(/without credentials, path/i)
  })
})
