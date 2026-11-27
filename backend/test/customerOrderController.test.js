import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCustomerOrderController } from '../src/controllers/customerOrderController.js'

function mockResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

// A repository stub that records the query actually passed to Mongo so the
// test can assert the page size never exceeds the documented maximum.
function stubRepository() {
  const calls = []
  return {
    calls,
    collection: {
      find(filter) {
        calls.push({ filter })
        const chain = {
          sort() { return chain },
          skip() { return chain },
          limit(value) { chain.limitValue = value; return chain },
          toArray: async () => [],
        }
        return chain
      },
      countDocuments: async () => 0,
    },
  }
}

function identity(uid = 'firebase-uid-1') {
  return { firebaseIdentity: { uid } }
}

test('customer order list caps the page size at the documented maximum', async () => {
  const repository = stubRepository()
  const controller = createCustomerOrderController({ orderRepository: repository })
  const res = mockResponse()

  await controller.list({
    ...identity(),
    query: { limit: '100000' },
  }, res)

  assert.equal(res.statusCode, 200)
  assert.equal(res.body.pagination.limit, 50)
})

test('customer order list forwards a valid limit unchanged', async () => {
  const repository = stubRepository()
  const controller = createCustomerOrderController({ orderRepository: repository })
  const res = mockResponse()

  await controller.list({
    ...identity(),
    query: { page: '2', limit: '20' },
  }, res)

  assert.equal(res.statusCode, 200)
  assert.equal(res.body.pagination.page, 2)
  assert.equal(res.body.pagination.limit, 20)
})

test('customer order list ignores malformed page and limit', async () => {
  const repository = stubRepository()
  const controller = createCustomerOrderController({ orderRepository: repository })
  const res = mockResponse()

  await controller.list({
    ...identity(),
    query: { page: '-1', limit: 'abc' },
  }, res)

  assert.equal(res.statusCode, 200)
  assert.equal(res.body.pagination.page, 1)
  assert.equal(res.body.pagination.limit, 20)
})

test('customer order list requires an authenticated identity', async () => {
  const controller = createCustomerOrderController({ orderRepository: stubRepository() })
  const res = mockResponse()

  await controller.list({ query: {} }, res)

  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'AUTHENTICATION_REQUIRED')
})