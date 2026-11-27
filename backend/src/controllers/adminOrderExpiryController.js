import { ObjectId } from 'mongodb'

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function sanitizeExpiryResult(result) {
  return {
    outcome: result.outcome,
    orderId: result.orderId,
    ...(result.revision !== undefined ? { revision: result.revision } : {}),
    ...(result.status !== undefined ? { status: result.status } : {}),
    ...(result.paymentStatus !== undefined ? { paymentStatus: result.paymentStatus } : {}),
  }
}

export function createAdminOrderExpiryController({ orderExpiryService } = {}) {
  if (!orderExpiryService) throw new Error('orderExpiryService is required')

  return {
    async runExpiry(req, res) {
      try {
        const rawLimit = req.query.limit ? Number(req.query.limit) : undefined
        const limit = rawLimit && Number.isFinite(rawLimit) && rawLimit > 0 && rawLimit <= 500 ? rawLimit : 100
        const result = await orderExpiryService.runBatch(limit)
        return res.json({
          data: {
            scanned: result.scanned,
            expired: result.expired,
            results: result.results.map(sanitizeExpiryResult),
          },
        })
      } catch {
        return apiError(res, 500, 'ORDER_EXPIRY_FAILED', 'Order expiry run could not be completed.')
      }
    },

    async expireOrder(req, res) {
      try {
        if (!ObjectId.isValid(req.params.orderId)) {
          return apiError(res, 400, 'INVALID_ORDER_ID', 'Order ID is invalid.')
        }
        const result = await orderExpiryService.expireOrder(req.params.orderId)
        if (result.outcome === 'not_found') {
          return apiError(res, 404, 'ORDER_NOT_FOUND', 'Order not found.')
        }
        if (result.outcome === 'not_eligible') {
          return apiError(res, 409, 'ORDER_NOT_EXPIRABLE', 'Order is not eligible for expiry.')
        }
        if (result.outcome === 'not_due') {
          return apiError(res, 409, 'ORDER_NOT_DUE', 'Order expiry time has not been reached.')
        }
        if (result.outcome === 'concurrent_modification') {
          return apiError(res, 409, 'ORDER_CONCURRENT_MODIFICATION', 'Order was modified by another request.')
        }
        return res.json({ data: sanitizeExpiryResult(result) })
      } catch {
        return apiError(res, 500, 'ORDER_EXPIRY_FAILED', 'Order expiry could not be completed.')
      }
    },
  }
}
