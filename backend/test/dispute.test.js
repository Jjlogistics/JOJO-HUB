import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { DisputeService } from '../src/services/disputeService.js'
import { createCustomerDisputeController } from '../src/controllers/customerDisputeController.js'
import { createAdminDisputeController } from '../src/controllers/adminDisputeController.js'
import { requirePermission } from '../src/middleware/rbacMiddleware.js'
import { DISPUTE_STATUSES, DISPUTE_CATEGORIES } from '../src/models/disputeModel.js'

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

function createFakeDisputeRepository() {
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
      if (changes?.$set) Object.assign(doc, changes.$set)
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

const CUSTOMER = 'firebase-customer-1'
const OTHER_CUSTOMER = 'firebase-customer-2'

function customerReq(uid, extra = {}) {
  return { firebaseIdentity: { uid }, body: {}, query: {}, params: {}, ...extra }
}

function orderFor(customerId = CUSTOMER) {
  return { _id: new ObjectId(), customerId, status: 'delivered', paymentStatus: 'paid', totalAmount: 5000 }
}

test('dispute creation records open status, description message and history', async () => {
  const service = new DisputeService({ disputeRepository: createFakeDisputeRepository() })
  const order = orderFor()
  const dispute = await service.create({
    customerId: CUSTOMER,
    orderId: String(order._id),
    category: 'product_quality',
    description: 'The material is not as described.',
    evidence: 'Photos attached in description.',
  })
  assert.equal(dispute.status, 'open')
  assert.equal(dispute.category, 'product_quality')
  assert.equal(dispute.messages.length, 1)
  assert.equal(dispute.messages[0].from, 'customer')
  assert.equal(dispute.history[0].status, 'open')
})

test('dispute creation rejects an invalid category', async () => {
  const service = new DisputeService({ disputeRepository: createFakeDisputeRepository() })
  await assert.rejects(
    () => service.create({ customerId: CUSTOMER, orderId: String(new ObjectId()), category: 'nope', description: 'x' }),
    (err) => err.code === 'VALIDATION_ERROR',
  )
})

test('admin investigation update records status, message and history', async () => {
  const repo = createFakeDisputeRepository()
  const service = new DisputeService({ disputeRepository: repo })
  const created = await service.create({ customerId: CUSTOMER, orderId: String(new ObjectId()), category: 'delivery_issue', description: 'Late' })
  const updated = await service.update(created.id, { status: 'under_investigation', message: 'We are looking into this.' }, 'admin-3')
  assert.equal(updated.status, 'under_investigation')
  assert.equal(updated.messages.at(-1).from, 'admin')
  assert.equal(updated.history.at(-1).status, 'under_investigation')
})

test('admin resolution records resolution text and resolver', async () => {
  const repo = createFakeDisputeRepository()
  const service = new DisputeService({ disputeRepository: repo })
  const created = await service.create({ customerId: CUSTOMER, orderId: String(new ObjectId()), category: 'billing', description: 'Charged twice' })
  const resolved = await service.update(created.id, { status: 'resolved', resolution: 'Duplicate charge reversed.' }, 'admin-5')
  assert.equal(resolved.status, 'resolved')
  assert.equal(resolved.resolution, 'Duplicate charge reversed.')
  assert.equal(resolved.resolvedBy, 'admin-5')
  assert.ok(resolved.resolvedAt)
})

test('customer can add a message to their own dispute', async () => {
  const repo = createFakeDisputeRepository()
  const service = new DisputeService({ disputeRepository: repo })
  const created = await service.create({ customerId: CUSTOMER, orderId: String(new ObjectId()), category: 'service', description: 'Help' })
  const updated = await service.addCustomerMessage(created.id, CUSTOMER, 'Any update?')
  assert.equal(updated.messages.at(-1).from, 'customer')
  assert.equal(updated.messages.at(-1).text, 'Any update?')
})

test('customer cannot message another customer\'s dispute', async () => {
  const repo = createFakeDisputeRepository()
  const service = new DisputeService({ disputeRepository: repo })
  const created = await service.create({ customerId: OTHER_CUSTOMER, orderId: String(new ObjectId()), category: 'service', description: 'Help' })
  await assert.rejects(
    () => service.addCustomerMessage(created.id, CUSTOMER, 'intruding'),
    (err) => err.code === 'NOT_FOUND',
  )
})

test('dispute stats aggregate open and resolved counts', async () => {
  const repo = createFakeDisputeRepository()
  const service = new DisputeService({ disputeRepository: repo })
  const a = await service.create({ customerId: CUSTOMER, orderId: String(new ObjectId()), category: 'other', description: 'a' })
  await service.create({ customerId: CUSTOMER, orderId: String(new ObjectId()), category: 'other', description: 'b' })
  await service.update(a.id, { status: 'resolved', resolution: 'done' }, 'admin-1')
  const stats = await service.stats()
  assert.equal(stats.total, 2)
  assert.equal(stats.open, 1)
  assert.equal(stats.resolved, 1)
})

// ---------- Controllers ----------

test('customer dispute create requires authentication', async () => {
  const controller = createCustomerDisputeController({
    disputeService: new DisputeService({ disputeRepository: createFakeDisputeRepository() }),
    orderRepository: createFakeOrderRepository([]),
  })
  const res = mockResponse()
  await controller.create({ body: {}, query: {}, params: {} }, res)
  assert.equal(res.statusCode, 401)
})

test('customer dispute create fails for an order they do not own', async () => {
  const order = orderFor(OTHER_CUSTOMER)
  const controller = createCustomerDisputeController({
    disputeService: new DisputeService({ disputeRepository: createFakeDisputeRepository() }),
    orderRepository: createFakeOrderRepository([order]),
  })
  const res = mockResponse()
  await controller.create(customerReq(CUSTOMER, { body: { orderId: String(order._id), category: 'other', description: 'x' } }), res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'ORDER_NOT_FOUND')
})

test('customer dispute create succeeds for an owned order', async () => {
  const order = orderFor(CUSTOMER)
  const controller = createCustomerDisputeController({
    disputeService: new DisputeService({ disputeRepository: createFakeDisputeRepository() }),
    orderRepository: createFakeOrderRepository([order]),
  })
  const res = mockResponse()
  await controller.create(customerReq(CUSTOMER, { body: { orderId: String(order._id), category: 'product_quality', description: 'not as described' } }), res)
  assert.equal(res.statusCode, 201)
  assert.equal(res.body.data.status, 'open')
})

test('customer cannot read another customer\'s dispute', async () => {
  const repo = createFakeDisputeRepository()
  const service = new DisputeService({ disputeRepository: repo })
  const created = await service.create({ customerId: OTHER_CUSTOMER, orderId: String(new ObjectId()), category: 'other', description: 'private' })
  const controller = createCustomerDisputeController({ disputeService: service, orderRepository: createFakeOrderRepository([]) })
  const res = mockResponse()
  await controller.get(customerReq(CUSTOMER, { params: { id: created.id } }), res)
  assert.equal(res.statusCode, 404)
  assert.equal(res.body.error.code, 'DISPUTE_NOT_FOUND')
})

test('admin dispute update requires authentication', async () => {
  const controller = createAdminDisputeController({ disputeService: new DisputeService({ disputeRepository: createFakeDisputeRepository() }) })
  const res = mockResponse()
  await controller.update({ params: { id: String(new ObjectId()) }, body: { status: 'resolved' } }, res)
  assert.equal(res.statusCode, 401)
})

test('admin can resolve a dispute through the controller', async () => {
  const repo = createFakeDisputeRepository()
  const service = new DisputeService({ disputeRepository: repo })
  const created = await service.create({ customerId: CUSTOMER, orderId: String(new ObjectId()), category: 'other', description: 'help' })
  const controller = createAdminDisputeController({ disputeService: service })
  const res = mockResponse()
  await controller.update({ admin: { id: 'admin-2' }, params: { id: created.id }, body: { status: 'resolved', resolution: 'fixed' } }, res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.status, 'resolved')
  assert.equal(res.body.resolvedBy, 'admin-2')
})

// ---------- RBAC ----------

function runPermission(permission, admin) {
  return new Promise((resolve) => {
    const req = admin ? { admin } : {}
    const res = mockResponse()
    let called = false
    requirePermission(permission)(req, res, () => { called = true })
    resolve({ called, res })
  })
}

test('RBAC blocks disputes:write for an analyst role', async () => {
  const { called, res } = await runPermission('disputes:write', { role: 'ANALYST' })
  assert.equal(called, false)
  assert.equal(res.statusCode, 403)
})

test('RBAC allows disputes:write for a customer support role', async () => {
  const { called } = await runPermission('disputes:write', { role: 'CUSTOMER_SUPPORT' })
  assert.equal(called, true)
})

test('dispute model exposes the documented statuses and categories', () => {
  assert.deepEqual(DISPUTE_STATUSES, ['open', 'under_investigation', 'awaiting_customer', 'resolved', 'closed'])
  assert.deepEqual(DISPUTE_CATEGORIES, ['product_quality', 'delivery_issue', 'billing', 'service', 'other'])
})