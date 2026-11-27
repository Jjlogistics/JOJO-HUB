import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminPaymentReconciliationController } from '../controllers/adminPaymentReconciliationController.js'

export function createAdminPaymentReconciliationRoutes(paymentReconciliationService, { adminAuth = createAdminAuthMiddleware(process.env.JWT_SECRET), rateLimiter } = {}) {
  const router = Router()
  const controller = createAdminPaymentReconciliationController({ paymentReconciliationService })

  const middleware = [adminAuth]
  if (rateLimiter) middleware.push(rateLimiter)

  router.post('/reconcile', ...middleware, requirePermission('payments:write'), controller.runReconciliation)
  router.post('/reconcile/:orderId', ...middleware, requirePermission('payments:write'), controller.reconcileOrder)

  return router
}
