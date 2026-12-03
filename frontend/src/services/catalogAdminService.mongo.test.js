import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
}))

vi.mock('./apiClient', () => ({
  apiClient: {
    get: mocks.get,
    post: mocks.post,
    put: mocks.put,
  },
}))

describe('MongoDB catalog admin API integration', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.stubEnv('VITE_CATALOG_MODE', 'sandbox')
    vi.stubEnv('VITE_APP_ENV', 'sandbox')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('lists Mongo drafts and pages through API records', async () => {
    mocks.get
      .mockResolvedValueOnce({
        data: [{ id: 'one', status: 'draft' }],
        pagination: { totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [{ id: 'two', status: 'draft' }],
        pagination: { totalPages: 2 },
      })
    const service = await import('./catalogAdminService')
    expect(service.catalogAdminSource).toBe('mongo-api')
    await expect(service.listCatalogRecords()).resolves.toEqual([
      { id: 'one', status: 'draft' },
      { id: 'two', status: 'draft' },
    ])
    expect(mocks.get).toHaveBeenNthCalledWith(2, '/api/admin/catalog/products?page=2&limit=100')
  })

  it('creates and updates drafts through the admin API only in sandbox configuration', async () => {
    mocks.post.mockResolvedValue({ data: { id: 'flower-1', status: 'draft' } })
    mocks.put.mockResolvedValue({ data: { id: 'flower-1', status: 'draft' } })
    const service = await import('./catalogAdminService')
    expect(service.catalogDraftWritesEnabled).toBe(true)
    await service.createCatalogDraft({ id: 'flower-1', name: 'Flowers', slug: 'flowers' })
    await service.updateCatalogDraft({
      id: 'flower-1',
      product: { name: 'Flowers', slug: 'flowers' },
    })
    expect(mocks.post).toHaveBeenCalledWith('/api/admin/catalog/products/drafts', {
      id: 'flower-1', name: 'Flowers', slug: 'flowers',
    })
    expect(mocks.put).toHaveBeenCalledWith('/api/admin/catalog/products/flower-1/drafts', {
      name: 'Flowers', slug: 'flowers',
    })
  })

  it('does not enable Mongo draft writes outside the explicitly configured sandbox', async () => {
    vi.stubEnv('VITE_APP_ENV', 'production')
    vi.resetModules()
    const service = await import('./catalogAdminService')
    expect(service.catalogDraftWritesEnabled).toBe(false)
    await expect(service.createCatalogDraft({ id: 'flower-1', name: 'Flowers', slug: 'flowers' }))
      .rejects.toMatchObject({ code: 'catalog/sandbox-only' })
    expect(mocks.post).not.toHaveBeenCalled()
  })
})
