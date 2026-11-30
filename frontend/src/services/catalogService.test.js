import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { adaptBackendProduct, fetchCatalogProducts } from './catalogService'

function mockFetchOnce(body, ok = true, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok,
    status,
    text: async () => JSON.stringify(body),
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('adaptBackendProduct', () => {
  it('maps the backend projection to the storefront shape', () => {
    const adapted = adaptBackendProduct({
      id: 'abc',
      slug: 'wireless-earbuds',
      name: 'Wireless Earbuds',
      description: 'Great sound',
      category: 'Gadgets',
      categorySlug: 'gadgets',
      catalogPriceKobo: 2500,
      catalogAvailability: { status: 'in-stock' },
      images: [{ url: 'https://img.example.com/a.jpg', altText: 'Earbuds' }],
      variants: [{ id: 'v1', name: 'Colour', required: true, options: [{ id: 'o1', label: 'Black', status: 'active' }] }],
    })
    expect(adapted.slug).toBe('wireless-earbuds')
    expect(adapted.image).toBe('https://img.example.com/a.jpg')
    expect(adapted.catalogPriceKobo).toBe(2500)
    // Kobo converted to naira exactly once (2500 kobo -> 25 naira).
    expect(adapted.samplePrice).toEqual({ amount: 25, currency: 'NGN' })
    expect(adapted.pricing.basePriceNgn).toBe(25)
    expect(adapted.catalogAvailability.status).toBe('in-stock')
    expect(adapted.inventory.status).toBe('in-stock')
    expect(adapted.variants[0].options[0]).toMatchObject({ id: 'o1', label: 'Black', status: 'active' })
    // No supplier cost or private fields leak through.
    expect(adapted.supplierPrice).toBeUndefined()
    expect(adapted.costPriceKobo).toBeUndefined()
  })

  it('marks out-of-stock products and keeps them non-purchasable', () => {
    const adapted = adaptBackendProduct({
      id: 'x', slug: 'x', name: 'X', catalogPriceKobo: 1000,
      catalogAvailability: { status: 'out-of-stock' }, images: [],
    })
    expect(adapted.catalogAvailability.status).toBe('out-of-stock')
    expect(adapted.inventory.quantity).toBe(0)
  })

  it('drops entries without a usable slug or price', () => {
    expect(adaptBackendProduct({ id: 'x', name: 'X' })).toBeNull()
    const noPrice = adaptBackendProduct({ id: 'x', slug: 'x', name: 'X', catalogPriceKobo: null })
    expect(noPrice.catalogPriceKobo).toBeNull()
    expect(noPrice.samplePrice).toBeUndefined()
  })
})

describe('fetchCatalogProducts', () => {
  beforeEach(() => vi.unstubAllGlobals())
  afterEach(() => vi.unstubAllGlobals())

  it('requests the public catalogue endpoint and maps products', async () => {
    const fetchMock = mockFetchOnce({ data: [{ id: 'a', slug: 'a', name: 'A', catalogPriceKobo: 500 }] })
    const items = await fetchCatalogProducts()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const url = fetchMock.mock.calls[0][0]
    expect(url).toContain('/api/catalog/products')
    expect(items).toHaveLength(1)
    expect(items[0].samplePrice).toEqual({ amount: 5, currency: 'NGN' })
  })

  it('returns an empty list when the backend has no products', async () => {
    mockFetchOnce({ data: [] })
    expect(await fetchCatalogProducts()).toEqual([])
  })

  it('throws a coded error on a failed response', async () => {
    mockFetchOnce({ error: { code: 'CATALOGUE_READ_FAILED', message: 'down' } }, false, 500)
    await expect(fetchCatalogProducts()).rejects.toMatchObject({ code: 'CATALOGUE_READ_FAILED' })
  })
})