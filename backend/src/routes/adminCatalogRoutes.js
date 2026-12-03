import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminCatalogController } from '../controllers/adminCatalogController.js'
import { ProductRepository } from '../repositories/productRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminCatalogRoutes(db, {
  authenticate,
  authorize = requirePermission('products:read'),
  productRepository,
  activityLogService,
} = {}) {
  if (typeof authenticate !== 'function') {
    throw new Error('authenticate middleware is required for admin catalog routes.')
  }
  const router = Router()
  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      error: { code: 'ADMIN_CATALOGUE_RATE_LIMITED', message: 'Too many admin catalogue requests.' },
    }),
  })
  const repository = productRepository || new ProductRepository(db)
  const logs = activityLogService || (db ? new ActivityLogService(db) : undefined)
  const controller = createAdminCatalogController(repository, { activityLogService: logs })

  router.use(limiter, authenticate, authorize)
  const write = requirePermission('products:write')
  router.get('/products', controller.list)
  router.get('/products/verification-queue', controller.getVerificationQueue)
  router.post('/products/drafts', write, controller.createDraft)
  router.post('/products', write, controller.createProduct)
  router.put('/products/:id/drafts', write, controller.updateDraft)
  router.patch('/products/:id', write, controller.updateProduct)
  router.patch('/products/:id/status', write, controller.setStatus)
  router.patch('/products/:id/verify', write, controller.verifyProduct)
  router.patch('/products/:id/reject', write, controller.rejectProduct)
  router.post('/products/bulk-verify', write, controller.bulkVerifyProducts)
  return router
}