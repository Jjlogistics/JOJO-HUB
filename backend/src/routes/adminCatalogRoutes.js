import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import {
  createFirebaseAuthMiddleware,
  requireFirebaseCatalogAdmin,
} from '../middleware/firebaseAuthMiddleware.js'
import { createAdminCatalogController } from '../controllers/adminCatalogController.js'
import { ProductRepository } from '../repositories/productRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminCatalogRoutes(db, {
  authenticate = createFirebaseAuthMiddleware(),
  authorize = requireFirebaseCatalogAdmin,
  productRepository,
  activityLogService,
} = {}) {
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
  router.get('/products', controller.list)
  router.get('/products/verification-queue', controller.getVerificationQueue)
  router.post('/products/drafts', controller.createDraft)
  router.post('/products', controller.createProduct)
  router.put('/products/:id/drafts', controller.updateDraft)
  router.patch('/products/:id', controller.updateProduct)
  router.patch('/products/:id/status', controller.setStatus)
  router.patch('/products/:id/verify', controller.verifyProduct)
  router.patch('/products/:id/reject', controller.rejectProduct)
  router.post('/products/bulk-verify', controller.bulkVerifyProducts)
  return router
}