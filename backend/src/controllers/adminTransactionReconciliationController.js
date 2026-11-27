import { ObjectId } from 'mongodb'

function apiError(res, status, code, message, errors) {
  const body = { error: { code, message } }
  if (errors) body.error.errors = errors
  return res.status(status).json(body)
}

function requireAdmin(req, res) {
  if (!req.admin) {
    apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
    return false
  }
  return true
}

export function createAdminTransactionReconciliationController({ transactionReconciliationService } = {}) {
  if (!transactionReconciliationService) throw new Error('transactionReconciliationService is required')
  const service = transactionReconciliationService

  return {
    async stats(req, res) {
      try {
        if (!requireAdmin(req, res)) return undefined
        return res.json(await service.stats())
      } catch {
        return apiError(res, 500, 'PAYMENT_STATS_FAILED', 'Payment statistics could not be retrieved.')
      }
    },

    async list(req, res) {
      try {
        if (!requireAdmin(req, res)) return undefined
        const result = await service.listTransactions({
          page: req.query.page,
          limit: req.query.limit,
          status: req.query.status,
          method: req.query.method,
          reconciliationStatus: req.query.reconciliationStatus,
          reference: req.query.reference,
          orderNumber: req.query.orderNumber,
          from: req.query.from,
          to: req.query.to,
        })
        return res.json(result)
      } catch {
        return apiError(res, 500, 'PAYMENT_LIST_FAILED', 'Payment transactions could not be listed.')
      }
    },

    async get(req, res) {
      try {
        if (!requireAdmin(req, res)) return undefined
        if (!ObjectId.isValid(req.params.id)) {
          return apiError(res, 400, 'INVALID_TRANSACTION_ID', 'Transaction ID is invalid.')
        }
        const transaction = await service.getTransaction(req.params.id)
        if (!transaction) return apiError(res, 404, 'TRANSACTION_NOT_FOUND', 'Transaction not found.')
        return res.json(transaction)
      } catch {
        return apiError(res, 500, 'PAYMENT_GET_FAILED', 'Transaction could not be retrieved.')
      }
    },

    async decision(req, res) {
      try {
        if (!requireAdmin(req, res)) return undefined
        if (!ObjectId.isValid(req.params.id)) {
          return apiError(res, 400, 'INVALID_TRANSACTION_ID', 'Transaction ID is invalid.')
        }
        const adminId = req.admin.id || req.admin._id
        const result = await service.recordDecision(req.params.id, req.body || {}, adminId)
        return res.json(result)
      } catch (error) {
        if (error?.code === 'VALIDATION_ERROR') {
          return apiError(res, 400, 'VALIDATION_ERROR', 'Validation failed.', error.errors)
        }
        if (error?.code === 'NOT_FOUND') {
          return apiError(res, 404, 'TRANSACTION_NOT_FOUND', 'Transaction not found.')
        }
        return apiError(res, 500, 'PAYMENT_DECISION_FAILED', 'Reconciliation decision could not be recorded.')
      }
    },

    async history(req, res) {
      try {
        if (!requireAdmin(req, res)) return undefined
        const result = await service.listHistory({
          page: req.query.page,
          limit: req.query.limit,
          status: req.query.status,
          decision: req.query.decision,
          paymentId: req.query.paymentId,
        })
        return res.json(result)
      } catch {
        return apiError(res, 500, 'PAYMENT_HISTORY_FAILED', 'Reconciliation history could not be retrieved.')
      }
    },

    async investigations(req, res) {
      try {
        if (!requireAdmin(req, res)) return undefined
        const result = await service.listInvestigations({ page: req.query.page, limit: req.query.limit })
        return res.json(result)
      } catch {
        return apiError(res, 500, 'PAYMENT_INVESTIGATIONS_FAILED', 'Investigation records could not be retrieved.')
      }
    },
  }
}