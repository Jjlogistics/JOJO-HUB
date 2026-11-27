import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminAnalyticsController } from '../controllers/adminAnalyticsController.js'
import { AdminAnalyticsService } from '../services/adminAnalyticsService.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminAnalyticsRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
} = {}) {
  const router = Router()
  const controller = createAdminAnalyticsController({ analyticsService: new AdminAnalyticsService(db) })

  router.use(authenticate)
  router.get('/summary', requirePermission('analytics:read'), controller.summary)
  router.get('/orders-over-time', requirePermission('analytics:read'), controller.ordersOverTime)
  router.get('/category-distribution', requirePermission('analytics:read'), controller.categoryDistribution)
  router.get('/top-selling-products', requirePermission('analytics:read'), controller.topSellingProducts)
  router.get('/customer-registrations', requirePermission('analytics:read'), controller.customerRegistrations)
  router.get('/low-stock', requirePermission('analytics:read'), controller.lowStock)
  router.get('/supplier-stats', requirePermission('analytics:read'), controller.supplierStats)
  return router
}
