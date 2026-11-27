import { ORDER_STATUSES, PAYMENT_STATUSES } from '../models/orderModel.js'

const EXPIRABLE_STATUSES = new Set(['pending_payment'])
const EXPIRABLE_PAYMENT_STATUSES = new Set(['unpaid'])

export function createOrderExpiryService({ orderRepository, now = () => new Date(), batchSize = 100 } = {}) {
  if (!orderRepository) throw new Error('orderRepository is required')
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 500) {
    throw new Error('batchSize must be an integer between 1 and 500')
  }

  async function findCandidates(limit) {
    const filter = {
      status: 'pending_payment',
      paymentStatus: 'unpaid',
      expiresAt: { $lte: now() },
    }
    return orderRepository.findAll(filter, { sort: { expiresAt: 1 }, limit })
  }

  async function expireOrder(orderId) {
    const objectId = orderRepository._toId ? orderRepository._toId(orderId) : orderId
    const existing = await orderRepository.collection.findOne({ _id: objectId })
    if (!existing) return { outcome: 'not_found', orderId }
    if (existing.status !== 'pending_payment' || existing.paymentStatus !== 'unpaid') {
      return { outcome: 'not_eligible', orderId, status: existing.status, paymentStatus: existing.paymentStatus }
    }
    const expiresAt = existing.expiresAt
    const expiry = expiresAt instanceof Date ? expiresAt : (expiresAt && typeof expiresAt.toDate === 'function' ? expiresAt.toDate() : null)
    if (!(expiry instanceof Date) || expiry.getTime() > now().getTime()) {
      return { outcome: 'not_due', orderId }
    }

    const currentRevision = Number.isSafeInteger(existing.revision) ? existing.revision : 0
    const result = await orderRepository.collection.updateOne(
      { _id: objectId, status: 'pending_payment', paymentStatus: 'unpaid', revision: currentRevision },
      {
        $set: {
          status: 'expired',
          paymentStatus: 'expired',
          fulfillmentStatus: 'cancelled',
          inventoryReservationStatus: 'released',
          updatedAt: new Date(),
          revision: currentRevision + 1,
          expiredAt: new Date(),
        },
      },
    )
    if (result.matchedCount === 0) {
      return { outcome: 'concurrent_modification', orderId }
    }
    return { outcome: 'expired', orderId, revision: currentRevision + 1 }
  }

  async function runBatch(limit = batchSize) {
    const candidates = await findCandidates(limit)
    const results = []
    for (const candidate of candidates) {
      const result = await expireOrder(candidate._id)
      results.push(result)
    }
    const expired = results.filter((r) => r.outcome === 'expired').length
    return { scanned: candidates.length, expired, results }
  }

  return {
    findCandidates,
    expireOrder,
    runBatch,
    isOrderExpired(order, referenceTime = now()) {
      if (!order) return false
      if (order.status !== 'pending_payment') return false
      if (order.paymentStatus !== 'unpaid') return false
      const expiresAt = order.expiresAt
      const expiry = expiresAt instanceof Date ? expiresAt : (expiresAt && typeof expiresAt.toDate === 'function' ? expiresAt.toDate() : null)
      if (!(expiry instanceof Date) || !Number.isFinite(expiry.getTime())) return false
      return expiry.getTime() <= referenceTime.getTime()
    },
  }
}
