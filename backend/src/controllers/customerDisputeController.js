import { ObjectId } from 'mongodb'
import { DisputeService } from '../services/disputeService.js'
import { OrderRepository } from '../repositories/orderRepository.js'

const ELIGIBLE_STATUSES = ['delivered', 'shipped', 'processing', 'paid']

function apiError(res, status, code, message, errors) {
  const body = { error: { code, message } }
  if (errors) body.error.errors = errors
  return res.status(status).json(body)
}

function sanitizeDispute(d) {
  if (!d) return null
  return { ...d, id: String(d._id || d.id || '') }
}

export function createCustomerDisputeController({ disputeService, orderRepository } = {}) {
  const service = disputeService || new DisputeService()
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
        return apiError(res, 500, 'DISPUTE_LIST_FAILED', 'Disputes could not be listed.')
      }
    },

    async get(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }

        if (!ObjectId.isValid(req.params.id)) {
          return apiError(res, 400, 'INVALID_DISPUTE_ID', 'Dispute ID is invalid.')
        }

        const dispute = await service.get(req.params.id)
        if (!dispute || dispute.customerId !== customerId) {
          return apiError(res, 404, 'DISPUTE_NOT_FOUND', 'Dispute not found.')
        }

        return res.json({ data: sanitizeDispute(dispute) })
      } catch {
        return apiError(res, 500, 'DISPUTE_GET_FAILED', 'Dispute could not be retrieved.')
      }
    },

    async create(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }

        const { orderId, category, description, evidence } = req.body || {}

        if (!ObjectId.isValid(orderId)) {
          return apiError(res, 400, 'INVALID_ORDER_ID', 'Order ID is invalid.')
        }

        const order = await orderRepo.collection.findOne({ _id: new ObjectId(orderId), customerId })
        if (!order) {
          return apiError(res, 404, 'ORDER_NOT_FOUND', 'Order not found.')
        }

        const dispute = await service.create({ customerId, orderId, category, description, evidence })
        return res.status(201).json({ data: sanitizeDispute(dispute) })
      } catch (e) {
        if (e.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, 'VALIDATION_ERROR', 'Validation failed.', e.errors)
        }
        return apiError(res, 500, 'DISPUTE_CREATE_FAILED', 'Dispute could not be created.')
      }
    },

    async addMessage(req, res) {
      try {
        const customerId = req.firebaseIdentity?.uid
        if (!customerId) {
          return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
        }

        if (!ObjectId.isValid(req.params.id)) {
          return apiError(res, 400, 'INVALID_DISPUTE_ID', 'Dispute ID is invalid.')
        }

        const { message } = req.body || {}
        if (!message || typeof message !== 'string' || !message.trim()) {
          return apiError(res, 400, 'VALIDATION_ERROR', 'Message is required.')
        }

        const dispute = await service.addCustomerMessage(req.params.id, customerId, message.trim())
        return res.json({ data: sanitizeDispute(dispute) })
      } catch (e) {
        if (e.code === 'NOT_FOUND') {
          return apiError(res, 404, 'DISPUTE_NOT_FOUND', 'Dispute not found.')
        }
        return apiError(res, 500, 'DISPUTE_MESSAGE_FAILED', 'Message could not be added.')
      }
    },
  }
}