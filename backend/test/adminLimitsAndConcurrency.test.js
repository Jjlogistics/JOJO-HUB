import test from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { createAdminOrderController } from '../src/controllers/adminOrderController.js'
import { createAdminInventoryController } from '../src/controllers/adminInventoryController.js'

function mockResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }
}

function mockRequest(query = {}, params = {}, body = {}, admin = { id: 'admin1', email: 'a@b.c' }) {
  return { query, params, body, admin, ip: '127.0.0.1', get: () => 'test-agent' }
}

// ---- Admin order list limit cap (F-13) ----

test('admin order list caps limit at 50', async () => {
  let capturedLimit = null
  const collection = {
    find() {
      const chain = {
        sort() { return chain },
        skip() { return chain },
        limit(n) { capturedLimit = n; return chain },
        async toArray() { return [] },
      }
      return chain
    },
    async countDocuments() { return 0 },
  }
  const controller = createAdminOrderController({
    orderRepository: { collection },
  })
  const res = mockResponse()
  await controller.list(mockRequest({ limit: '1000' }), res)
  assert.equal(capturedLimit, 50, 'limit must be capped at 50')
})

// ---- Admin inventory list limit cap (F-13) ----

test('admin inventory list caps limit at 50', async () => {
  let capturedLimit = null
  const collection = {
    find() {
      const chain = {
        sort() { return chain },
        skip() { return chain },
        limit(n) { capturedLimit = n; return chain },
        async toArray() { return [] },
      }
      return chain
    },
    async countDocuments() { return 0 },
  }
  const controller = createAdminInventoryController({
    productRepository: { collection },
    adjustments: { logAdjustment: async () => {} },
  })
  const res = mockResponse()
  await controller.list(mockRequest({ limit: '500' }), res)
  assert.equal(capturedLimit, 50, 'limit must be capped at 50')
})

// ---- Order update concurrency control (F-05) ----

test('admin order update returns 409 on concurrent modification', async () => {
  const orderId = new ObjectId()
  let callCount = 0
  const collection = {
    async findOne() {
      callCount += 1
      // First read returns an order with revision 0
      if (callCount === 1) {
        return { _id: orderId, status: 'pending_payment', paymentStatus: 'unpaid', revision: 0 }
      }
      // Second read (after update attempt) returns updated order
      return { _id: orderId, status: 'cancelled', paymentStatus: 'cancelled', revision: 1 }
    },
    async updateOne(filter, update) {
      // Simulate concurrent modification: the revision doesn't match
      // because another request already bumped it.
      return { matchedCount: 0, modifiedCount: 0 }
    },
  }
  const controller = createAdminOrderController({
    orderRepository: { collection },
  })
  const res = mockResponse()
  await controller.update(
    mockRequest({}, { orderId: orderId.toHexString() }, { status: 'cancelled' }),
    res,
  )
  assert.equal(res.statusCode, 409, 'concurrent modification should return 409')
  assert.equal(res.body.error.code, 'ORDER_CONCURRENT_MODIFICATION')
})

test('admin order update succeeds with matching revision', async () => {
  const orderId = new ObjectId()
  const updatedOrder = {
    _id: orderId,
    status: 'cancelled',
    paymentStatus: 'cancelled',
    revision: 1,
  }
  let findOneCall = 0
  const collection = {
    async findOne() {
      findOneCall += 1
      if (findOneCall === 1) {
        return { _id: orderId, status: 'pending_payment', paymentStatus: 'unpaid', revision: 0 }
      }
      return updatedOrder
    },
    async updateOne() {
      return { matchedCount: 1, modifiedCount: 1 }
    },
  }
  const controller = createAdminOrderController({
    orderRepository: { collection },
  })
  const res = mockResponse()
  await controller.update(
    mockRequest({}, { orderId: orderId.toHexString() }, { status: 'cancelled' }),
    res,
  )
  assert.equal(res.statusCode, 200, 'successful update should return 200')
  assert.equal(res.body.data.status, 'cancelled')
})

test('admin order update sets revision in changes', async () => {
  const orderId = new ObjectId()
  let capturedUpdate = null
  const collection = {
    async findOne() {
      return { _id: orderId, status: 'pending_payment', paymentStatus: 'unpaid', revision: 2 }
    },
    async updateOne(filter, update) {
      capturedUpdate = update
      return { matchedCount: 1, modifiedCount: 1 }
    },
  }
  const controller = createAdminOrderController({
    orderRepository: { collection },
  })
  const res = mockResponse()
  await controller.update(
    mockRequest({}, { orderId: orderId.toHexString() }, { status: 'cancelled' }),
    res,
  )
  assert.equal(capturedUpdate.$set.revision, 3, 'revision must be incremented')
})

test('admin inventory update returns 409 on concurrent modification', async () => {
  const productId = new ObjectId()
  const collection = {
    async findOne() {
      return { _id: productId, inventory: { trackingMode: 'tracked', quantity: 5 }, revision: 2 }
    },
    async updateOne() {
      return { matchedCount: 0, modifiedCount: 0 }
    },
  }
  const controller = createAdminInventoryController({
    productRepository: { collection },
    adjustments: { logAdjustment: async () => {} },
  })
  const res = mockResponse()
  await controller.update(
    mockRequest({}, { id: productId.toHexString() }, { quantity: 6 }),
    res,
  )
  assert.equal(res.statusCode, 409)
  assert.equal(res.body.error.code, 'INVENTORY_CONCURRENT_MODIFICATION')
})

test('admin inventory update normalizes untracked inventory quantity', async () => {
  const productId = new ObjectId()
  let capturedUpdate = null
  const product = { _id: productId, inventory: { trackingMode: 'tracked', quantity: 5 }, revision: 1 }
  const collection = {
    async findOne() { return product },
    async updateOne(filter, update) {
      capturedUpdate = update
      return { matchedCount: 1, modifiedCount: 1 }
    },
  }
  const controller = createAdminInventoryController({
    productRepository: { collection },
    adjustments: { logAdjustment: async () => {} },
  })
  const res = mockResponse()
  await controller.update(
    mockRequest({}, { id: productId.toHexString() }, { trackingMode: 'untracked' }),
    res,
  )
  assert.equal(res.statusCode, 200)
  assert.equal(capturedUpdate.$set['inventory.quantity'], null)
  assert.equal(capturedUpdate.$set.revision, 2)
})
