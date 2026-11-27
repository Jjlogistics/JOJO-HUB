import { ORDER_STATUSES, PAYMENT_STATUSES } from '../models/orderModel.js'

const RECONCILIATION_STATUSES = new Set(['processing', 'unpaid'])
const DEFAULT_STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000 // 24 hours

export function createPaymentReconciliationService({
  orderRepository,
  now = () => new Date(),
  staleThresholdMs = DEFAULT_STALE_THRESHOLD_MS,
  batchSize = 100,
} = {}) {
  if (!orderRepository) throw new Error('orderRepository is required')
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 500) {
    throw new Error('batchSize must be an integer between 1 and 500')
  }

  async function findStaleOrders(limit) {
    const cutoff = new Date(now().getTime() - staleThresholdMs)
    const filter = {
      $or: [
        { paymentStatus: 'processing', updatedAt: { $lte: cutoff } },
        { paymentStatus: 'unpaid', status: 'pending_payment', expiresAt: { $lte: cutoff } },
      ],
    }
    return orderRepository.findAll(filter, { sort: { updatedAt: 1 }, limit })
  }

  async function reconcileOrder(orderId) {
    const objectId = orderRepository._toId ? orderRepository._toId(orderId) : orderId
    const existing = await orderRepository.collection.findOne({ _id: objectId })
    if (!existing) return { outcome: 'not_found', orderId }

    const reasons = []
    if (existing.paymentStatus === 'processing') {
      const updatedAt = existing.updatedAt instanceof Date ? existing.updatedAt : null
      if (updatedAt && updatedAt.getTime() <= now().getTime() - staleThresholdMs) {
        reasons.push('payment_processing_stale')
      }
    }
    if (existing.paymentStatus === 'unpaid' && existing.status === 'pending_payment') {
      const expiresAt = existing.expiresAt
      const expiry = expiresAt instanceof Date ? expiresAt : (expiresAt && typeof expiresAt.toDate === 'function' ? expiresAt.toDate() : null)
      if (expiry instanceof Date && expiry.getTime() <= now().getTime()) {
        reasons.push('payment_unpaid_expired')
      }
    }

    if (reasons.length === 0) {
      return { outcome: 'no_action_needed', orderId, paymentStatus: existing.paymentStatus, status: existing.status }
    }

    const currentRevision = Number.isSafeInteger(existing.revision) ? existing.revision : 0
    const result = await orderRepository.collection.updateOne(
      { _id: objectId, revision: currentRevision },
      {
        $set: {
          paymentStatus: 'reconciliation_required',
          updatedAt: new Date(),
          revision: currentRevision + 1,
          reconciliationReasons: reasons,
          reconciliationCheckedAt: new Date(),
        },
      },
    )
    if (result.matchedCount === 0) {
      return { outcome: 'concurrent_modification', orderId }
    }
    return { outcome: 'flagged_for_reconciliation', orderId, reasons, revision: currentRevision + 1 }
  }

  async function runBatch(limit = batchSize) {
    const candidates = await findStaleOrders(limit)
    const results = []
    for (const candidate of candidates) {
      const result = await reconcileOrder(candidate._id)
      results.push(result)
    }
    const flagged = results.filter((r) => r.outcome === 'flagged_for_reconciliation').length
    return { scanned: candidates.length, flagged, results }
  }

  return {
    findStaleOrders,
    reconcileOrder,
    runBatch,
    isStale(order, referenceTime = now()) {
      if (!order) return false
      if (!RECONCILIATION_STATUSES.has(order.paymentStatus)) return false
      const updatedAt = order.updatedAt instanceof Date ? order.updatedAt : null
      if (!updatedAt) return false
      return updatedAt.getTime() <= referenceTime.getTime() - staleThresholdMs
    },
  }
}
