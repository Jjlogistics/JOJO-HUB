import { describe, it, expect, vi, beforeEach } from 'vitest'
import { apiClient, resetCsrfToken } from './apiClient'

describe('apiClient', () => {
  beforeEach(() => {
    resetCsrfToken()
    vi.restoreAllMocks()
  })

  it('handles successful GET', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ ok: true }) }))
    const data = await apiClient.get('/api/health')
    expect(data).toEqual({ ok: true })
  })

  it('handles non-JSON response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, headers: new Headers({ 'content-type': 'text/plain' }), text: async () => 'pong' }))
    const data = await apiClient.get('/api/health')
    expect(data).toBe('pong')
  })

  it('handles network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('fail')))
    await expect(apiClient.get('/api/health')).rejects.toThrow('Network error')
  })

  it('attaches CSRF token on POST', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ csrfToken: 'abc' }) })
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ ok: true }) })
    vi.stubGlobal('fetch', fetchMock)
    await apiClient.post('/api/test', { a: 1 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const secondCall = fetchMock.mock.calls[1][1]
    expect(secondCall.headers.get('X-CSRF-Token')).toBe('abc')
  })

  it('refresh obtains and sends CSRF token', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ csrfToken: 'abc' }) })
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ ok: true }) })
    vi.stubGlobal('fetch', fetchMock)
    await apiClient.post('/api/auth/refresh')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const secondCall = fetchMock.mock.calls[1][1]
    expect(secondCall.headers.get('X-CSRF-Token')).toBe('abc')
    expect(secondCall.credentials).toBe('include')
  })

  it('shares one CSRF token request across simultaneous customer and admin refreshes', async () => {
    const fetchMock = vi.fn(async (url, options = {}) => {
      if (url.endsWith('/api/csrf-token')) {
        await new Promise((resolve) => setTimeout(resolve, 0))
        return {
          ok: true,
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({ csrfToken: 'shared-csrf-token' }),
        }
      }
      if (url.endsWith('/api/auth/me') || url.endsWith('/api/admin/auth/me')) {
        return {
          ok: false,
          status: 401,
          statusText: 'Unauthorized',
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            error: { code: 'AUTHENTICATION_REQUIRED', message: 'Authentication required.' },
          }),
        }
      }
      if (url.endsWith('/api/auth/refresh') || url.endsWith('/api/admin/auth/refresh')) {
        return {
          ok: false,
          status: 401,
          statusText: 'Unauthorized',
          headers: new Headers({ 'content-type': 'application/json' }),
          json: async () => ({
            error: { code: 'AUTHENTICATION_FAILED', message: 'Authentication failed.' },
          }),
        }
      }
      throw new Error(`Unexpected request: ${url} ${options.method || 'GET'}`)
    })
    vi.stubGlobal('fetch', fetchMock)

    await Promise.allSettled([
      apiClient.get('/api/auth/me'),
      apiClient.get('/api/admin/auth/me'),
    ])

    const csrfRequests = fetchMock.mock.calls.filter(([url]) => url.endsWith('/api/csrf-token'))
    const refreshRequests = fetchMock.mock.calls.filter(([url]) => url.endsWith('/auth/refresh'))
    expect(csrfRequests).toHaveLength(1)
    expect(refreshRequests).toHaveLength(2)
    expect(refreshRequests.map(([, options]) => options.headers['X-CSRF-Token']))
      .toEqual(['shared-csrf-token', 'shared-csrf-token'])
  })

  it('register skips CSRF token', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ ok: true }) })
    vi.stubGlobal('fetch', fetchMock)
    await apiClient.post('/api/auth/register', { email: 'a@b.com', password: 'pass' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const call = fetchMock.mock.calls[0][1]
    expect(call.headers.get('X-CSRF-Token')).toBeNull()
  })

  it('login skips CSRF token', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ ok: true }) })
    vi.stubGlobal('fetch', fetchMock)
    await apiClient.post('/api/auth/login', { email: 'a@b.com', password: 'pass' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const call = fetchMock.mock.calls[0][1]
    expect(call.headers.get('X-CSRF-Token')).toBeNull()
  })

  it('rotates an administrator session through the MongoDB JWT refresh endpoint', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        statusText: 'Unauthorized',
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ error: { code: 'INVALID_OR_EXPIRED_TOKEN', message: 'Expired' } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ csrfToken: 'csrf' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ ok: true }),
      })
      .mockResolvedValueOnce({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ data: [] }),
      })
    vi.stubGlobal('fetch', fetchMock)
    await apiClient.get('/api/admin/catalog/products')
    expect(fetchMock.mock.calls[2][0]).toContain('/api/admin/auth/refresh')
    expect(fetchMock.mock.calls[2][1].credentials).toBe('include')
  })

  it('refresh failure does not loop infinitely', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ csrfToken: 'abc' }) })
      .mockResolvedValueOnce({ ok: false, status: 401, statusText: 'Unauthorized' })
      .mockResolvedValueOnce({ ok: true, headers: new Headers({ 'content-type': 'application/json' }), json: async () => ({ csrfToken: 'def' }) })
      .mockResolvedValueOnce({ ok: false, status: 401, statusText: 'Unauthorized' })
    vi.stubGlobal('fetch', fetchMock)
    await expect(apiClient.post('/api/auth/refresh')).rejects.toThrow()
    // CSRF fetch + refresh attempt + CSRF fetch for retry + refresh attempt retry = 4 calls max
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })
})
