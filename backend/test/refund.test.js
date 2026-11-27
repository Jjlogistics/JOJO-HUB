import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { RefundService } from '../src/services/refundService.js'
import { createCustomerRefundController } from '../src/controllers/customerRefundController.js'
import { createAdminRefundController } from '../src/controllers/adminRefundController.js'
import { requirePermission } from '../src/middleware/rbacMiddleware.js'
import { REFUND_STATUSES, REFUND_REASONS } from '../src/models/refundModel.js'

function mockResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, value]) => {
    if (value && typeof value === 'object' && Array.isArray(value.$in)) return value.$in.includes(doc[key])
    return doc[key] === value
  })
}

// In-memory repository that mirrors the BaseRepository surface used by the
// refund service and controllers (find/create/findById/updateById/countDocuments).
function createFakeRefundRepository() {
  const docs = []
  let counter = 0
  const sortNewest = (list) => list.slice().sort((a, b) => (b.createdAt?.getTime?.() || 0) - (a.createdAt?.getTime?.() || 0))
  return {
    docs,
    collection: {
      find(filter = {}) {
        const chain = {
          sort() { return chain },
          skip() { return chain },
          limit() { return chain },
          async toArray() { return sortNewest(docs.filter((d) => matches(d, filter))) },
        }
        return chain
      },
      async countDocuments(filter = {}) { return docs.filter((d) => matches(d, filter)).length },
    },
    async create(doc) { counter += 1; const stored = { ...doc, _id: new ObjectId().toHexString() }; docs.push(stored); return stored },
    async findById(id) { return docs.find((d) => String(d._id) === String(id)) || null },
    async findByCustomer(customerId) { return sortNewest(docs.filter((d) => d.customerId === customerId)) },
    async findByOrder(orderId) { return docs.filter((d) => d.orderId === orderId) },
    async updateById(id, changes) {
      const doc = docs.find((d) => String(d._id) === String(id))
      if (!doc) return null
      const payload = changes?.$set ?? changes
      Object.assign(doc, { ...payload, updatedAt: new Date() })
      return doc
    },
  }
}

function createFakeOrderRepository(orders) {
  return {
    collection: {
      async findOne(filter = {}) {
        return orders.find((o) => String(o._id) === String(filter._id) && o.customerId === filter.customerId) || null
      },
    },
  }
}

function customerReq(uid, extra = {}) {
  return { firebaseIdentity: { uid }, body: {}, query: {}, params: {}, ...extra }
}

const CUSTOMER = 'firebase-customer-1'
const OTHER_CUSTOMER = 'firebase-customer-2'

function deliveredOrder(overrides = {}) {
  return {
    _id: new ObjectId(),
    customerId: CUSTOMER,
    status: 'delivered',
    paymentStatus: 'paid',
    totalAmount: 5000,
    orderNumber: 'ORD-12345678',
    ...overrides,
  }
}

test('refund request creation records requested status and initial history', async () => {
  const service = new RefundService({ refundRepository: createFakeRefundRepository() })
  const order = deliveredOrder()
  const refund = await service.createRefundRequest({
    customerId: CUSTOMER,
    orderId: String(order._id),
    reason: 'damaged_product',
    explanation: 'The vase arrived shattered.',
  })
  assert.equal(refund.status, 'requested')
  assert.equal(refund.reason, 'damaged_product')
  assert.equal(refund.history.length, 1)
  assert.equal(refund.history[0].status, 'requested')
  assert.ok(refund.id)
})

test('refund creation rejects an invalid reason', async () => {
  const service = new RefundService({ refundRepository: createFakeRefundRepository() })
  await assert.rejects(
    () => service.createRefundRequest({ customerId: CUSTOMER, orderId: String(new ObjectId()), reason: 'not_a_reason', explanation: 'x' }),
    (err) => err.code === 'VALIDATION_ERROR',
  )
})

test('duplicate active refund request for the same order is prevented', async () => {
  const repo = createFakeRefundRepository()
  const service = new RefundService({ refundRepository: repo })
  const orderId = String(new ObjectId())
  await service.createRefundRequest({ customerId: CUSTOMER, orderId, reason: 'other', explanation: 'first' })
  await assert.rejects(
    () => service.createRefundRequest({ customerId: CUSTOMER, orderId, reason: 'other', explanation: 'second' }),
    (err) => err.code === 'DUPLICATE_REFUND',
  )
})

test('a rejected refund does not block a new request for the same order', async () => {
  const repo = createFakeRefundRepository()
  const service = new RefundService({ refundRepository: repo })
  const orderId = String(new ObjectId())
  const first = await service.createRefundRequest({ customerId: CUSTOMER, orderId, reason: 'other', explanation: 'first' })
  await service.updateStatus(first.id, { status: 'rejected', adminNotes: 'Insufficient evidence' }, 'admin-1')
  const second = await service.createRefundRequest({ customerId: CUSTOMER, orderId, reason: 'damaged_product', explanation: 'again' })
  assert.equal(second.status, 'requested')
  assert.notEqual(second.id, first.id)
})

test('admin approval records decision metadata and appends immutable history', async () => {
  const repo = createFakeRefundRepository()
  const service = new RefundService({ refundRepository: repo })
  const created = await service.createRefundRequest({ customerId: CUSTOMER, orderId: String(new ObjectId()), reason: 'other', explanation: 'help' })
  const updated = await service.updateStatus(created.id, { status: 'approved', adminNotes: 'Approved as a goodwill gesture.' }, 'admin-42')
  assert.equal(updated.status, 'approved')
  assert.equal(updated.decisionBy, 'admin-42')
  assert.ok(updated.decisionAt)
  assert.equal(updated.history.length, 2)
  assert.equal(updated.history[1].status, 'approved')
  assert.equal(updated.history[1].by, 'admin-42')
})

test('admin rejection requires a valid status and stores explanation', async () => {
  const repo = createFakeRefundRepository()
  const service = new RefundService({ refundRepository: repo })
  const created = await service.createRefundRequest({ customerId: CUSTOMER, orderId: String(new ObjectId()), reason: 'other', explanation: 'help' })
  const updated = await service.updateStatus(created.id, { status: 'rejected', adminNotes: 'Outside policy window.' }, 'admin-7')
  assert.equal(updated.status, 'rejected')
  assert.equal(updated.adminNotes, 'Outside policy window.')
})

test('admin status update rejects an invalid status value', async () => {
  const repo = createFakeRefundRepository()
  const service = new RefundService({ refundRepository: repo })
  const created = await service.createRefundRequest({ customerId: CUSTOMER, orderId: String(new ObjectId()), reason: 'other', explanation: 'help' })
  await assert.rejects(
    () => service.updateStatus(created.id, { status: 'not_real' }, 'admin-1'),
    (err) => err.code === 'VALIDATION_ERROR',
  )
})

test('refund stats aggregate counts by status', async () => {
  const repo = createFakeRefundRepository()
  const service = new RefundService({ refundRepository: repo })
  const a = await service.createRefundRequest({ customerId: CUSTOMER, orderId: String(new ObjectId()), reason: 'other', explanation: 'a' })
  await service.createRefundRequest({ customerId: CUSTOMER, orderId: String(new ObjectId()), reason: 'other', explanation: 'b' })
  await service.updateStatus(a.id, { status: 'approved' }, 'admin-1')
  const stats = await service.stats()
  assert.equal(stats.total, 2)
  assert.equal(stats.approved, 1)
  assert.equal(stats.pending, 1)
  assert.equal(stats.rejected, 0)
})

// ---------- Controller: eligibility & ownership ----------

test('customer create is rejected for a non-delivered order', async () => {
  const order = deliveredOrder({ status: 'shipped' })
  const controller = createCustomerRefundController({
    refundService: new RefundService({ refundRepository: createFakeRefundRepository() }),
    orderRepository: createFakeOrderRepository([order]),
  })
  const res = mockResponse()
  await controller.create(customerReq(CUSTOMER, { body: { orderId: String(order._id), reason: 'other', explanation: 'x' } }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'ORDER_NOT_ELIGIBLE')
})

test('customer create is rejected for an unpaid order', async () => {
  const order = deliveredOrder({ paymentStatus: 'unpaid' })
  const controller = createCustomerRefundController({
    refundService: new RefundService({ refundRepository: createFakeRefundRepository() }),
    orderRepository: createFakeOrderRepository([order]),
  })
  const res = mockResponse()
  await controller.create(customerReq(CUSTOMER, { body: { orderId: String(order._id), reason: 'other', explanation: 'x' } }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'PAYMENT_NOT_ELIGIBLE')
})

test('customer create rejects an amount exceeding the order total', async () => {
  const order = deliveredOrder({ totalAmount: 5000 })
  const controller = createCustomerRefundController({
    refundService: new RefundService({ refundRepository: createFakeRefundRepository() }),
    orderRepository: createFakeOrderRepository([order]),
  })
  const res = mockResponse()
  await controller.create(customerReq(CUSTOMER, { body: { orderId: String(order._id), reason: 'other', explanation: 'x', amountKobo: 999999 } }), res)
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.error.code, 'AMOUNT_EXCEEDS_ORDER')
})

test('customer cannot create a refund for another customer\'s order', async () => {
  const order = deliveredOrder({ customerId: OTHER_CUSTOMER })
  const controller = createCustomerRefundController({
    refundService: new RefundService({ refundRepository: createFakeRefundRepository() }),
    orderRepository: createFakeOrderRepository([order]),
  })
  const res = mockResponse()
  await controller.create(customerReq(CUSTOMER, { body: { orderId: String(order._id), reason: 'other', explanation: 'x' } }), res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'ORDER_NOT_FOUND')
})

test('customer create succeeds for an eligible delivered, paid order', async () => {
  const order = deliveredOrder()
  const controller = createCustomerRefundController({
    refundService: new RefundService({ refundRepository: createFakeRefundRepository() }),
    orderRepository: createFakeOrderRepository([order]),
  })
  const res = mockResponse()
  await controller.create(customerReq(CUSTOMER, { body: { orderId: String(order._id), reason: 'damaged_product', explanation: 'broken', amountKobo: 5000 } }), res)
  assert.equal(res.statusCode, 201)
  assert.equal(res.body.data.status, 'requested')
  assert.equal(res.body.data.amountKobo, 5000)
})

test('customer create requires authentication', async () => {
  const controller = createCustomerRefundController({
    refundService: new RefundService({ refundRepository: createFakeRefundRepository() }),
    orderRepository: createFakeOrderRepository([]),
  })
  const res = mockResponse()
  await controller.create({ body: {}, query: {}, params: {} }, res)
  assert.equal(res.statusCode, 401)
})

test('customer cannot read another customer\'s refund request', async () => {
  const repo = createFakeRefundRepository()
  const service = new RefundService({ refundRepository: repo })
  const created = await service.createRefundRequest({ customerId: OTHER_CUSTOMER, orderId: String(new ObjectId()), reason: 'other', explanation: 'private' })
  const controller = createCustomerRefundController({ refundService: service, orderRepository: createFakeOrderRepository([]) })
  const res = mockResponse()
  await controller.get(customerReq(CUSTOMER, { params: { id: created.id } }), res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'REFUND_NOT_FOUND')
})

test('customer duplicate submission returns 409', async () => {
  const repo = createFakeRefundRepository()
  const service = new RefundService({ refundRepository: repo })
  const order = deliveredOrder()
  const controller = createCustomerRefundController({ refundService: service, orderRepository: createFakeOrderRepository([order]) })
  const body = { orderId: String(order._id), reason: 'other', explanation: 'x' }
  const first = mockResponse()
  await controller.create(customerReq(CUSTOMER, { body }), first)
  assert.equal(first.statusCode, 201)
  const second = mockResponse()
  await controller.create(customerReq(CUSTOMER, { body }), second)
  assert.equal(second.statusCode, 409)
  assert.equal(second.body.error.code, 'DUPLICATE_REFUND')
})

// ---------- Admin controller ----------

test('admin update requires authentication', async () => {
  const controller = createAdminRefundController({ refundService: new RefundService({ refundRepository: createFakeRefundRepository() }) })
  const res = mockResponse()
  await controller.updateStatus({ params: { id: String(new ObjectId()) }, body: { status: 'approved' } }, res)
  assert.equal(res.statusCode, 401)
})

test('admin can approve a refund through the controller', async () => {
  const repo = createFakeRefundRepository()
  const service = new RefundService({ refundRepository: repo })
  const created = await service.createRefundRequest({ customerId: CUSTOMER, orderId: String(new ObjectId()), reason: 'other', explanation: 'help' })
  const controller = createAdminRefundController({ refundService: service })
  const res = mockResponse()
  await controller.updateStatus({ admin: { id: 'admin-9' }, params: { id: created.id }, body: { status: 'approved', adminNotes: 'ok' } }, res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.status, 'approved')
  assert.equal(res.body.decisionBy, 'admin-9')
})

// ---------- RBAC ----------

function runPermission(permission, admin) {
  return new Promise((resolve) => {
    const req = admin ? { admin } : {}
    const res = mockResponse()
    const next = () => resolve({ next: true, res })
    requirePermission(permission)(req, res, next)
    resolve({ next: false, res })
  })
}

test('RBAC blocks refunds:write for a read-only analyst role', async () => {
  const { next, res } = await runPermission('refunds:write', { role: 'ANALYST' })
  assert.equal(next, false)
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.error.code, 'INSUFFICIENT_PERMISSIONS')
})

test('RBAC allows refunds:write for an admin role', async () => {
  const { next } = await runPermission('refunds:write', { role: 'ADMIN' })
  assert.equal(next, true)
})

test('RBAC requires authentication before permission checks', async () => {
  const { next, res } = await runPermission('refunds:read', null)
  assert.equal(next, false)
  assert.equal(res.statusCode, 401)
})

test('refund model exposes the documented statuses and reasons', () => {
  assert.deepEqual(REFUND_STATUSES, ['requested', 'under_review', 'additional_info_required', 'approved', 'rejected', 'completed'])
  assert.deepEqual(REFUND_REASONS, ['damaged_product', 'wrong_product', 'missing_item', 'significantly_different', 'other'])
})