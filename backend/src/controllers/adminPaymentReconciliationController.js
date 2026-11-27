import { ObjectId } from 'mongodb'

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function sanitizeResult(result) {
  return {
    outcome: result.outcome,
    orderId: result.orderId,
    ...(result.revision !== undefined ? { revision: result.revision } : {}),
    ...(result.reasons !== undefined ? { reasons: result.reasons } : {}),
    ...(result.paymentStatus !== undefined ? { paymentStatus: result.paymentStatus } : {}),
    ...(result.status !== undefined ? { status: result.status } : {}),
  }
}

export function createAdminPaymentReconciliationController({ paymentReconciliationService } = {}) {
  if (!paymentReconciliationService) throw new Error('paymentReconciliationService is required')

  return {
    async runReconciliation(req, res) {
      try {
        const rawLimit = req.query.limit ? Number(req.query.limit) : undefined
        const limit = rawLimit && Number.isFinite(rawLimit) && rawLimit > 0 && rawLimit <= 500 ? rawLimit : 100
        const result = await paymentReconciliationService.runBatch(limit)
        return res.json({
          data: {
            scanned: result.scanned,
            flagged: result.flagged,
            results: result.results.map(sanitizeResult),
          },
        })
      } catch {
        return apiError(res, 500, 'PAYMENT_RECONCILIATION_FAILED', 'Payment reconciliation run could not be completed.')
      }
    },

    async reconcileOrder(req, res) {
      try {
        if (!ObjectId.isValid(req.params.orderId)) {
          return apiError(res, 400, 'INVALID_ORDER_ID', 'Order ID is invalid.')
        }
        const result = await paymentReconciliationService.reconcileOrder(req.params.orderId)
        if (result.outcome === 'not_found') {
          return apiError(res, 404, 'ORDER_NOT_FOUND', 'Order not found.')
        }
        if (result.outcome === 'no_action_needed') {
          return apiError(res, 409, 'ORDER_NO_ACTION_NEEDED', 'Order does not require reconciliation.')
        }
        if (result.outcome === 'concurrent_modification') {
          return apiError(res, 409, 'ORDER_CONCURRENT_MODIFICATION', 'Order was modified by another request.')
        }
        return res.json({ data: sanitizeResult(result) })
      } catch {
        return apiError(res, 500, 'PAYMENT_RECONCILIATION_FAILED', 'Payment reconciliation could not be completed.')
      }
    },
  }
}
