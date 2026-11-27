import { ObjectId } from 'mongodb'
import { OrderRepository } from '../repositories/orderRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'
import {
  validateAdminOrderTransition,
  computeAllowedTransitions,
  summarizeTransition,
} from '../services/orderTransitionService.js'

const MAX_LIMIT = 50
const MAX_SEARCH_LENGTH = 100
const MAX_EMAIL_MATCHES = 50

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function sanitize(order) {
  if (!order) return null
  return { ...order, id: String(order._id || order.id || '') }
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Parse a YYYY-MM-DD (or full ISO) date into a Date, or null when invalid.
function parseDateBoundary(value, endOfDay = false) {
  if (!value || typeof value !== 'string') return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    date.setHours(23, 59, 59, 999)
  }
  return date
}

function toObjectIdSafe(value) {
  try {
    return ObjectId.isValid(value) ? new ObjectId(value) : null
  } catch {
    return null
  }
}

// Build an orderId filter that matches both string and ObjectId representations
// so associations resolve regardless of how the related collection stored the id.
function orderIdVariants(orderId) {
  const variants = [String(orderId)]
  const objectId = toObjectIdSafe(orderId)
  if (objectId) variants.push(objectId)
  return variants
}

export function createAdminOrderController({
  orderRepository,
  activityLogService,
  userRepository,
  paymentRepository,
  refundRepository,
  disputeRepository,
  supplierProductRepository,
} = {}) {
  const repository = orderRepository || new OrderRepository(undefined)
  const logs = activityLogService

  async function resolveCustomerIdsByEmail(term) {
    if (!userRepository || !term) return []
    try {
      const pattern = new RegExp(escapeRegExp(term), 'i')
      const users = await userRepository.collection
        .find({ email: pattern })
        .limit(MAX_EMAIL_MATCHES)
        .toArray()
      return users.map((u) => String(u.firebaseUid || u._id || '')).filter(Boolean)
    } catch {
      return []
    }
  }

  async function loadAssociations(order) {
    const orderId = String(order._id)
    const variants = orderIdVariants(orderId)
    const [payments, refunds, disputes, customer, supplierMap] = await Promise.all([
      paymentRepository
        ? paymentRepository.collection.find({ orderId: { $in: variants } }).sort({ createdAt: -1 }).toArray().catch(() => [])
        : Promise.resolve([]),
      refundRepository
        ? refundRepository.collection.find({ orderId: { $in: variants } }).sort({ createdAt: -1 }).toArray().catch(() => [])
        : Promise.resolve([]),
      disputeRepository
        ? disputeRepository.collection.find({ orderId: { $in: variants } }).sort({ createdAt: -1 }).toArray().catch(() => [])
        : Promise.resolve([]),
      userRepository && order.customerId
        ? userRepository.findByFirebaseUid(String(order.customerId)).catch(() => null)
        : Promise.resolve(null),
      Promise.resolve({}),
    ])

    // Resolve supplier associations for the ordered products (best-effort).
    if (supplierProductRepository && Array.isArray(order.items)) {
      const productIds = [...new Set(order.items.map((i) => String(i.productId || i.slug || '')).filter(Boolean))]
      for (const productId of productIds) {
        try {
          const links = await supplierProductRepository.findByProduct(productId)
          if (Array.isArray(links) && links.length > 0) supplierMap[productId] = links
        } catch {
          // Supplier lookup must never block the order detail view.
        }
      }
    }

    const serialize = (doc) => ({ ...doc, id: String(doc._id || doc.id || '') })
    return {
      payments: payments.map(serialize),
      refunds: refunds.map(serialize),
      disputes: disputes.map(serialize),
      customer: customer
        ? { id: String(customer._id || customer.id || ''), email: customer.email || null, name: customer.name || null }
        : null,
      supplierAssociations: supplierMap,
    }
  }

  return {
    async list(req, res) {
      try {
        const page = /^[1-9]\d*$/.test(String(req.query.page || '1')) ? Number(req.query.page || '1') : 1
        const rawLimit = /^[1-9]\d*$/.test(String(req.query.limit || '20')) ? Number(req.query.limit || '20') : 20
        const limit = Math.min(rawLimit, MAX_LIMIT)
        const skip = (page - 1) * limit
        const filter = {}
        if (req.query.status) filter.status = req.query.status
        if (req.query.paymentStatus) filter.paymentStatus = req.query.paymentStatus
        if (req.query.customerId) filter.customerId = req.query.customerId
        if (req.query.country) filter['deliveryAddress.country'] = req.query.country

        const fromDate = parseDateBoundary(req.query.from, false)
        const toDate = parseDateBoundary(req.query.to, true)
        if (fromDate || toDate) {
          filter.createdAt = {}
          if (fromDate) filter.createdAt.$gte = fromDate
          if (toDate) filter.createdAt.$lte = toDate
        }

        if (req.query.search) {
          // Treat the search term as a literal substring and bound its length.
          // Unescaped input would allow regex injection / catastrophic
          // backtracking (ReDoS) against the orders collection.
          const term = String(req.query.search).slice(0, MAX_SEARCH_LENGTH)
          const pattern = escapeRegExp(term)
          filter.$or = [
            { id: { $regex: pattern, $options: 'i' } },
            { customerId: { $regex: pattern, $options: 'i' } },
            { orderNumber: { $regex: pattern, $options: 'i' } },
          ]
          // Allow searching by customer email by resolving matching customer ids.
          const customerIds = await resolveCustomerIdsByEmail(term)
          if (customerIds.length > 0) {
            filter.$or.push({ customerId: { $in: customerIds } })
          }
        }
        const items = await repository.collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray()
        const total = await repository.collection.countDocuments(filter)
        return res.json({
          data: items.map(sanitize),
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        })
      } catch {
        return apiError(res, 500, 'ORDER_LIST_FAILED', 'Orders could not be listed.')
      }
    },

    async stats(req, res) {
      try {
        const statuses = ['created', 'pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'expired', 'failed', 'refunded']
        const [total, byStatusDocs, paymentPending] = await Promise.all([
          repository.collection.countDocuments({}),
          Promise.all(statuses.map((status) => repository.collection.countDocuments({ status }))),
          repository.collection.countDocuments({ paymentStatus: 'unpaid' }),
        ])
        const byStatus = Object.fromEntries(statuses.map((status, index) => [status, byStatusDocs[index]]))
        const pending = (byStatus.created || 0) + (byStatus.pending_payment || 0)
        return res.json({
          data: {
            total,
            byStatus,
            pending,
            confirmed: byStatus.paid || 0,
            processing: byStatus.processing || 0,
            shipped: byStatus.shipped || 0,
            delivered: byStatus.delivered || 0,
            cancelled: byStatus.cancelled || 0,
            paymentPending,
          },
        })
      } catch {
        return apiError(res, 500, 'ORDER_STATS_FAILED', 'Order statistics could not be retrieved.')
      }
    },

    async get(req, res) {
      try {
        if (!ObjectId.isValid(req.params.orderId)) return apiError(res, 400, 'INVALID_ORDER_ID', 'Order ID is invalid.')
        const order = await repository.collection.findOne({ _id: new ObjectId(req.params.orderId) })
        if (!order) return apiError(res, 404, 'ORDER_NOT_FOUND', 'Order not found.')
        const associations = await loadAssociations(order)
        return res.json({
          data: {
            ...sanitize(order),
            statusHistory: Array.isArray(order.statusHistory) ? order.statusHistory : [],
            ...associations,
          },
        })
      } catch {
        return apiError(res, 500, 'ORDER_GET_FAILED', 'Order could not be retrieved.')
      }
    },

    async update(req, res) {
      try {
        if (!ObjectId.isValid(req.params.orderId)) return apiError(res, 400, 'INVALID_ORDER_ID', 'Order ID is invalid.')
        const existing = await repository.collection.findOne({ _id: new ObjectId(req.params.orderId) })
        if (!existing) return apiError(res, 404, 'ORDER_NOT_FOUND', 'Order not found.')

        const { status, notes } = req.body || {}

        const transition = validateAdminOrderTransition(existing, { status })
        if (!transition.valid) {
          return apiError(res, 400, 'INVALID_ORDER_TRANSITION', transition.errors.join('; '))
        }

        const changes = { updatedBy: req.admin?.id || 'system' }
        let action = 'order.update'
        const statusChanged = status !== undefined && status !== existing.status
        if (statusChanged) {
          changes.status = status
          const { from, to } = summarizeTransition(existing.status, status)
          if (status === 'cancelled') action = 'order.cancel'
          if (status === 'delivered') action = 'order.fulfill'
          changes.__transition = { from, to }
        }
        if (notes !== undefined) {
          if (typeof notes !== 'string') {
            return apiError(res, 400, 'INVALID_ORDER_NOTES', 'Order notes must be a string.')
          }
          changes.notes = notes
        }
        if (Object.keys(changes).length <= 1) {
          return apiError(res, 400, 'NO_ORDER_CHANGES', 'At least one order field must be provided.')
        }

        // Optimistic concurrency: bump the revision so a stale read-modify-write
        // from a concurrent request cannot silently overwrite this transition.
        const currentRevision = Number.isSafeInteger(existing.revision) ? existing.revision : 0
        changes.revision = currentRevision + 1

        // Build the atomic update: set scalar fields and append an immutable
        // status-history entry so historical records are never overwritten.
        const transitionSummary = changes.__transition
        delete changes.__transition
        const updateDoc = { $set: changes }
        if (statusChanged) {
          updateDoc.$push = {
            statusHistory: {
              previousStatus: existing.status,
              newStatus: status,
              adminId: req.admin?.id || 'system',
              adminEmail: req.admin?.email || null,
              reason: typeof notes === 'string' && notes.trim() ? notes.trim() : null,
              at: new Date(),
            },
          }
        }

        const write = await repository.collection.updateOne(
          { _id: new ObjectId(req.params.orderId), revision: currentRevision },
          updateDoc,
        )
        if (write.matchedCount === 0) {
          return apiError(res, 409, 'ORDER_CONCURRENT_MODIFICATION', 'The order was modified by another request. Please reload and retry.')
        }
        const order = await repository.collection.findOne({ _id: new ObjectId(req.params.orderId) })

        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'system',
            adminEmail: req.admin?.email || 'system',
            action,
            resourceType: 'order',
            resourceId: order._id.toString(),
            details: {
              changes: Object.keys(changes),
              ...(statusChanged && transitionSummary ? { statusTransition: transitionSummary } : {}),
              ...(notes !== undefined ? { notesUpdated: true } : {}),
            },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}

        return res.json({ data: sanitize(order) })
      } catch {
        return apiError(res, 500, 'ORDER_UPDATE_FAILED', 'Order could not be updated.')
      }
    },

    async allowedTransitions(req, res) {
      try {
        if (!ObjectId.isValid(req.params.orderId)) return apiError(res, 400, 'INVALID_ORDER_ID', 'Order ID is invalid.')
        const order = await repository.collection.findOne({ _id: new ObjectId(req.params.orderId) })
        if (!order) return apiError(res, 404, 'ORDER_NOT_FOUND', 'Order not found.')
        const allowed = computeAllowedTransitions(order).map((to) => ({
          to,
          ...summarizeTransition(order.status, to),
        }))
        return res.json({ data: { orderId: order.id, status: order.status, paymentStatus: order.paymentStatus, allowedTransitions: allowed } })
      } catch {
        return apiError(res, 500, 'ORDER_TRANSITIONS_FAILED', 'Order transitions could not be retrieved.')
      }
    },
  }
}