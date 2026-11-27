import test from 'node:test'
import assert from 'node:assert/strict'
import { createAdminOrderController } from '../src/controllers/adminOrderController.js'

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

function createCapturingRepository() {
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

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

test('admin order search treats the term as a literal substring, not a regex', async () => {
  const { repository, state } = createCapturingRepository()
  const controller = createAdminOrderController({ orderRepository: repository })
  const res = mockResponse()

  await controller.list({ query: { search: '.*' } }, res)

  assert.equal(res.statusCode, 200)
  const pattern = state.filter.$or[0].id.$regex
  assert.equal(pattern, escapeRegExp('.*'))
  assert.ok(pattern.includes('\\.'), 'dot must be escaped so it cannot act as a wildcard')
  assert.ok(pattern.includes('\\*'), 'star must be escaped so it cannot act as a quantifier')
  assert.equal(state.filter.$or[0].id.$options, 'i')
  assert.equal(state.filter.$or[1].customerId.$regex, pattern)
})

test('admin order search is bounded to 100 characters', async () => {
  const { repository, state } = createCapturingRepository()
  const controller = createAdminOrderController({ orderRepository: repository })
  const longTerm = 'a'.repeat(250)

  await controller.list({ query: { search: longTerm } }, mockResponse())

  const pattern = state.filter.$or[0].id.$regex
  assert.equal(pattern.length, 100)
})

test('admin order list caps the page limit at the maximum of 50', async () => {
  const { repository } = createCapturingRepository()
  let capturedLimit = null
  const originalFind = repository.collection.find
  repository.collection.find = (filter) => {
    const chain = {
      sort() { return chain },
      skip() { return chain },
      limit(value) { capturedLimit = value; return chain },
      async toArray() { return [] },
    }
    return chain
  }
  const controller = createAdminOrderController({ orderRepository: repository })

  await controller.list({ query: { limit: '500' } }, mockResponse())

  assert.equal(capturedLimit, 50)
  assert.equal(typeof originalFind, 'function')
})