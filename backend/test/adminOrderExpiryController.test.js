import test from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { createAdminOrderExpiryController } from '../src/controllers/adminOrderExpiryController.js'

function mockResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

function mockRequest(params = {}, query = {}, admin = { id: 'admin1', email: 'a@b.c' }) {
  return { query, params, admin, ip: '127.0.0.1', get: () => 'test-agent' }
}

test('runExpiry returns scanned and expired counts', async (t) => {
  const service = {
    runBatch: async (limit) => ({ scanned: 5, expired: 3, results: [] }),
  }
  const controller = createAdminOrderExpiryController({ orderExpiryService: service })
  const res = mockResponse()
  await controller.runExpiry(mockRequest({}, { limit: '10' }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.scanned, 5)
  assert.equal(res.body.data.expired, 3)
})

test('expireOrder returns 404 for not_found', async (t) => {
  const service = { expireOrder: async () => ({ outcome: 'not_found', orderId: new ObjectId() }) }
  const controller = createAdminOrderExpiryController({ orderExpiryService: service })
  const res = mockResponse()
  await controller.expireOrder(mockRequest({ orderId: new ObjectId().toHexString() }), res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'ORDER_NOT_FOUND')
})

test('expireOrder returns 400 for invalid order ID', async (t) => {
  const service = { expireOrder: async () => ({ outcome: 'not_found', orderId: new ObjectId() }) }
  const controller = createAdminOrderExpiryController({ orderExpiryService: service })
  const res = mockResponse()
  await controller.expireOrder(mockRequest({ orderId: 'not-an-id' }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_ORDER_ID')
})

test('expireOrder returns 409 for concurrent_modification', async (t) => {
  const service = { expireOrder: async () => ({ outcome: 'concurrent_modification', orderId: new ObjectId() }) }
  const controller = createAdminOrderExpiryController({ orderExpiryService: service })
  const res = mockResponse()
  await controller.expireOrder(mockRequest({ orderId: new ObjectId().toHexString() }), res)
  assert.equal(res.statusCode, 409)
  assert.equal(res.body.error.code, 'ORDER_CONCURRENT_MODIFICATION')
})

test('expireOrder returns 200 for expired outcome', async (t) => {
  const orderId = new ObjectId()
  const service = { expireOrder: async () => ({ outcome: 'expired', orderId, revision: 3 }) }
  const controller = createAdminOrderExpiryController({ orderExpiryService: service })
  const res = mockResponse()
  await controller.expireOrder(mockRequest({ orderId: orderId.toHexString() }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.outcome, 'expired')
  assert.equal(res.body.data.revision, 3)
})
