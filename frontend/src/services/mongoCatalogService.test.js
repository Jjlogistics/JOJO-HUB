import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./apiClient', () => ({
  apiClient: {
    get: vi.fn(),
  },
}))

import { apiClient } from './apiClient'
import { getMongoCatalog, getMongoCategories, getMongoProduct, searchMongoCatalog } from './mongoCatalogService'

const projection = {
  id: 'mongo-product',
  slug: 'mongo-product',
  name: 'Mongo product',
  description: 'Mongo-backed customer product.',
  category: 'Flowers',
  subcategory: '',
  status: 'published',
  categorySlug: 'flowers',
  images: [{ url: '/products/flower.svg', altText: 'Flowers' }],
  image: '/products/flower.svg',
  variants: [],
  baseCurrency: 'NGN',
  catalogPriceKobo: 10000,
  catalogProjectionVersion: 1,
  catalogAvailability: { status: 'out-of-stock' },
  specialDeliveryType: null,
  deliveryClassification: 'standard',
}

describe('Mongo catalogue service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads public projections through the API', async () => {
    apiClient.get.mockResolvedValue({
      data: [projection],
      pagination: { page: 1, limit: 50, total: 1, totalPages: 1 },
    })
    const products = await getMongoCatalog()
    expect(apiClient.get).toHaveBeenCalledWith('/api/catalog/products?page=1&limit=50')
    expect(products[0].catalogAvailability.status).toBe('out-of-stock')
  })

  it('rejects malformed API responses', async () => {
    apiClient.get.mockResolvedValue({ data: null })
    await expect(getMongoCatalog()).rejects.toThrow(/response is invalid/i)
  })

  it('loads all API pages rather than silently truncating the catalogue', async () => {
    apiClient.get
      .mockResolvedValueOnce({
        data: [projection],
        pagination: { page: 1, limit: 50, total: 51, totalPages: 2 },
      })
      .mockResolvedValueOnce({
        data: [{ ...projection, id: 'mongo-product-2', slug: 'mongo-product-2' }],
        pagination: { page: 2, limit: 50, total: 51, totalPages: 2 },
      })
    const products = await getMongoCatalog()
    expect(apiClient.get).toHaveBeenNthCalledWith(1, '/api/catalog/products?page=1&limit=50')
    expect(apiClient.get).toHaveBeenNthCalledWith(2, '/api/catalog/products?page=2&limit=50')
    expect(products).toHaveLength(2)
  })

  it('searches a single page with validated query params and pagination metadata', async () => {
    apiClient.get.mockResolvedValue({
      products: [projection],
      pagination: { page: 2, limit: 20, total: 25, totalPages: 2, hasNextPage: false, hasPreviousPage: true },
    })
    const result = await searchMongoCatalog({
      page: 2, limit: 20, search: '  rose  ', categorySlug: 'flowers',
      subcategorySlug: 'bouquets', minPriceKobo: 1000, maxPriceKobo: 5000,
      availability: 'in-stock', sort: 'price-asc',
    })
    expect(apiClient.get).toHaveBeenCalledWith(
      '/api/catalog/products?page=2&limit=20&search=rose&categorySlug=flowers&subcategorySlug=bouquets&minPriceKobo=1000&maxPriceKobo=5000&availability=in-stock&sort=price-asc',
    )
    expect(result.products).toHaveLength(1)
    expect(result.pagination).toMatchObject({ page: 2, total: 25, hasNextPage: false, hasPreviousPage: true })
  })

  it('loads only categories with valid API identifiers and slugs', async () => {
    apiClient.get.mockResolvedValue({
      data: [{ id: 'category-1', name: 'Flowers', slug: 'flowers', subcategories: [] }],
    })
    await expect(getMongoCategories()).resolves.toEqual([
      { id: 'category-1', name: 'Flowers', slug: 'flowers', subcategories: [] },
    ])
    expect(apiClient.get).toHaveBeenCalledWith('/api/catalog/categories')
  })

  it('rejects malformed category references rather than inventing fallback categories', async () => {
    apiClient.get.mockResolvedValue({
      data: [{ id: 'category-1', name: 'Flowers', slug: 'Bad Slug', subcategories: [] }],
    })
    await expect(getMongoCategories()).rejects.toThrow(/category response is invalid/i)
  })

  it('retrieves a validated public product by encoded slug or ID', async () => {
    apiClient.get.mockResolvedValue({ data: projection })
    const product = await getMongoProduct('gift box/one')
    expect(apiClient.get).toHaveBeenCalledWith('/api/catalog/products/gift%20box%2Fone')
    expect(product.slug).toBe('mongo-product')
  })
})
