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
  router.get('/suppliers', requirePermission('suppliers:read'), controller.list)
  router.get('/suppliers/:supplierId', requirePermission('suppliers:read'), controller.get)
  router.post('/suppliers', requirePermission('suppliers:write'), controller.create)
  router.patch('/suppliers/:supplierId', requirePermission('suppliers:write'), controller.update)
  router.patch('/suppliers/:supplierId/status', requirePermission('suppliers:write'), controller.updateStatus)
  router.patch('/suppliers/:supplierId/verify', requirePermission('suppliers:write'), controller.verify)
  router.delete('/suppliers/:supplierId', requirePermission('suppliers:delete'), controller.delete)
  router.get('/suppliers/:supplierId/verification-history', requirePermission('suppliers:read'), controller.verificationHistory)
  router.get('/suppliers/:supplierId/products', requirePermission('suppliers:read'), controller.listSupplierProducts)
  router.post('/suppliers/:supplierId/products', requirePermission('suppliers:write'), controller.createSupplierProduct)
  router.patch('/suppliers/:supplierId/products/:productId', requirePermission('suppliers:write'), controller.updateSupplierProduct)
  router.delete('/suppliers/:supplierId/products/:productId', requirePermission('suppliers:delete'), controller.deleteSupplierProduct)
  router.patch('/suppliers/:supplierId/products/:productId/verify', requirePermission('suppliers:write'), controller.recordProductVerification)

  return router
}
