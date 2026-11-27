import test from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { createAdminOrderController } from '../src/controllers/adminOrderController.js'
import { createCustomerOrderController } from '../src/controllers/customerOrderController.js'

function mockResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

function mockReq({ query = {}, params = {}, body = {}, admin = { id: 'admin1', email: 'admin@example.com' }, firebaseIdentity } = {}) {
  return { query, params, body, admin, firebaseIdentity, ip: '127.0.0.1', get: () => 'test-agent' }
}

// A capturing repository that records the filter passed to find() and returns
// an empty page. Mirrors the chain used by the controller.
function capturingRepository() {
  const state = { filter: null }
  const collection = {
    find(filter) {
      state.filter = filter
      const chain = {
        sort() { return chain },
        skip() { return chain },
        limit() { return chain },
        async toArray() { return [] },
      }
      return chain
    },
    async countDocuments() { return 0 },
  }
  return { repository: { collection }, state }
}

test('admin order search matches order number and resolves customer email', async () => {
  const { repository, state } = capturingRepository()
  const userRepository = {
    collection: {
      find() {
        return { limit() { return { async toArray() { return [{ firebaseUid: 'cust-1' }] } } } }
      },
    },
  }
  const controller = createAdminOrderController({ orderRepository: repository, userRepository })
  await controller.list(mockReq({ query: { search: 'ORD-123' } }), mockResponse())

  const or = state.filter.$or
  assert.ok(or.some((clause) => clause.orderNumber), 'search must include orderNumber')
  assert.ok(or.some((clause) => clause.customerId && clause.customerId.$in), 'search must resolve customer ids by email')
  assert.deepEqual(or.find((c) => c.customerId && c.customerId.$in).customerId.$in, ['cust-1'])
})

test('admin order list applies date and country filters', async () => {
  const { repository, state } = capturingRepository()
  const controller = createAdminOrderController({ orderRepository: repository })
  await controller.list(mockReq({ query: { from: '2026-01-01', to: '2026-01-31', country: 'NG' } }), mockResponse())

  assert.equal(state.filter['deliveryAddress.country'], 'NG')
  assert.ok(state.filter.createdAt.$gte instanceof Date)
  assert.ok(state.filter.createdAt.$lte instanceof Date)
  // End-of-day boundary for a date-only `to`.
  assert.equal(state.filter.createdAt.$lte.getHours(), 23)
})

test('admin order stats are derived from database counts', async () => {
  const docs = [
    { status: 'pending_payment', paymentStatus: 'unpaid' },
    { status: 'paid', paymentStatus: 'paid' },
    { status: 'processing', paymentStatus: 'paid' },
    { status: 'delivered', paymentStatus: 'paid' },
    { status: 'cancelled', paymentStatus: 'cancelled' },
  ]
  const collection = {
    async countDocuments(filter = {}) {
      if (Object.keys(filter).length === 0) return docs.length
      return docs.filter((d) => Object.entries(filter).every(([k, v]) => d[k] === v)).length
    },
  }
  const controller = createAdminOrderController({ orderRepository: { collection } })
  const res = mockResponse()
  await controller.stats(mockReq(), res)

  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.total, 5)
  assert.equal(res.body.data.pending, 1)
  assert.equal(res.body.data.confirmed, 1)
  assert.equal(res.body.data.processing, 1)
  assert.equal(res.body.data.delivered, 1)
  assert.equal(res.body.data.cancelled, 1)
  assert.equal(res.body.data.paymentPending, 1)
})

test('admin order detail aggregates payments, refunds, disputes, customer and suppliers', async () => {
  const orderId = new ObjectId()
  const order = {
    _id: orderId,
    orderNumber: 'ORD-9',
    customerId: 'cust-1',
    status: 'delivered',
    paymentStatus: 'paid',
    items: [{ productId: 'prod-1', name: 'Widget', quantity: 2, unitPriceKobo: 500 }],
    statusHistory: [{ previousStatus: 'processing', newStatus: 'shipped', at: new Date() }],
  }
  const repository = { collection: { findOne: async () => order } }
  const paymentRepository = { collection: { find: () => ({ sort: () => ({ toArray: async () => [{ _id: new ObjectId(), amount: 1000, status: 'succeeded' }] }) }) } }
  const refundRepository = { collection: { find: () => ({ sort: () => ({ toArray: async () => [{ _id: new ObjectId(), status: 'approved' }] }) }) } }
  const disputeRepository = { collection: { find: () => ({ sort: () => ({ toArray: async () => [{ _id: new ObjectId(), status: 'open' }] }) }) } }
  const userRepository = { findByFirebaseUid: async () => ({ _id: new ObjectId(), email: 'jane@example.com' }) }
  const supplierProductRepository = { findByProduct: async () => [{ supplierId: 'sup-1', productId: 'prod-1' }] }

  const controller = createAdminOrderController({
    orderRepository: repository,
    paymentRepository,
    refundRepository,
    disputeRepository,
    userRepository,
    supplierProductRepository,
  })
  const res = mockResponse()
  await controller.get(mockReq({ params: { orderId: orderId.toHexString() } }), res)

  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.payments.length, 1)
  assert.equal(res.body.data.refunds.length, 1)
  assert.equal(res.body.data.disputes.length, 1)
  assert.equal(res.body.data.customer.email, 'jane@example.com')
  assert.equal(res.body.data.supplierAssociations['prod-1'].length, 1)
  assert.equal(res.body.data.statusHistory.length, 1)
})

test('admin order update appends an immutable status history entry', async () => {
  const orderId = new ObjectId()
  let stored = {
    _id: orderId,
    status: 'paid',
    paymentStatus: 'paid',
    revision: 0,
    statusHistory: [],
  }
  const collection = {
    async findOne() { return stored },
    async updateOne(filter, update) {
      if (filter.revision !== stored.revision) return { matchedCount: 0 }
      const set = update.$set || {}
      const { revision, ...rest } = set
      stored = { ...stored, ...rest, revision }
      if (update.$push?.statusHistory) {
        stored.statusHistory = [...(stored.statusHistory || []), update.$push.statusHistory]
      }
      return { matchedCount: 1 }
    },
  }
  const controller = createAdminOrderController({ orderRepository: { collection } })
  const res = mockResponse()
  await controller.update(
    mockReq({ params: { orderId: orderId.toHexString() }, body: { status: 'processing', notes: 'shipped today' } }),
    res,
  )

  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.status, 'processing')
  assert.equal(res.body.data.statusHistory.length, 1)
  const entry = res.body.data.statusHistory[0]
  assert.equal(entry.previousStatus, 'paid')
  assert.equal(entry.newStatus, 'processing')
  assert.equal(entry.adminId, 'admin1')
  assert.equal(entry.reason, 'shipped today')
  assert.ok(entry.at instanceof Date)
})

test('admin order update rejects invalid transitions and payment status changes', async () => {
  const orderId = new ObjectId()
  const stored = { _id: orderId, status: 'processing', paymentStatus: 'paid', revision: 0 }
  const controller = createAdminOrderController({ orderRepository: { collection: { findOne: async () => stored } } })

  const invalid = mockResponse()
  await controller.update(mockReq({ params: { orderId: orderId.toHexString() }, body: { status: 'paid' } }), invalid)
  assert.equal(invalid.statusCode, 400)
  assert.equal(invalid.body.error.code, 'INVALID_ORDER_TRANSITION')

  const paymentChange = mockResponse()
  await controller.update(mockReq({ params: { orderId: orderId.toHexString() }, body: { paymentStatus: 'paid' } }), paymentChange)
  assert.equal(paymentChange.statusCode, 400)
})

test('customer order list is scoped to the authenticated customer', async () => {
  let capturedFilter = null
  const repository = {
    collection: {
      find(filter) {
        capturedFilter = filter
        const chain = { sort() { return chain }, skip() { return chain }, limit() { return chain }, async toArray() { return [] } }
        return chain
      },
      async countDocuments() { return 0 },
    },
  }
  const controller = createCustomerOrderController({ orderRepository: repository })
  const res = mockResponse()
  await controller.list(mockReq({ firebaseIdentity: { uid: 'cust-1' }, query: {} }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(capturedFilter.customerId, 'cust-1')
})

test('customer order detail cannot access another customer\'s order', async () => {
  const repository = { collection: { findOne: async () => null } }
  const controller = createCustomerOrderController({ orderRepository: repository })
  const res = mockResponse()
  await controller.get(mockReq({ firebaseIdentity: { uid: 'cust-1' }, params: { orderId: new ObjectId().toHexString() } }), res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'ORDER_NOT_FOUND')
})

test('customer order detail requires authentication', async () => {
  const controller = createCustomerOrderController({ orderRepository: { collection: { findOne: async () => null } } })
  const res = mockResponse()
  await controller.get(mockReq({ params: { orderId: new ObjectId().toHexString() } }), res)
  assert.equal(res.statusCode, 401)
})