import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./apiClient', () => ({
  apiClient: { post: vi.fn(), get: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  resetCsrfToken: vi.fn(),
}))

import { apiClient } from './apiClient'
import { mergeCart } from './cartApiService'

const validCart = (items = []) => ({
  data: { userId: 'u1', revision: 1, items, unavailableItems: [], itemCount: 0, subtotalKobo: 0, currency: 'NGN' },
  unmergedItems: [],
})

describe('cartApiService.mergeCart', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.clearAllMocks())

  it('posts to /api/cart/merge with Idempotency-Key header via apiClient', async () => {
    apiClient.post.mockResolvedValue(validCart())
    await mergeCart([{ productId: 'p1', quantity: 2 }], 'op-123')
    expect(apiClient.post).toHaveBeenCalledWith(
      '/api/cart/merge',
      { items: [{ productId: 'p1', quantity: 2 }] },
      { headers: { 'Idempotency-Key': 'op-123' } },
    )
  })

  it('does not submit client prices or UID fields', async () => {
    apiClient.post.mockResolvedValue(validCart())
    await mergeCart([{ productId: 'p1', quantity: 2 }], 'op-123')
    const body = apiClient.post.mock.calls[0][1]
    expect(body.userId).toBeUndefined()
    expect(body.uid).toBeUndefined()
    expect(body.items[0].unitPriceKobo).toBeUndefined()
    expect(body.items[0].subtotalKobo).toBeUndefined()
  })

  it('preserves backend response structure (data + unmergedItems)', async () => {
    const response = {
      data: { userId: 'u1', revision: 2, items: [{ productId: 'p1', quantity: 5 }], unavailableItems: [], itemCount: 5, subtotalKobo: 50000, currency: 'NGN' },
      unmergedItems: [{ productId: 'p2', quantity: 1, selectedVariants: { Size: 'M' }, personalization: {}, reasonCode: 'PRODUCT_UNAVAILABLE', message: 'x' }],
    }
    apiClient.post.mockResolvedValue(response)
    const result = await mergeCart([{ productId: 'p1', quantity: 2 }], 'op-123')
    expect(result.unmergedItems).toHaveLength(1)
    expect(result.unmergedItems[0].quantity).toBe(1)
    expect(result.data.itemCount).toBe(5)
  })

  it('rejects malformed cart data responses', async () => {
    apiClient.post.mockResolvedValue({ data: { revision: 1, items: [], itemCount: 0, subtotalKobo: 0, currency: 'USD' }, unmergedItems: [] })
    await expect(mergeCart([{ productId: 'p1', quantity: 1 }], 'op-123')).rejects.toMatchObject({ code: 'CART_INVALID_RESPONSE' })
  })

  it('rejects malformed unmergedItems responses without deleting caller-side state', async () => {
    apiClient.post.mockResolvedValue({
      data: { userId: 'u1', revision: 1, items: [], unavailableItems: [], itemCount: 0, subtotalKobo: 0, currency: 'NGN' },
      unmergedItems: [{ reasonCode: 'x' }], // missing productId/quantity
    })
    await expect(mergeCart([{ productId: 'p1', quantity: 1 }], 'op-123')).rejects.toMatchObject({ code: 'CART_INVALID_RESPONSE' })
  })

  it('requires idempotency key', async () => {
    await expect(mergeCart([], '')).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REQUIRED' })
    expect(apiClient.post).not.toHaveBeenCalled()
  })

  it('propagates API errors with status/code/data (for 409/503 handling)', async () => {
    const err = Object.assign(new Error('conflict'), { status: 409, code: 'IDEMPOTENCY_KEY_REUSED', data: { error: { code: 'IDEMPOTENCY_KEY_REUSED' } } })
    apiClient.post.mockRejectedValue(err)
    await expect(mergeCart([{ productId: 'p1', quantity: 1 }], 'op-123')).rejects.toMatchObject({ status: 409, code: 'IDEMPOTENCY_KEY_REUSED' })
  })
})
