import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ getMongoCatalog: vi.fn() }))

vi.mock('./mongoCatalogService', () => ({
  getMongoCatalog: mocks.getMongoCatalog,
}))

import { getPublicCatalog, getPublicCatalogLoadState } from './publicCatalogService'

describe('public catalog API service', () => {
  beforeEach(() => vi.clearAllMocks())

  it('returns products from the MongoDB-backed API', async () => {
    const products = [{ id: 'public-product', catalogPriceKobo: 12500 }]
    mocks.getMongoCatalog.mockResolvedValue(products)

    await expect(getPublicCatalog()).resolves.toBe(products)
    expect(mocks.getMongoCatalog).toHaveBeenCalledOnce()
  })

  it('propagates backend errors instead of disguising them as empty catalog data', async () => {
    const error = Object.assign(new Error('Catalog unavailable'), { code: 'CATALOG_UNAVAILABLE' })
    mocks.getMongoCatalog.mockRejectedValue(error)

    await expect(getPublicCatalog()).rejects.toBe(error)
  })

  it('reports the API-backed catalog state', () => {
    expect(getPublicCatalogLoadState()).toEqual({ status: 'available' })
  })
})
