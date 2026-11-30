import { Router } from 'express'
import { createFirebaseAuthMiddleware, createFirebaseAdminIdentityMiddleware } from '../middleware/firebaseAuthMiddleware.js'
import { requirePermission } from '../middleware/rbacMiddleware.js'
import { createAliExpressController } from '../controllers/aliExpressController.js'
import { AliExpressService } from '../services/aliExpressService.js'
import { AliExpressOAuthService } from '../services/aliExpressOAuthService.js'
import { AliExpressIntegrationRepository } from '../repositories/aliExpressIntegrationRepository.js'
import { AliExpressOAuthStateRepository } from '../repositories/aliExpressOAuthStateRepository.js'
import { AdminRepository } from '../repositories/adminRepository.js'

export function createAliExpressRoutes(db, {
  firebaseAuth = createFirebaseAuthMiddleware(),
  aliExpressService,
} = {}) {
  const router = Router()
  const repository = new AliExpressIntegrationRepository(db)
  const adminRepository = new AdminRepository(db)
  // Pending OAuth states are persisted in MongoDB (single-use, expiring, and
  // bound to the initiating administrator) so the flow stays correct when the
  // staging backend runs more than one instance. The in-memory fallback inside
  // AliExpressOAuthService is used only by unit tests that inject a service.
  const oauthStateRepository = new AliExpressOAuthStateRepository(db)
  const oauthService = new AliExpressOAuthService({ repository, oauthStateRepository })
  const service = aliExpressService || new AliExpressService({ repository, oauthService, db })
  const controller = createAliExpressController({ aliExpressService: service })

  router.use(firebaseAuth)
  // Firebase verifies the ID token; the administrator directory lookup below
  // populates req.admin so the existing RBAC middleware keeps its contract.
  router.use(createFirebaseAdminIdentityMiddleware({ adminRepository }))

  router.get('/status', requirePermission('aliexpress:read'), controller.status)
  router.post('/authorize', requirePermission('aliexpress:authorize'), controller.authorize)
  router.get('/callback', requirePermission('aliexpress:authorize'), controller.callback)
  router.post('/refresh', requirePermission('aliexpress:write'), controller.refresh)
  router.post('/disconnect', requirePermission('aliexpress:manage'), controller.disconnect)
  router.post('/products/search', requirePermission('aliexpress:read'), controller.searchProducts)
  router.post('/products/details', requirePermission('aliexpress:read'), controller.getProductDetails)
  router.post('/freight/query', requirePermission('aliexpress:read'), controller.queryFreight)
  router.post('/products/import', requirePermission('aliexpress:write'), controller.importProduct)
  router.patch('/products/import/:supplierProductId', requirePermission('aliexpress:write'), controller.updateImportedProduct)
  router.post('/products/import/:supplierProductId/refresh', requirePermission('aliexpress:write'), controller.refreshImportedProduct)

  return router
}
