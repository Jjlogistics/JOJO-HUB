import { withTimestamps } from '../models/common.js'
import * as model from '../models/paymentReconciliationModel.js'

const MAX_LIMIT = 50

function parsePagination(q = {}) {
  const page = /^[1-9]\d*$/.test(String(q.page || '1')) ? Number(q.page || '1') : 1
  const raw = /^[1-9]\d*$/.test(String(q.limit || '20')) ? Number(q.limit || '20') : 20
  return { page, limit: Math.min(raw, MAX_LIMIT) }
}

function parseDate(value) {
  if (!value || typeof value !== 'string') return null
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date : null
}

// Derive a normalized payment method from a payment record. The existing
// `payments` collection stores a free-form `provider`; this maps it (and an
// optional explicit `method`) onto the supported method set without mutating
// the underlying record.
export function derivePaymentMethod(payment = {}) {
  const raw = String(payment.method || payment.provider || '').toLowerCase()
  if (raw.includes('usdt')) return 'usdt'
  if (raw.includes('btc') || raw.includes('bitcoin')) return 'btc'
  if (raw.includes('eth')) return 'eth'
  if (raw.includes('bank') || raw.includes('transfer') || raw.includes('ngn')) return 'bank_transfer'
  if (raw.includes('card') || raw.includes('korapay') || raw.includes('flutterwave') || raw.includes('stripe')) return 'card'
  return raw || 'unknown'
}

function computeFlags(payment, order, duplicateReferences) {
  const flags = []
  const expected = order && typeof order.totalAmount === 'number' ? order.totalAmount : null
  const recorded = typeof payment.amount === 'number' ? payment.amount : null
  if (expected !== null && recorded !== null && expected !== recorded) flags.push('amount_mismatch')
  if (!payment.reference) {
    flags.push('missing_reference')
  } else if (duplicateReferences.get(payment.reference) > 1) {
    flags.push('duplicate_reference')
  }
  if (order && order.paymentStatus) {
    if (payment.status === 'succeeded' && order.paymentStatus !== 'paid') flags.push('inconsistent_status')
    if (payment.status === 'failed' && order.paymentStatus === 'paid') flags.push('inconsistent_status')
  }
  return flags
}

export class TransactionReconciliationService {
  constructor({
    paymentRepository,
    orderRepository,
    userRepository,
    paymentReconciliationRepository,
    activityLogService,
  } = {}) {
    if (!paymentRepository) throw new Error('paymentRepository is required')
    if (!paymentReconciliationRepository) throw new Error('paymentReconciliationRepository is required')
    this.payments = paymentRepository
    this.orders = orderRepository
    this.users = userRepository
    this.reconciliations = paymentReconciliationRepository
    this.activityLogService = activityLogService
  }

  async _loadPayments() {
    return this.payments.collection.find({}).sort({ createdAt: -1 }).toArray()
  }

  async _loadOrders() {
    if (!this.orders) return []
    return this.orders.collection.find({}).toArray()
  }

  async _loadUsers() {
    if (!this.users) return []
    return this.users.collection.find({}).toArray()
  }

  async _loadReconciliations() {
    return this.reconciliations.collection.find({}).toArray()
  }

  _duplicateReferenceMap(payments) {
    const counts = new Map()
    for (const payment of payments) {
      if (!payment.reference) continue
      counts.set(payment.reference, (counts.get(payment.reference) || 0) + 1)
    }
    return counts
  }

  _enrich(payment, { ordersById, usersById, reconByPayment, duplicateReferences }) {
    const order = payment.orderId ? ordersById.get(String(payment.orderId)) : null
    const customer = payment.customerId
      ? usersById.get(String(payment.customerId))
      : (order && order.customerId ? usersById.get(String(order.customerId)) : null)
    const recon = reconByPayment.get(String(payment._id))
    const expectedAmount = order && typeof order.totalAmount === 'number' ? order.totalAmount : null
    const recordedAmount = typeof payment.amount === 'number' ? payment.amount : null
    return {
      id: String(payment._id),
      paymentId: String(payment._id),
      reference: payment.reference || null,
      method: derivePaymentMethod(payment),
      provider: payment.provider || null,
      status: payment.status || 'pending',
      amount: recordedAmount,
      currency: payment.currency || 'NGN',
      orderId: payment.orderId ? String(payment.orderId) : null,
      orderNumber: order?.orderNumber || null,
      customerId: customer?._id ? String(customer._id) : (payment.customerId ? String(payment.customerId) : null),
      customerEmail: customer?.email || null,
      expectedAmount,
      amountDelta: expectedAmount !== null && recordedAmount !== null ? recordedAmount - expectedAmount : null,
      flags: computeFlags(payment, order, duplicateReferences),
      reconciliationStatus: recon?.reconciliationStatus || 'pending',
      reconciliationId: recon ? String(recon._id) : null,
      decision: recon?.decision || null,
      createdAt: payment.createdAt || null,
    }
  }

  async listTransactions({ page, limit, status, method, reconciliationStatus, reference, orderNumber, from, to } = {}) {
    const { page: p, limit: l } = parsePagination({ page, limit })
    const [payments, orders, users, recons] = await Promise.all([
      this._loadPayments(),
      this._loadOrders(),
      this._loadUsers(),
      this._loadReconciliations(),
    ])
    const ordersById = new Map(orders.map((o) => [String(o._id), o]))
    const usersById = new Map(users.map((u) => [String(u._id), u]))
    const reconByPayment = new Map(recons.map((r) => [String(r.paymentId), r]))
    const duplicateReferences = this._duplicateReferenceMap(payments)

    const fromDate = parseDate(from)
    const toDate = parseDate(to)
    const term = reference ? String(reference).trim().toLowerCase() : ''
    const orderTerm = orderNumber ? String(orderNumber).trim().toLowerCase() : ''

    let enriched = payments.map((payment) => this._enrich(payment, { ordersById, usersById, reconByPayment, duplicateReferences }))

    if (status) enriched = enriched.filter((t) => t.status === status)
    if (method) enriched = enriched.filter((t) => t.method === method)
    if (reconciliationStatus) enriched = enriched.filter((t) => t.reconciliationStatus === reconciliationStatus)
    if (term) {
      enriched = enriched.filter((t) => [t.reference, t.id, t.paymentId]
        .some((v) => String(v ?? '').toLowerCase().includes(term)))
    }
    if (orderTerm) {
      enriched = enriched.filter((t) => [t.orderNumber, t.orderId]
        .some((v) => String(v ?? '').toLowerCase().includes(orderTerm)))
    }
    if (fromDate || toDate) {
      enriched = enriched.filter((t) => {
        if (!t.createdAt) return false
        const created = new Date(t.createdAt)
        if (fromDate && created < fromDate) return false
        if (toDate) {
          const end = new Date(toDate)
          end.setHours(23, 59, 59, 999)
          if (created > end) return false
        }
        return true
      })
    }

    const total = enriched.length
    const skip = (p - 1) * l
    return { items: enriched.slice(skip, skip + l), total, page: p, limit: l }
  }

  async getTransaction(id) {
    const payment = await this.payments.findById(id)
    if (!payment) return null
    const [orders, users, recon] = await Promise.all([
      this._loadOrders(),
      this._loadUsers(),
      this.reconciliations.findByPaymentId(String(payment._id)),
    ])
    const ordersById = new Map(orders.map((o) => [String(o._id), o]))
    const usersById = new Map(users.map((u) => [String(u._id), u]))
    // `_loadPayments()` already includes the target payment; do not prepend it
    // again or its reference would be counted twice and falsely flagged as a
    // duplicate in the detail view.
    const duplicateReferences = this._duplicateReferenceMap(await this._loadPayments())
    const view = this._enrich(payment, {
      ordersById,
      usersById,
      reconByPayment: new Map(recon ? [[String(recon.paymentId), recon]] : []),
      duplicateReferences,
    })
    return {
      ...view,
      history: Array.isArray(recon?.history) ? recon.history : [],
      reconciliationReason: recon?.reason || null,
    }
  }

  async stats() {
    const [total, successful, pending, failed, reconciled, unmatched, underInvestigation] = await Promise.all([
      this.payments.collection.countDocuments({}),
      this.payments.collection.countDocuments({ status: 'succeeded' }),
      this.payments.collection.countDocuments({ status: 'pending' }),
      this.payments.collection.countDocuments({ status: 'failed' }),
      this.reconciliations.collection.countDocuments({ reconciliationStatus: { $in: ['matched', 'resolved'] } }),
      this.reconciliations.collection.countDocuments({ reconciliationStatus: 'mismatched' }),
      this.reconciliations.collection.countDocuments({ reconciliationStatus: 'under_investigation' }),
    ])
    return { total, successful, pending, failed, reconciled, unmatched, underInvestigation }
  }

  async recordDecision(paymentId, data, adminId) {
    const validation = model.validateDecision(data)
    if (!validation.valid) {
      const error = new Error('Validation failed')
      error.code = 'VALIDATION_ERROR'
      error.errors = validation.errors
      throw error
    }
    const payment = await this.payments.findById(paymentId)
    if (!payment) {
      const error = new Error('Payment not found')
      error.code = 'NOT_FOUND'
      throw error
    }

    const order = payment.orderId && this.orders ? await this.orders.findById(payment.orderId) : null
    const duplicateReferences = this._duplicateReferenceMap(await this._loadPayments())
    const flags = computeFlags(payment, order, duplicateReferences)
    const expectedAmount = order && typeof order.totalAmount === 'number' ? order.totalAmount : null
    const recordedAmount = typeof payment.amount === 'number' ? payment.amount : null
    const amountDelta = expectedAmount !== null && recordedAmount !== null ? recordedAmount - expectedAmount : null

    const existing = await this.reconciliations.findByPaymentId(String(payment._id))
    const entry = {
      previousStatus: existing?.reconciliationStatus || 'pending',
      newStatus: validation.value.status,
      decision: validation.value.decision,
      reason: validation.value.reason,
      adminId: adminId || null,
      at: new Date(),
    }

    let saved
    if (existing) {
      const history = Array.isArray(existing.history) ? [...existing.history] : []
      const last = history[history.length - 1]
      const isDuplicate = last
        && last.newStatus === entry.newStatus
        && last.decision === entry.decision
        && last.reason === entry.reason
      if (!isDuplicate) history.push(entry)
      saved = await this.reconciliations.updateById(existing._id, {
        $set: {
          reconciliationStatus: validation.value.status,
          decision: validation.value.decision,
          reason: validation.value.reason,
          flags,
          expectedAmount,
          recordedAmount,
          amountDelta,
          history,
          decidedBy: adminId || null,
          decidedAt: new Date(),
        },
      })
    } else {
      saved = await this.reconciliations.create(withTimestamps({
        paymentId: String(payment._id),
        orderId: payment.orderId ? String(payment.orderId) : null,
        reference: payment.reference || null,
        reconciliationStatus: validation.value.status,
        decision: validation.value.decision,
        reason: validation.value.reason,
        flags,
        expectedAmount,
        recordedAmount,
        amountDelta,
        history: [entry],
        createdBy: adminId || null,
        decidedBy: adminId || null,
        decidedAt: new Date(),
      }))
    }

    if (this.activityLogService) {
      try {
        await this.activityLogService.log({
          adminId: adminId || null,
          action: 'payment.reconciliation.decision',
          resourceType: 'payment',
          resourceId: String(payment._id),
          details: {
            previousStatus: entry.previousStatus,
            newStatus: entry.newStatus,
            decision: entry.decision,
            reason: entry.reason,
          },
        })
      } catch {
        // Audit logging must never block a reconciliation decision.
      }
    }

    return model.sanitize(saved)
  }

  async listHistory({ page, limit, status, decision, paymentId } = {}) {
    const { page: p, limit: l } = parsePagination({ page, limit })
    const recons = await this._loadReconciliations()
    const entries = []
    for (const recon of recons) {
      const history = Array.isArray(recon.history) ? recon.history : []
      for (const item of history) {
        entries.push({
          id: `${recon._id}:${item.at ? new Date(item.at).getTime() : entries.length}`,
          reconciliationId: String(recon._id),
          paymentId: recon.paymentId,
          orderId: recon.orderId,
          reference: recon.reference,
          previousStatus: item.previousStatus,
          newStatus: item.newStatus,
          decision: item.decision,
          reason: item.reason,
          adminId: item.adminId,
          at: item.at,
        })
      }
    }
    let filtered = entries
    if (status) filtered = filtered.filter((e) => e.newStatus === status)
    if (decision) filtered = filtered.filter((e) => e.decision === decision)
    if (paymentId) filtered = filtered.filter((e) => String(e.paymentId) === String(paymentId))
    filtered.sort((a, b) => {
      const at = a.at ? new Date(a.at).getTime() : 0
      const bt = b.at ? new Date(b.at).getTime() : 0
      return bt - at
    })
    const total = filtered.length
    const skip = (p - 1) * l
    return { items: filtered.slice(skip, skip + l), total, page: p, limit: l }
  }

  async listInvestigations({ page, limit } = {}) {
    const { page: p, limit: l } = parsePagination({ page, limit })
    const recons = await this.reconciliations.collection
      .find({ reconciliationStatus: 'under_investigation' })
      .sort({ updatedAt: -1 })
      .toArray()
    const total = recons.length
    const skip = (p - 1) * l
    return {
      items: recons.slice(skip, skip + l).map(model.sanitize),
      total,
      page: p,
      limit: l,
    }
  }
}

// Imported at the bottom to keep the public surface above focused; withTimestamps
// is re-exported through common for document creation.