import { beforeEach, describe, expect, it, vi } from 'vitest'

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))

vi.mock('./apiClient', () => ({
  apiClient: { get, post },
}))

import {
  getSupplierProductDetails,
  importSupplierProduct,
  searchSupplierProducts,
} from './supplierService'

describe('AliExpress supplier data mapping', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('returns API products with image, variant, category, and brand fields for the UI', async () => {
    const images = [{ url: 'https://images.example.test/product.jpg' }]
    const variants = [{ supplierVariantId: 'variant-1', supplierSku: 'SKU-1' }]
    get.mockResolvedValue({
      data: [{
        supplierProductId: 'supplier-product-1',
        images,
        variants,
        category: 'Home',
        brand: 'Example',
      }],
      pagination: { page: 1, limit: 20 },
    })

    const result = await searchSupplierProducts({ keywords: '  lamp  ' })

    expect(get).toHaveBeenCalledWith('/api/admin/aliexpress/search?keywords=lamp&page=1&limit=20')
    expect(result.products[0]).toMatchObject({
      supplierProductId: 'supplier-product-1',
      supplierImages: images,
      supplierVariants: variants,
      supplierCategory: 'Home',
      supplierBrand: 'Example',
    })
    expect(result.pagination).toEqual({ page: 1, limit: 20 })
  })

  it('normalizes product detail data and rejects malformed search responses', async () => {
    get.mockResolvedValue({
      data: {
        supplierProductId: 'supplier-product-1',
        images: [{ url: 'https://images.example.test/detail.jpg' }],
        variants: [],
        category: 'Home',
        brand: 'Example',
      },
    })
    const { product } = await getSupplierProductDetails({ supplierProductId: 'supplier-product-1' })
    expect(product.supplierImages).toEqual([{ url: 'https://images.example.test/detail.jpg' }])
    expect(product.supplierCategory).toBe('Home')

    get.mockResolvedValue({ data: {} })
    await expect(searchSupplierProducts({ keywords: 'lamp' }))
      .rejects.toThrow('AliExpress search returned an invalid product list.')
  })

  it('sends draft data without requiring the frontend to create a Mongo product ID', async () => {
    post.mockResolvedValue({ data: { id: '65f00a9f6b6f2f47a620abcd', status: 'draft' } })
    const productData = { name: 'Pendant', variants: [] }

    await importSupplierProduct({
      supplierProductId: 'supplier-product-1',
      product: productData,
    })

    expect(post).toHaveBeenCalledWith('/api/admin/aliexpress/import', {
      supplierProductId: 'supplier-product-1',
      productData,
    })
  })
})
