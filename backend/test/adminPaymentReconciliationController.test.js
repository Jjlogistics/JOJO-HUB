import test from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { createAdminPaymentReconciliationController } from '../src/controllers/adminPaymentReconciliationController.js'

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

test('runReconciliation returns scanned and flagged counts', async (t) => {
  const service = { runBatch: async (limit) => ({ scanned: 8, flagged: 2, results: [] }) }
  const controller = createAdminPaymentReconciliationController({ paymentReconciliationService: service })
  const res = mockResponse()
  await controller.runReconciliation(mockRequest({}, { limit: '10' }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.scanned, 8)
  assert.equal(res.body.data.flagged, 2)
})

test('reconcileOrder returns 404 for not_found', async (t) => {
  const service = { reconcileOrder: async () => ({ outcome: 'not_found', orderId: new ObjectId() }) }
  const controller = createAdminPaymentReconciliationController({ paymentReconciliationService: service })
  const res = mockResponse()
  await controller.reconcileOrder(mockRequest({ orderId: new ObjectId().toHexString() }), res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'ORDER_NOT_FOUND')
})

test('reconcileOrder returns 400 for invalid order ID', async (t) => {
  const service = { reconcileOrder: async () => ({ outcome: 'not_found', orderId: new ObjectId() }) }
  const controller = createAdminPaymentReconciliationController({ paymentReconciliationService: service })
  const res = mockResponse()
  await controller.reconcileOrder(mockRequest({ orderId: 'not-an-id' }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'INVALID_ORDER_ID')
})

test('reconcileOrder returns 200 for flagged outcome', async (t) => {
  const orderId = new ObjectId()
  const service = { reconcileOrder: async () => ({ outcome: 'flagged_for_reconciliation', orderId, reasons: ['payment_processing_stale'], revision: 2 }) }
  const controller = createAdminPaymentReconciliationController({ paymentReconciliationService: service })
  const res = mockResponse()
  await controller.reconcileOrder(mockRequest({ orderId: orderId.toHexString() }), res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.outcome, 'flagged_for_reconciliation')
  assert.equal(res.body.data.revision, 2)
})
