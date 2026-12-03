import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminSupplierController } from '../controllers/adminSupplierController.js'
import { SupplierRepository } from '../repositories/supplierRepository.js'
import { SupplierProductRepository } from '../repositories/supplierProductRepository.js'
import { SupplierService } from '../services/supplierService.js'

export function createAdminSupplierRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  supplierRepository,
  supplierProductRepository,
  supplierService,
  activityLogService,
} = {}) {
  const router = Router()
  const repository = supplierRepository || new SupplierRepository(db)
  const productRepository = supplierProductRepository || new SupplierProductRepository(db)
  const service = supplierService || new SupplierService({
    supplierRepository: repository,
    supplierProductRepository: productRepository,
    activityLogService,
  })
  const controller = createAdminSupplierController({ supplierService: service })

  router.use(authenticate)
  router.get('/', requirePermission('suppliers:read'), controller.list)
  router.get('/:supplierId', requirePermission('suppliers:read'), controller.get)
  router.post('/', requirePermission('suppliers:write'), controller.create)
  router.patch('/:supplierId', requirePermission('suppliers:write'), controller.update)
  router.patch('/:supplierId/status', requirePermission('suppliers:write'), controller.updateStatus)
  router.patch('/:supplierId/verify', requirePermission('suppliers:write'), controller.verify)
  router.delete('/:supplierId', requirePermission('suppliers:delete'), controller.delete)
  router.get('/:supplierId/verification-history', requirePermission('suppliers:read'), controller.verificationHistory)
  router.get('/:supplierId/products', requirePermission('suppliers:read'), controller.listSupplierProducts)
  router.post('/:supplierId/products', requirePermission('suppliers:write'), controller.createSupplierProduct)
  router.patch('/:supplierId/products/:productId', requirePermission('suppliers:write'), controller.updateSupplierProduct)
  router.delete('/:supplierId/products/:productId', requirePermission('suppliers:delete'), controller.deleteSupplierProduct)
  router.patch('/:supplierId/products/:productId/verify', requirePermission('suppliers:write'), controller.recordProductVerification)

  return router
}
