import test from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { createOrderExpiryService } from '../src/services/orderExpiryService.js'

function makeOrder(overrides = {}) {
  const now = new Date()
  const past = new Date(now.getTime() - 60_000)
  const future = new Date(now.getTime() + 60_000)
  return {
    _id: new ObjectId(),
    customerId: 'customer-1',
    status: 'pending_payment',
    paymentStatus: 'unpaid',
    expiresAt: past,
    inventoryReservationStatus: 'reserved',
    revision: 0,
    ...overrides,
  }
}

function mockCollection(orders) {
  const docs = new Map(orders.map((o) => [String(o._id), { ...o }]))
  return {
    async findOne(filter) {
      if (filter._id) return docs.get(String(filter._id)) || null
      return null
    },
    async updateOne(filter, update) {
      const doc = docs.get(String(filter._id))
      if (!doc) return { matchedCount: 0, modifiedCount: 0 }
      const match =
        doc.status === filter.status &&
        doc.paymentStatus === filter.paymentStatus &&
        doc.revision === filter.revision
      if (!match) return { matchedCount: 0, modifiedCount: 0 }
      const next = { ...doc, ...update.$set }
      docs.set(String(filter._id), next)
      return { matchedCount: 1, modifiedCount: 1 }
    },
  }
}

function mockOrderRepository(orders) {
  const collection = mockCollection(orders)
  const docs = new Map(orders.map((o) => [String(o._id), { ...o }]))
  return {
    collection,
    async findAll(filter, options = {}) {
      const now = new Date()
      let results = []
      for (const doc of docs.values()) {
        if (
          doc.status === filter.status &&
          doc.paymentStatus === filter.paymentStatus &&
          doc.expiresAt instanceof Date &&
          doc.expiresAt.getTime() <= now.getTime()
        ) {
          results.push({ ...doc })
        }
      }
      results.sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime())
      if (options.limit) results = results.slice(0, options.limit)
      return results
    },
    _toId(id) {
      try { return new ObjectId(id) } catch { return id }
    },
  }
}

test('runBatch expires pending unpaid orders past their expiry', async (t) => {
  const past = new Date(Date.now() - 60_000)
  const future = new Date(Date.now() + 60_000)
  const orders = [
    makeOrder({ expiresAt: past }),
    makeOrder({ expiresAt: future }),
    makeOrder({ status: 'paid', paymentStatus: 'paid', expiresAt: past }),
  ]
  const orderRepository = mockOrderRepository(orders)
  const service = createOrderExpiryService({ orderRepository })
  const result = await service.runBatch(10)
  assert.equal(result.scanned, 1)
  assert.equal(result.expired, 1)
  assert.equal(result.results[0].outcome, 'expired')
})

test('runBatch skips orders that are not due', async (t) => {
  const future = new Date(Date.now() + 60_000)
  const orders = [makeOrder({ expiresAt: future })]
  const orderRepository = mockOrderRepository(orders)
  const service = createOrderExpiryService({ orderRepository })
  const result = await service.runBatch(10)
  assert.equal(result.scanned, 0)
  assert.equal(result.expired, 0)
})

test('expireOrder returns concurrent_modification when conditional update matches 0 documents', async (t) => {
  const order = makeOrder()
  order.revision = 5
  const orderRepository = mockOrderRepository([order])
  // Force updateOne to reject revision 5 (simulating another writer already bumped it)
  const originalUpdateOne = orderRepository.collection.updateOne.bind(orderRepository.collection)
  orderRepository.collection.updateOne = async (filter, update) => {
    if (filter.revision === 5) return { matchedCount: 0, modifiedCount: 0 }
    return originalUpdateOne(filter, update)
  }
  const service = createOrderExpiryService({ orderRepository })
  const result = await service.expireOrder(order._id)
  assert.equal(result.outcome, 'concurrent_modification')
})

test('expireOrder returns not_eligible for non-pending_payment orders', async (t) => {
  const order = makeOrder({ status: 'paid', paymentStatus: 'paid' })
  const orderRepository = mockOrderRepository([order])
  const service = createOrderExpiryService({ orderRepository })
  const result = await service.expireOrder(order._id)
  assert.equal(result.outcome, 'not_eligible')
})

test('isOrderExpired matches orderTransitionService semantics', async (t) => {
  const service = createOrderExpiryService({ orderRepository: mockOrderRepository([]) })
  const now = new Date()
  assert.equal(service.isOrderExpired({ status: 'paid', paymentStatus: 'paid' }, now), false)
  assert.equal(service.isOrderExpired({ status: 'pending_payment', paymentStatus: 'paid' }, now), false)
  assert.equal(service.isOrderExpired({ status: 'pending_payment', paymentStatus: 'unpaid' }, now), false)
  assert.equal(service.isOrderExpired({ status: 'pending_payment', paymentStatus: 'unpaid', expiresAt: null }, now), false)
  assert.equal(service.isOrderExpired({ status: 'pending_payment', paymentStatus: 'unpaid', expiresAt: new Date(now.getTime() - 1000) }, now), true)
  assert.equal(service.isOrderExpired({ status: 'pending_payment', paymentStatus: 'unpaid', expiresAt: new Date(now.getTime() + 1000) }, now), false)
})

test('batchSize validation rejects invalid values', async (t) => {
  assert.throws(() => createOrderExpiryService({ orderRepository: mockOrderRepository([]), batchSize: 0 }))
  assert.throws(() => createOrderExpiryService({ orderRepository: mockOrderRepository([]), batchSize: 501 }))
  assert.throws(() => createOrderExpiryService({ orderRepository: mockOrderRepository([]), batchSize: -1 }))
})

test('missing orderRepository throws', async (t) => {
  assert.throws(() => createOrderExpiryService({}))
})
