import { ObjectId } from 'mongodb'
import { RefundService } from '../services/refundService.js'
import { OrderRepository } from '../repositories/orderRepository.js'

const ELIGIBLE_STATUSES = ['delivered']

function apiError(res, status, code, message, errors) {
  const body = { error: { code, message } }
  if (errors) body.error.errors = errors
  return res.status(status).json(body)
}

function sanitizeRefund(r) {
  if (!r) return null
  return { ...r, id: String(r._id || r.id || '') }
}

export function createCustomerRefundController({ refundService, orderRepository } = {}) {
  const service = refundService || new RefundService()
  const orderRepo = orderRepository || new OrderRepository(undefined)

  return {
    async list(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }

        const page = /^[1-9]\d*$/.test(String(req.query.page || '1')) ? Number(req.query.page || '1') : 1
        const rawLimit = /^[1-9]\d*$/.test(String(req.query.limit || '20')) ? Number(req.query.limit || '20') : 20
        const limit = Math.min(rawLimit, 50)

        const result = await service.listForCustomer(customerId, { page, limit })
        return res.json({ data: result.items, pagination: { page: result.page, limit: result.limit, total: result.total, totalPages: Math.max(1, Math.ceil(result.total / result.limit)) } })
      } catch {
        return apiError(res, 500, 'REFUND_LIST_FAILED', 'Refund requests could not be listed.')
      }
    },

    async get(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }

        if (!ObjectId.isValid(req.params.id)) {
          return apiError(res, 400, 'INVALID_REFUND_ID', 'Refund request ID is invalid.')
        }

        const refund = await service.get(req.params.id)
        if (!refund || refund.customerId !== customerId) {
          return apiError(res, 404, 'REFUND_NOT_FOUND', 'Refund request not found.')
        }

        return res.json({ data: sanitizeRefund(refund) })
      } catch {
        return apiError(res, 500, 'REFUND_GET_FAILED', 'Refund request could not be retrieved.')
      }
    },

    async create(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }

        const { orderId, reason, explanation, amountKobo } = req.body || {}

        if (!ObjectId.isValid(orderId)) {
          return apiError(res, 400, 'INVALID_ORDER_ID', 'Order ID is invalid.')
        }

        const order = await orderRepo.collection.findOne({ _id: new ObjectId(orderId), customerId })
        if (!order) {
          return apiError(res, 404, 'ORDER_NOT_FOUND', 'Order not found.')
        }

        if (!ELIGIBLE_STATUSES.includes(order.status)) {
          return apiError(res, 400, 'ORDER_NOT_ELIGIBLE', 'Refunds are only available for delivered orders.')
        }

        if (order.paymentStatus !== 'paid' && order.paymentStatus !== 'refunded') {
          return apiError(res, 400, 'PAYMENT_NOT_ELIGIBLE', 'Refunds are only available for paid orders.')
        }

        if (amountKobo !== undefined && amountKobo !== null) {
          const amount = Number(amountKobo)
          if (!Number.isFinite(amount) || amount < 0) {
            return apiError(res, 400, 'VALIDATION_ERROR', 'Refund amount must be a non-negative number.')
          }
          if (typeof order.totalAmount === 'number' && amount > order.totalAmount) {
            return apiError(res, 400, 'AMOUNT_EXCEEDS_ORDER', 'Refund amount cannot exceed the order total.')
          }
        }

        const refund = await service.createRefundRequest({ customerId, orderId, reason, explanation, amountKobo })
        return res.status(201).json({ data: sanitizeRefund(refund) })
      } catch (e) {
        if (e.code === 'DUPLICATE_REFUND') {
          return apiError(res, 409, 'DUPLICATE_REFUND', 'A refund request for this order already exists.', e.errors)
        }
        if (e.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, 'VALIDATION_ERROR', 'Validation failed.', e.errors)
        }
        return apiError(res, 500, 'REFUND_CREATE_FAILED', 'Refund request could not be created.')
      }
    },

    async getEligibleOrders(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }

        const page = /^[1-9]\d*$/.test(String(req.query.page || '1')) ? Number(req.query.page || '1') : 1
        const rawLimit = /^[1-9]\d*$/.test(String(req.query.limit || '20')) ? Number(req.query.limit || '20') : 20
        const limit = Math.min(rawLimit, 50)
        const skip = (page - 1) * limit

        const filter = { customerId, status: { $in: ELIGIBLE_STATUSES }, paymentStatus: { $in: ['paid', 'refunded'] } }
        const items = await orderRepo.collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray()
        const total = await orderRepo.collection.countDocuments(filter)

        return res.json({
          data: items.map(o => ({
            id: String(o._id),
            orderNumber: o.orderNumber || String(o._id).slice(-8).toUpperCase(),
            createdAt: o.createdAt,
            totalAmount: o.totalAmount,
            currency: o.currency,
            items: o.items?.map(item => ({ name: item.name, quantity: item.quantity, unitPriceKobo: item.unitPriceKobo })) || [],
          })),
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        })
      } catch {
        return apiError(res, 500, 'ELIGIBLE_ORDERS_FAILED', 'Eligible orders could not be retrieved.')
      }
    },
  }
}