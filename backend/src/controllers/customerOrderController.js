import { ObjectId } from 'mongodb'
import { OrderRepository } from '../repositories/orderRepository.js'

const MAX_LIMIT = 50

function parsePagination(query) {
  const page = /^[1-9]\d*$/.test(String(query.page || '1')) ? Number(query.page || '1') : 1
  const rawLimit = /^[1-9]\d*$/.test(String(query.limit || '20')) ? Number(query.limit || '20') : 20
  // Cap the page size so a caller cannot request an unbounded result set.
  const limit = Math.min(rawLimit, MAX_LIMIT)
  return { page, limit }
}

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function sanitize(order) {
  if (!order) return null
  return {
    ...order,
    id: String(order._id || order.id || ''),
    orderNumber: order.orderNumber || String(order._id || order.id || '').slice(-8).toUpperCase(),
  }
}

export function createCustomerOrderController({ orderRepository } = {}) {
  const repository = orderRepository || new OrderRepository(undefined)

  return {
    async list(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }

        const { page, limit } = parsePagination(req.query)
        const skip = (page - 1) * limit

        const filter = { customerId }
        if (req.query.status) filter.status = req.query.status
        if (req.query.paymentStatus) filter.paymentStatus = req.query.paymentStatus

        const items = await repository.collection
          .find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .toArray()
        const total = await repository.collection.countDocuments(filter)

        return res.json({
          data: items.map(sanitize),
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        })
      } catch {
        return apiError(res, 500, 'ORDER_LIST_FAILED', 'Orders could not be listed.')
      }
    },

    async get(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }

        if (!ObjectId.isValid(req.params.orderId)) {
          return apiError(res, 400, 'INVALID_ORDER_ID', 'Order ID is invalid.')
        }

        const order = await repository.collection.findOne({
          _id: new ObjectId(req.params.orderId),
          customerId,
        })

        if (!order) {
          return apiError(res, 404, 'ORDER_NOT_FOUND', 'Order not found.')
        }

        return res.json({ data: sanitize(order) })
      } catch {
        return apiError(res, 500, 'ORDER_GET_FAILED', 'Order could not be retrieved.')
      }
    },
  }
}