import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockGet } = vi.hoisted(() => ({
  mockGet: vi.fn(),
}))

vi.mock('./apiClient', () => ({ apiClient: { get: mockGet } }))

import { getCustomerOrderById, getCustomerOrders, initiateKorapayPayment } from './orderService'

describe('getCustomerOrderById Express API contract', () => {
  beforeEach(() => vi.clearAllMocks())

  it('calls the Express API with the requested ID and returns the matching order', async () => {
    const order = { id: 'order-1', status: 'pending_payment' }
    mockGet.mockResolvedValue({ data: order })

    await expect(getCustomerOrderById('order-1')).resolves.toEqual(order)
    expect(mockGet).toHaveBeenCalledWith('/api/customer/orders/order-1')
  })

  it.each(['', null, 42, undefined])('rejects invalid order ID %s before making a call', async (orderId) => {
    await expect(getCustomerOrderById(orderId)).rejects.toMatchObject({ code: 'order/invalid-id' })
    expect(mockGet).not.toHaveBeenCalled()
  })

  it('rejects a response for a different order ID', async () => {
    mockGet.mockResolvedValue({ data: { id: 'another-order' } })
    await expect(getCustomerOrderById('order-1')).rejects.toMatchObject({ code: 'order/invalid-response' })
  })

  it('rejects when response is missing order data', async () => {
    mockGet.mockResolvedValue({ data: null })
    await expect(getCustomerOrderById('order-1')).rejects.toMatchObject({ code: 'order/invalid-response' })
  })

  it('rejects when response order ID does not match requested ID', async () => {
    mockGet.mockResolvedValue({ data: { id: 'different-id' } })
    await expect(getCustomerOrderById('order-1')).rejects.toMatchObject({ code: 'order/invalid-response' })
  })
})

describe('getCustomerOrders Express API contract', () => {
  beforeEach(() => vi.clearAllMocks())

  it('calls the Express API with query params and returns orders', async () => {
    const orders = [{ id: 'order-1', status: 'pending_payment' }]
    mockGet.mockResolvedValue({ data: orders, pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } })

    const result = await getCustomerOrders({ page: 1, limit: 20 })
    expect(result).toEqual(orders)
    expect(mockGet).toHaveBeenCalledWith('/api/customer/orders?page=1&limit=20')
  })

  it('handles empty response', async () => {
    mockGet.mockResolvedValue({ data: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } })

    const result = await getCustomerOrders({ page: 1, limit: 20 })
    expect(result).toEqual([])
  })

  it('rejects invalid pagination response', async () => {
    mockGet.mockResolvedValue({ data: [], pagination: null })
    await expect(getCustomerOrders({})).rejects.toThrow('Customer order response is invalid.')
  })
})

describe('initiateKorapayPayment disabled safeguard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    { orderId: 'order-1', amount: 1234 },
    { orderId: 'order-1', amount: 0 },
    { orderId: 'order-1', amount: Number.MAX_SAFE_INTEGER + 1 },
  ])('refuses payment requests in preview regardless of request data', async (request) => {
    await expect(initiateKorapayPayment(request))
      .rejects.toThrow('Payment processing is disabled.')
  })
})