import test from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import {
  TransactionReconciliationService,
  derivePaymentMethod,
} from '../src/services/transactionReconciliationService.js'

// Minimal stateful in-memory repository that mirrors the slice of the
// BaseRepository surface the reconciliation service relies on. It never touches
// MongoDB, so these tests run without a replica set.
function matches(doc, filter = {}) {
  for (const [key, condition] of Object.entries(filter)) {
    if (condition && typeof condition === 'object' && !Array.isArray(condition)) {
      if (Array.isArray(condition.$in)) {
        if (!condition.$in.includes(doc[key])) return false
      } else {
        return false
      }
    } else if (doc[key] !== condition) {
      return false
    }
  }
  return true
}

function createMockRepo(initial = []) {
  const docs = initial.map((doc) => ({ ...doc }))
  return {
    collection: {
      find(filter = {}) {
        const result = docs.filter((doc) => matches(doc, filter)).map((doc) => ({ ...doc }))
        return {
          sort() { return this },
          toArray: async () => result.map((doc) => ({ ...doc })),
        }
      },
      async countDocuments(filter = {}) {
        return docs.filter((doc) => matches(doc, filter)).length
      },
    },
    async findById(id) {
      const found = docs.find((doc) => String(doc._id) === String(id))
      return found ? { ...found } : null
    },
    async findByPaymentId(paymentId) {
      const found = docs.find((doc) => String(doc.paymentId) === String(paymentId))
      return found ? { ...found } : null
    },
    async create(doc) {
      const saved = { ...doc, _id: doc._id || new ObjectId() }
      docs.push(saved)
      return { ...saved }
    },
    async updateById(id, changes) {
      const index = docs.findIndex((doc) => String(doc._id) === String(id))
      if (index === -1) return null
      const set = changes.$set || changes
      docs[index] = { ...docs[index], ...set, updatedAt: new Date() }
      return { ...docs[index] }
    },
    _docs: docs,
  }
}

function buildService({ payments = [], orders = [], users = [], reconciliations = [] } = {}) {
  const paymentRepository = createMockRepo(payments)
  const orderRepository = createMockRepo(orders)
  const userRepository = createMockRepo(users)
  const paymentReconciliationRepository = createMockRepo(reconciliations)
  const logged = []
  const activityLogService = {
    async log(entry) { logged.push(entry) },
  }
  const service = new TransactionReconciliationService({
    paymentRepository,
    orderRepository,
    userRepository,
    paymentReconciliationRepository,
    activityLogService,
  })
  return { service, paymentRepository, orderRepository, userRepository, paymentReconciliationRepository, logged }
}

function makeOrder(overrides = {}) {
  return {
    _id: new ObjectId(),
    orderNumber: 'ORD-1001',
    customerId: 'cust-1',
    totalAmount: 10000,
    paymentStatus: 'paid',
    ...overrides,
  }
}

function makePayment(overrides = {}) {
  return {
    _id: new ObjectId(),
    provider: 'korapay',
    status: 'succeeded',
    amount: 10000,
    currency: 'NGN',
    reference: `ref-${Math.random().toString(36).slice(2)}`,
    createdAt: new Date('2026-01-10T10:00:00.000Z'),
    ...overrides,
  }
}

test('derivePaymentMethod maps providers onto the supported method set', () => {
  assert.equal(derivePaymentMethod({ provider: 'korapay' }), 'card')
  assert.equal(derivePaymentMethod({ provider: 'flutterwave' }), 'card')
  assert.equal(derivePaymentMethod({ method: 'usdt' }), 'usdt')
  assert.equal(derivePaymentMethod({ provider: 'bitcoin' }), 'btc')
  assert.equal(derivePaymentMethod({ provider: 'ethereum' }), 'eth')
  assert.equal(derivePaymentMethod({ provider: 'ngn-bank-transfer' }), 'bank_transfer')
})

test('listTransactions enriches records with method, order and customer data', async () => {
  const order = makeOrder({ totalAmount: 10000, paymentStatus: 'paid' })
  const user = { _id: 'cust-1', email: 'jane@example.com' }
  const payment = makePayment({ orderId: String(order._id), amount: 10000, provider: 'korapay' })
  const { service } = buildService({ payments: [payment], orders: [order], users: [user] })

  const result = await service.listTransactions({ page: 1, limit: 20 })
  assert.equal(result.total, 1)
  assert.equal(result.items.length, 1)
  const item = result.items[0]
  assert.equal(item.method, 'card')
  assert.equal(item.orderNumber, 'ORD-1001')
  assert.equal(item.customerEmail, 'jane@example.com')
  assert.equal(item.expectedAmount, 10000)
  assert.equal(item.amountDelta, 0)
  assert.deepEqual(item.flags, [])
  assert.equal(item.reconciliationStatus, 'pending')
})

test('listTransactions flags amount mismatch and inconsistent status', async () => {
  const order = makeOrder({ totalAmount: 12000, paymentStatus: 'unpaid' })
  const payment = makePayment({ orderId: String(order._id), amount: 9000, status: 'succeeded' })
  const { service } = buildService({ payments: [payment], orders: [order] })

  const result = await service.listTransactions({})
  const item = result.items[0]
  assert.equal(item.amountDelta, -3000)
  assert.ok(item.flags.includes('amount_mismatch'))
  assert.ok(item.flags.includes('inconsistent_status'))
})

test('listTransactions flags missing and duplicate references', async () => {
  const order = makeOrder({ totalAmount: 5000 })
  const dup1 = makePayment({ orderId: String(order._id), reference: 'DUP-1', amount: 5000 })
  const dup2 = makePayment({ orderId: String(order._id), reference: 'DUP-1', amount: 5000 })
  const missing = makePayment({ orderId: String(order._id), reference: undefined, amount: 5000 })
  const { service } = buildService({ payments: [dup1, dup2, missing], orders: [order] })

  const result = await service.listTransactions({ limit: 50 })
  const byRef = new Map(result.items.map((i) => [i.reference, i]))
  assert.ok(byRef.get('DUP-1').flags.includes('duplicate_reference'))
  assert.ok(byRef.get(null).flags.includes('missing_reference'))
})

test('listTransactions searches by reference and order number', async () => {
  const order = makeOrder({ orderNumber: 'ORD-XYZ-9' })
  const payment = makePayment({ orderId: String(order._id), reference: 'SEARCHME-123' })
  const other = makePayment({ reference: 'NO-MATCH' })
  const { service } = buildService({ payments: [payment, other], orders: [order] })

  const byRef = await service.listTransactions({ reference: 'searchme' })
  assert.equal(byRef.total, 1)
  assert.equal(byRef.items[0].reference, 'SEARCHME-123')

  const byOrder = await service.listTransactions({ orderNumber: 'ord-xyz' })
  assert.equal(byOrder.total, 1)
  assert.equal(byOrder.items[0].orderNumber, 'ORD-XYZ-9')
})

test('listTransactions filters by status, method, reconciliation status and date', async () => {
  const order = makeOrder({ totalAmount: 100 })
  const card = makePayment({ orderId: String(order._id), provider: 'korapay', status: 'succeeded', createdAt: new Date('2026-01-10T00:00:00.000Z') })
  const usdt = makePayment({ orderId: String(order._id), method: 'usdt', status: 'failed', createdAt: new Date('2026-02-10T00:00:00.000Z') })
  const { service, paymentReconciliationRepository } = buildService({ payments: [card, usdt], orders: [order] })
  await paymentReconciliationRepository.create({
    paymentId: String(card._id),
    reconciliationStatus: 'matched',
    decision: 'reconciled',
    history: [],
  })

  assert.equal((await service.listTransactions({ status: 'failed' })).total, 1)
  assert.equal((await service.listTransactions({ method: 'usdt' })).total, 1)
  assert.equal((await service.listTransactions({ reconciliationStatus: 'matched' })).total, 1)
  const january = await service.listTransactions({ from: '2026-01-01', to: '2026-01-31' })
  assert.equal(january.total, 1)
  assert.equal(january.items[0].status, 'succeeded')
})

test('listTransactions paginates results', async () => {
  const order = makeOrder({ totalAmount: 100 })
  const payments = Array.from({ length: 5 }, () => makePayment({ orderId: String(order._id) }))
  const { service } = buildService({ payments, orders: [order] })

  const page1 = await service.listTransactions({ page: 1, limit: 2 })
  const page2 = await service.listTransactions({ page: 2, limit: 2 })
  assert.equal(page1.total, 5)
  assert.equal(page1.items.length, 2)
  assert.equal(page2.items.length, 2)
  assert.notEqual(page1.items[0].id, page2.items[0].id)
})

test('getTransaction returns detail with history and no false duplicate flag', async () => {
  const order = makeOrder({ totalAmount: 10000 })
  const payment = makePayment({ orderId: String(order._id), reference: 'UNIQUE-REF', amount: 10000 })
  const { service, paymentReconciliationRepository } = buildService({ payments: [payment], orders: [order] })
  await paymentReconciliationRepository.create({
    paymentId: String(payment._id),
    reconciliationStatus: 'matched',
    decision: 'reconciled',
    reason: 'amounts match',
    history: [{ previousStatus: 'pending', newStatus: 'matched', decision: 'reconciled', reason: 'amounts match', at: new Date() }],
  })

  const detail = await service.getTransaction(String(payment._id))
  assert.equal(detail.reference, 'UNIQUE-REF')
  assert.deepEqual(detail.flags, [], 'unique reference must not be flagged as duplicate in detail view')
  assert.equal(detail.history.length, 1)
  assert.equal(detail.reconciliationStatus, 'matched')
})

test('getTransaction returns null for unknown id', async () => {
  const { service } = buildService({})
  assert.equal(await service.getTransaction(String(new ObjectId())), null)
})

test('stats returns database-derived counts', async () => {
  const order = makeOrder({ totalAmount: 100 })
  const payments = [
    makePayment({ orderId: String(order._id), status: 'succeeded' }),
    makePayment({ orderId: String(order._id), status: 'pending' }),
    makePayment({ orderId: String(order._id), status: 'failed' }),
  ]
  const { service, paymentReconciliationRepository } = buildService({ payments, orders: [order] })
  await paymentReconciliationRepository.create({ paymentId: 'a', reconciliationStatus: 'matched', history: [] })
  await paymentReconciliationRepository.create({ paymentId: 'b', reconciliationStatus: 'resolved', history: [] })
  await paymentReconciliationRepository.create({ paymentId: 'c', reconciliationStatus: 'mismatched', history: [] })
  await paymentReconciliationRepository.create({ paymentId: 'd', reconciliationStatus: 'under_investigation', history: [] })

  const stats = await service.stats()
  assert.equal(stats.total, 3)
  assert.equal(stats.successful, 1)
  assert.equal(stats.pending, 1)
  assert.equal(stats.failed, 1)
  assert.equal(stats.reconciled, 2) // matched + resolved
  assert.equal(stats.unmatched, 1) // mismatched
  assert.equal(stats.underInvestigation, 1)
})

test('recordDecision validates status, decision and reason', async () => {
  const order = makeOrder({ totalAmount: 100 })
  const payment = makePayment({ orderId: String(order._id) })
  const { service } = buildService({ payments: [payment], orders: [order] })

  await assert.rejects(
    () => service.recordDecision(String(payment._id), { status: 'bogus', decision: 'reconciled', reason: 'x' }, 'admin1'),
    (error) => error?.code === 'VALIDATION_ERROR',
  )
  await assert.rejects(
    () => service.recordDecision(String(payment._id), { status: 'matched', decision: 'nope', reason: 'x' }, 'admin1'),
    (error) => error?.code === 'VALIDATION_ERROR',
  )
  await assert.rejects(
    () => service.recordDecision(String(payment._id), { status: 'matched', decision: 'reconciled', reason: '   ' }, 'admin1'),
    (error) => error?.code === 'VALIDATION_ERROR',
  )
})

test('recordDecision throws NOT_FOUND for unknown payment', async () => {
  const { service } = buildService({})
  await assert.rejects(
    () => service.recordDecision(String(new ObjectId()), { status: 'matched', decision: 'reconciled', reason: 'ok' }, 'admin1'),
    (error) => error?.code === 'NOT_FOUND',
  )
})

test('recordDecision creates a reconciliation entry with audit history and logs activity', async () => {
  const order = makeOrder({ totalAmount: 10000, paymentStatus: 'paid' })
  const payment = makePayment({ orderId: String(order._id), amount: 10000 })
  const { service, logged } = buildService({ payments: [payment], orders: [order] })

  const saved = await service.recordDecision(
    String(payment._id),
    { status: 'matched', decision: 'reconciled', reason: 'amounts match order total' },
    'admin1',
  )
  assert.equal(saved.reconciliationStatus, 'matched')
  assert.equal(saved.decision, 'reconciled')
  assert.equal(saved.history.length, 1)
  assert.equal(saved.history[0].previousStatus, 'pending')
  assert.equal(saved.history[0].newStatus, 'matched')
  assert.equal(saved.decidedBy, 'admin1')
  assert.equal(logged.length, 1)
  assert.equal(logged[0].action, 'payment.reconciliation.decision')
})

test('recordDecision appends history without overwriting and de-duplicates identical consecutive decisions', async () => {
  const order = makeOrder({ totalAmount: 10000 })
  const payment = makePayment({ orderId: String(order._id), amount: 10000 })
  const { service } = buildService({ payments: [payment], orders: [order] })

  await service.recordDecision(String(payment._id), { status: 'under_investigation', decision: 'pending_investigation', reason: 'verify with provider' }, 'admin1')
  const second = await service.recordDecision(String(payment._id), { status: 'matched', decision: 'reconciled', reason: 'confirmed' }, 'admin2')
  assert.equal(second.history.length, 2)
  assert.equal(second.history[0].newStatus, 'under_investigation')
  assert.equal(second.history[1].newStatus, 'matched')
  assert.equal(second.history[1].previousStatus, 'under_investigation')

  // Repeating the exact same decision must not append a third entry.
  const third = await service.recordDecision(String(payment._id), { status: 'matched', decision: 'reconciled', reason: 'confirmed' }, 'admin2')
  assert.equal(third.history.length, 2)
})

test('listHistory returns and filters reconciliation audit entries newest-first', async () => {
  const order = makeOrder({ totalAmount: 100 })
  const p1 = makePayment({ orderId: String(order._id) })
  const p2 = makePayment({ orderId: String(order._id) })
  const { service } = buildService({ payments: [p1, p2], orders: [order] })

  await service.recordDecision(String(p1._id), { status: 'matched', decision: 'reconciled', reason: 'ok' }, 'admin1')
  // Distinct timestamps keep the newest-first ordering deterministic.
  await new Promise((resolve) => setTimeout(resolve, 5))
  await service.recordDecision(String(p2._id), { status: 'under_investigation', decision: 'pending_investigation', reason: 'look into it' }, 'admin2')

  const all = await service.listHistory({ page: 1, limit: 20 })
  assert.equal(all.total, 2)
  assert.equal(all.items[0].decision, 'pending_investigation')

  const onlyMatched = await service.listHistory({ status: 'matched' })
  assert.equal(onlyMatched.total, 1)
  assert.equal(onlyMatched.items[0].decision, 'reconciled')

  const byPayment = await service.listHistory({ paymentId: String(p2._id) })
  assert.equal(byPayment.total, 1)
})

test('listInvestigations returns only records under investigation', async () => {
  const order = makeOrder({ totalAmount: 100 })
  const p1 = makePayment({ orderId: String(order._id) })
  const p2 = makePayment({ orderId: String(order._id) })
  const { service } = buildService({ payments: [p1, p2], orders: [order] })

  await service.recordDecision(String(p1._id), { status: 'under_investigation', decision: 'pending_investigation', reason: 'investigate' }, 'admin1')
  await service.recordDecision(String(p2._id), { status: 'matched', decision: 'reconciled', reason: 'ok' }, 'admin1')

  const investigations = await service.listInvestigations({ page: 1, limit: 20 })
  assert.equal(investigations.total, 1)
  assert.equal(investigations.items[0].reconciliationStatus, 'under_investigation')
})

test('constructor requires payment and reconciliation repositories', () => {
  assert.throws(() => new TransactionReconciliationService({}), /paymentRepository is required/)
  assert.throws(
    () => new TransactionReconciliationService({ paymentRepository: createMockRepo([]) }),
    /paymentReconciliationRepository is required/,
  )
})