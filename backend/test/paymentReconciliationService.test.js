import test from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { createPaymentReconciliationService } from '../src/services/paymentReconciliationService.js'

function makeOrder(overrides = {}) {
  const now = new Date()
  const stale = new Date(now.getTime() - 25 * 60 * 60 * 1000) // 25 hours ago
  const recent = new Date(now.getTime() - 10 * 60 * 1000) // 10 minutes ago
  const past = new Date(now.getTime() - 60_000)
  return {
    _id: new ObjectId(),
    customerId: 'customer-1',
    status: 'pending_payment',
    paymentStatus: 'processing',
    expiresAt: past,
    updatedAt: recent,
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
      if (doc.revision !== filter.revision) return { matchedCount: 0, modifiedCount: 0 }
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
        const match =
          (filter.$or || []).some((clause) => {
            if (clause.paymentStatus === 'processing' && clause.updatedAt) {
              return doc.paymentStatus === 'processing' && doc.updatedAt instanceof Date && doc.updatedAt.getTime() <= clause.updatedAt.$lte.getTime()
            }
            if (clause.paymentStatus === 'unpaid' && clause.status && clause.expiresAt) {
              return doc.paymentStatus === 'unpaid' && doc.status === clause.status && doc.expiresAt instanceof Date && doc.expiresAt.getTime() <= clause.expiresAt.$lte.getTime()
            }
            return false
          })
        if (match) results.push({ ...doc })
      }
      results.sort((a, b) => (a.updatedAt || new Date(0)).getTime() - (b.updatedAt || new Date(0)).getTime())
      if (options.limit) results = results.slice(0, options.limit)
      return results
    },
    _toId(id) {
      try { return new ObjectId(id) } catch { return id }
    },
  }
}

test('runBatch flags stale processing orders', async (t) => {
  const stale = new Date(Date.now() - 25 * 60 * 60 * 1000)
  const recent = new Date(Date.now() - 10 * 60 * 1000)
  const orders = [
    makeOrder({ paymentStatus: 'processing', updatedAt: stale }),
    makeOrder({ paymentStatus: 'processing', updatedAt: recent }),
    makeOrder({ paymentStatus: 'paid', updatedAt: stale }),
  ]
  const orderRepository = mockOrderRepository(orders)
  const service = createPaymentReconciliationService({ orderRepository })
  const result = await service.runBatch(10)
  assert.equal(result.scanned, 1)
  assert.equal(result.flagged, 1)
  assert.equal(result.results[0].outcome, 'flagged_for_reconciliation')
})

test('runBatch flags expired unpaid orders', async (t) => {
  const past = new Date(Date.now() - 25 * 60 * 60 * 1000) // 25 hours ago, past the 24h cutoff
  const orders = [makeOrder({ paymentStatus: 'unpaid', expiresAt: past, updatedAt: new Date() })]
  const orderRepository = mockOrderRepository(orders)
  const service = createPaymentReconciliationService({ orderRepository })
  const result = await service.runBatch(10)
  assert.equal(result.scanned, 1)
  assert.equal(result.flagged, 1)
})

test('reconcileOrder returns not_found for missing order', async (t) => {
  const orderRepository = mockOrderRepository([])
  const service = createPaymentReconciliationService({ orderRepository })
  const result = await service.reconcileOrder(new ObjectId())
  assert.equal(result.outcome, 'not_found')
})

test('reconcileOrder returns concurrent_modification on stale revision', async (t) => {
  const order = makeOrder({ paymentStatus: 'processing', updatedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) })
  order.revision = 5
  const orderRepository = mockOrderRepository([order])
  const originalUpdateOne = orderRepository.collection.updateOne.bind(orderRepository.collection)
  orderRepository.collection.updateOne = async (filter, update) => {
    if (filter.revision === 5) return { matchedCount: 0, modifiedCount: 0 }
    return originalUpdateOne(filter, update)
  }
  const service = createPaymentReconciliationService({ orderRepository })
  const result = await service.reconcileOrder(order._id)
  assert.equal(result.outcome, 'concurrent_modification')
})

test('reconcileOrder returns no_action_needed for recent orders', async (t) => {
  const order = makeOrder({ paymentStatus: 'processing', updatedAt: new Date() })
  const orderRepository = mockOrderRepository([order])
  const service = createPaymentReconciliationService({ orderRepository })
  const result = await service.reconcileOrder(order._id)
  assert.equal(result.outcome, 'no_action_needed')
})

test('isStale returns false for non-reconciliation statuses', async (t) => {
  const service = createPaymentReconciliationService({ orderRepository: mockOrderRepository([]) })
  assert.equal(service.isStale({ paymentStatus: 'paid' }), false)
  assert.equal(service.isStale({ paymentStatus: 'failed' }), false)
  assert.equal(service.isStale({ paymentStatus: 'processing' }), false)
})

test('batchSize validation rejects invalid values', async (t) => {
  assert.throws(() => createPaymentReconciliationService({ orderRepository: mockOrderRepository([]), batchSize: 0 }))
  assert.throws(() => createPaymentReconciliationService({ orderRepository: mockOrderRepository([]), batchSize: 501 }))
})

test('missing orderRepository throws', async (t) => {
  assert.throws(() => createPaymentReconciliationService({}))
})
