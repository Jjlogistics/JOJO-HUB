import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminAliExpressController } from '../controllers/adminAliExpressController.js'
import { AliExpressTokenRepository } from '../repositories/aliexpressTokenRepository.js'
import { SupplierRepository } from '../repositories/supplierRepository.js'
import { SupplierProductRepository } from '../repositories/supplierProductRepository.js'
import { SupplierService } from '../services/supplierService.js'
import { AliExpressService } from '../services/aliexpressService.js'
import { ProductRepository } from '../repositories/productRepository.js'
import { withTransaction } from '../config/db.js'

export function createAdminAliExpressRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  aliexpressService,
  aliexpressTokenRepository,
  supplierRepository,
  supplierProductRepository,
  supplierService,
  productRepository,
  activityLogService,
  env,
} = {}) {
  const router = Router()

  const tokenRepo = aliexpressTokenRepository || new AliExpressTokenRepository(db)
  const supplierRepo = supplierRepository || new SupplierRepository(db)
  const supplierProductRepo = supplierProductRepository || new SupplierProductRepository(db)
  const supplierSvc = supplierService || new SupplierService({
    supplierRepository: supplierRepo,
    supplierProductRepository: supplierProductRepo,
    activityLogService,
  })
  const productRepo = productRepository || new ProductRepository(db)

  const aliexpressSvc = aliexpressService || new AliExpressService({
    appKey: env.ALIEXPRESS_APP_KEY,
    appSecret: env.ALIEXPRESS_APP_SECRET,
    encryptionKey: env.ALIEXPRESS_ENCRYPTION_KEY,
    apiBaseUrl: env.ALIEXPRESS_API_BASE_URL,
    tokenRepository: tokenRepo,
    withTransaction,
  })

  const controller = createAdminAliExpressController({
    aliexpressService: aliexpressSvc,
    aliexpressTokenRepository: tokenRepo,
    supplierRepository: supplierRepo,
    supplierProductRepository: supplierProductRepo,
    supplierService: supplierSvc,
    productRepository: productRepo,
    activityLogService,
    appKey: env.ALIEXPRESS_APP_KEY,
    appSecret: env.ALIEXPRESS_APP_SECRET,
    encryptionKey: env.ALIEXPRESS_ENCRYPTION_KEY,
    apiBaseUrl: env.ALIEXPRESS_API_BASE_URL,
    redirectUri: env.ALIEXPRESS_REDIRECT_URI,
  })

  router.use(authenticate)

  router.get('/config', requirePermission('suppliers:read'), controller.getConfig)
  router.post('/auth/initiate', requirePermission('suppliers:write'), controller.initiateAuth)
  router.post('/auth/callback', requirePermission('suppliers:write'), controller.handleCallback)
  router.post('/disconnect', requirePermission('suppliers:delete'), controller.disconnect)
  router.get('/search', requirePermission('suppliers:read'), controller.searchProducts)
  router.get('/feed', requirePermission('suppliers:read'), controller.getRecommendationFeed)
  router.get('/products/:supplierProductId', requirePermission('suppliers:read'), controller.getProductDetails)
  router.get('/products/:supplierProductId/shipping', requirePermission('suppliers:read'), controller.getShippingQuote)
  router.post('/import', requirePermission('suppliers:write'), controller.importProduct)
  router.post('/products/:productId/sync', requirePermission('suppliers:write'), controller.syncProduct)

  return router
}