import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminOrderExpiryController } from '../controllers/adminOrderExpiryController.js'

export function createAdminOrderExpiryRoutes(orderExpiryService, { adminAuth = createAdminAuthMiddleware(process.env.JWT_SECRET), rateLimiter } = {}) {
  const router = Router()
  const controller = createAdminOrderExpiryController({ orderExpiryService })

  const middleware = [adminAuth]
  if (rateLimiter) middleware.push(rateLimiter)

  router.post('/expire', ...middleware, requirePermission('orders:write'), controller.runExpiry)
  router.post('/expire/:orderId', ...middleware, requirePermission('orders:write'), controller.expireOrder)

  return router
}
