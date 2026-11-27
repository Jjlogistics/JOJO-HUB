import test from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { requirePermission } from '../src/middleware/rbacMiddleware.js'
import { hasPermission, ROLE_PERMISSIONS } from '../src/models/adminModel.js'
import { createAdminTransactionReconciliationController } from '../src/controllers/adminTransactionReconciliationController.js'

function mockResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

test('payments permissions are granted to the expected roles', () => {
  assert.equal(hasPermission('SUPER_ADMIN', 'payments:read'), true)
  assert.equal(hasPermission('SUPER_ADMIN', 'payments:write'), true)
  assert.equal(hasPermission('ADMIN', 'payments:read'), true)
  assert.equal(hasPermission('ADMIN', 'payments:write'), true)
  // Read-only roles can monitor but not record decisions.
  assert.equal(hasPermission('ORDER_MANAGER', 'payments:read'), true)
  assert.equal(hasPermission('ORDER_MANAGER', 'payments:write'), false)
  assert.equal(hasPermission('CUSTOMER_SUPPORT', 'payments:read'), true)
  assert.equal(hasPermission('CUSTOMER_SUPPORT', 'payments:write'), false)
  assert.equal(hasPermission('ANALYST', 'payments:read'), true)
  assert.equal(hasPermission('ANALYST', 'payments:write'), false)
  // Product managers have no payment access at all.
  assert.equal(hasPermission('PRODUCT_MANAGER', 'payments:read'), false)
  assert.equal(hasPermission('PRODUCT_MANAGER', 'payments:write'), false)
  assert.ok(ROLE_PERMISSIONS.SUPER_ADMIN.includes('payments:write'))
})

function runPermission(permission, admin) {
  const middleware = requirePermission(permission)
  const res = mockResponse()
  let nextCalled = false
  const req = { admin }
  middleware(req, res, () => { nextCalled = true })
  return { res, nextCalled }
}

test('requirePermission rejects unauthenticated requests with 401', () => {
  const { res, nextCalled } = runPermission('payments:read', undefined)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'AUTHENTICATION_REQUIRED')
  assert.equal(nextCalled, false)
})

test('requirePermission rejects insufficient permissions with 403', () => {
  const { res, nextCalled } = runPermission('payments:write', { role: 'ANALYST', permissions: ['payments:read'] })
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.error.code, 'INSUFFICIENT_PERMISSIONS')
  assert.equal(nextCalled, false)
})

test('requirePermission allows authorized administrators through', () => {
  const { res, nextCalled } = runPermission('payments:write', { role: 'SUPER_ADMIN', permissions: ['payments:write'] })
  assert.equal(nextCalled, true)
  assert.equal(res.statusCode, 200)
})

function makeController(serviceOverrides = {}) {
  const service = {
    stats: async () => ({ total: 0 }),
    listTransactions: async () => ({ items: [], total: 0, page: 1, limit: 20 }),
    getTransaction: async () => null,
    recordDecision: async () => ({}),
    listHistory: async () => ({ items: [], total: 0 }),
    listInvestigations: async () => ({ items: [], total: 0 }),
    ...serviceOverrides,
  }
  return createAdminTransactionReconciliationController({ transactionReconciliationService: service })
}

test('controller rejects requests without an authenticated admin', async () => {
  const controller = makeController()
  const res = mockResponse()
  await controller.list({ query: {}, params: {}, admin: undefined }, res)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('controller validates transaction id on get and decision', async () => {
  const controller = makeController()
  const admin = { id: 'admin1' }

  const getRes = mockResponse()
  await controller.get({ query: {}, params: { id: 'not-an-id' }, admin }, getRes)
  assert.equal(getRes.statusCode, 400)
  assert.equal(getRes.body.error.code, 'INVALID_TRANSACTION_ID')

  const decisionRes = mockResponse()
  await controller.decision({ query: {}, params: { id: 'not-an-id' }, admin, body: {} }, decisionRes)
  assert.equal(decisionRes.statusCode, 400)
  assert.equal(decisionRes.body.error.code, 'INVALID_TRANSACTION_ID')
})

test('controller maps service NOT_FOUND and VALIDATION_ERROR to HTTP codes', async () => {
  const id = new ObjectId().toHexString()
  const admin = { id: 'admin1' }

  const notFoundController = makeController({
    recordDecision: async () => { const e = new Error('missing'); e.code = 'NOT_FOUND'; throw e },
  })
  const notFoundRes = mockResponse()
  await notFoundController.decision({ query: {}, params: { id }, admin, body: {} }, notFoundRes)
  assert.equal(notFoundRes.statusCode, 404)

  const validationController = makeController({
    recordDecision: async () => { const e = new Error('bad'); e.code = 'VALIDATION_ERROR'; e.errors = ['status is invalid']; throw e },
  })
  const validationRes = mockResponse()
  await validationController.decision({ query: {}, params: { id }, admin, body: {} }, validationRes)
  assert.equal(validationRes.statusCode, 400)
  assert.equal(validationRes.body.error.code, 'VALIDATION_ERROR')
  assert.deepEqual(validationRes.body.error.errors, ['status is invalid'])
})

test('controller returns 404 when a transaction does not exist', async () => {
  const controller = makeController({ getTransaction: async () => null })
  const res = mockResponse()
  await controller.get({ query: {}, params: { id: new ObjectId().toHexString() }, admin: { id: 'a' } }, res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'TRANSACTION_NOT_FOUND')
})