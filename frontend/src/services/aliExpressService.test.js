import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getConnectionStatus, setIdTokenGetter } from './aliExpressService'

function mockResponse({ ok, status, body }) {
  return {
    ok,
    status,
    text: async () => body,
  }
}

describe('aliExpressService error messaging', () => {
  beforeEach(() => {
    setIdTokenGetter(() => Promise.resolve('test-id-token'))
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    setIdTokenGetter(null)
  })

  it('includes the HTTP status when the error body has no usable message', async () => {
    fetch.mockResolvedValue(mockResponse({ ok: false, status: 503, body: '' }))

    await expect(getConnectionStatus()).rejects.toMatchObject({
      message: 'AliExpress request failed (HTTP 503).',
      status: 503,
      code: 'REQUEST_FAILED',
    })
  })

  it('preserves a usable backend error message', async () => {
    fetch.mockResolvedValue(
      mockResponse({
        ok: false,
        status: 401,
        body: JSON.stringify({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Authentication is required.' } }),
      }),
    )

    await expect(getConnectionStatus()).rejects.toMatchObject({
      message: 'Authentication is required.',
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    })
  })

  it('preserves invalid-JSON handling', async () => {
    fetch.mockResolvedValue(mockResponse({ ok: false, status: 502, body: '<html>bad gateway</html>' }))

    await expect(getConnectionStatus()).rejects.toMatchObject({
      message: 'Invalid response from server.',
      status: 502,
      code: 'INVALID_RESPONSE',
    })
  })

  it('propagates network failures unchanged', async () => {
    fetch.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(getConnectionStatus()).rejects.toThrow('Failed to fetch')
  })
})