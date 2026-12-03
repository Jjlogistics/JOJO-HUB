import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getMongoCatalog: vi.fn(),
  getMongoCategories: vi.fn(),
}))

vi.mock('../services/mongoCatalogService', () => ({
  getMongoCatalog: mocks.getMongoCatalog,
  getMongoCategories: mocks.getMongoCategories,
}))

async function importCatalog() {
  return import('./productionMongoCatalog')
}

describe('Production Mongo catalogue (anonymous, auto-initialized)', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
  })

  it('auto-initializes and loads products/categories without requiring authentication', async () => {
    mocks.getMongoCatalog.mockResolvedValue([{ id: 'prod-1', slug: 'prod-1', name: 'Product 1' }])
    mocks.getMongoCategories.mockResolvedValue([{ id: 'cat-1', name: 'Flowers', slug: 'flowers', subcategories: [] }])
    const catalog = await importCatalog()
    await catalog.initializeCatalog()

    await vi.waitFor(() => expect(catalog.getCatalogSnapshot().status).toBe('ready'))

    expect(catalog.catalogProducts).toHaveLength(1)
    expect(catalog.catalogProducts[0].id).toBe('prod-1')
    expect(catalog.catalogCategories).toHaveLength(1)
    expect(catalog.catalogCategories[0].slug).toBe('flowers')
    // Auto-init on import triggers one load; explicit initializeCatalog() must not duplicate it.
    expect(mocks.getMongoCatalog).toHaveBeenCalledTimes(1)
    expect(mocks.getMongoCategories).toHaveBeenCalledTimes(1)
  })

  it('keeps an empty Mongo response empty', async () => {
    mocks.getMongoCatalog.mockResolvedValue([])
    mocks.getMongoCategories.mockResolvedValue([])
    const catalog = await importCatalog()
    await catalog.initializeCatalog()

    await vi.waitFor(() => expect(catalog.getCatalogSnapshot().status).toBe('ready'))

    expect(catalog.catalogProducts).toEqual([])
    expect(catalog.catalogCategories).toEqual([])
  })

  it('sets error state on API failure and supports retry', async () => {
    mocks.getMongoCatalog
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([{ id: 'prod-1', slug: 'prod-1' }])
    mocks.getMongoCategories.mockResolvedValue([{ id: 'cat-1', name: 'Flowers', slug: 'flowers', subcategories: [] }])
    const catalog = await importCatalog()
    // Auto-init ran on import and consumed the first (failing) mock.
    await vi.waitFor(() => expect(catalog.getCatalogSnapshot().status).toBe('error'))

    await catalog.retryCatalogLoad()

    expect(catalog.getCatalogSnapshot()).toMatchObject({
      status: 'ready',
      products: [{ id: 'prod-1', slug: 'prod-1' }],
      categories: [{ id: 'cat-1', name: 'Flowers', slug: 'flowers', subcategories: [] }],
    })
    // One failed auto-init + one forced retry = 2 calls.
    expect(mocks.getMongoCatalog).toHaveBeenCalledTimes(2)
  })

  it('sets auth-required state on authentication errors', async () => {
    const authError = new Error('AUTHENTICATION_REQUIRED')
    authError.code = 'AUTHENTICATION_REQUIRED'
    mocks.getMongoCatalog.mockRejectedValue(authError)
    mocks.getMongoCategories.mockResolvedValue([])
    const catalog = await importCatalog()

    await vi.waitFor(() => expect(catalog.getCatalogSnapshot().status).toBe('auth-required'))
  })

  it('notifies catalogue consumers when state changes', async () => {
    mocks.getMongoCatalog.mockResolvedValue([])
    mocks.getMongoCategories.mockResolvedValue([])
    const catalog = await importCatalog()
    const listener = vi.fn()
    catalog.subscribeCatalog(listener)
    // Force a state transition so the post-subscribe listener is notified.
    await catalog.retryCatalogLoad()

    await vi.waitFor(() => expect(catalog.getCatalogSnapshot().status).toBe('ready'))
    expect(listener).toHaveBeenCalled()
  })

  it('deduplicates concurrent initialization calls', async () => {
    let resolveProducts
    mocks.getMongoCatalog.mockReturnValue(new Promise((r) => { resolveProducts = r }))
    mocks.getMongoCategories.mockResolvedValue([])
    // Import starts auto-init; the in-flight promise is still pending.
    const catalog = await importCatalog()
    const p1 = catalog.initializeCatalog()
    const p2 = catalog.retryCatalogLoad ? Promise.resolve() : null // sanity
    void p2
    resolveProducts([{ id: 'prod-1', slug: 'prod-1' }])
    await p1
    await catalog.initializeCatalog()

    expect(mocks.getMongoCatalog).toHaveBeenCalledTimes(1)
  })
})