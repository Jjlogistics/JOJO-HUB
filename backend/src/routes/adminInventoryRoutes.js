import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminInventoryController } from '../controllers/adminInventoryController.js'
import { ProductRepository } from '../repositories/productRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'
import { InventoryAdjustmentRepository } from '../repositories/inventoryAdjustmentRepository.js'

export function createAdminInventoryRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  productRepository,
  activityLogService,
} = {}) {
  const router = Router()
  const repository = productRepository || new ProductRepository(db)
  const adjustments = new InventoryAdjustmentRepository(db)
  const logs = activityLogService
  const controller = createAdminInventoryController({ productRepository: repository, activityLogService: logs, adjustments })

  router.use(authenticate)
  router.get('/', requirePermission('inventory:read'), controller.list)
  router.get('/:id', requirePermission('inventory:read'), controller.get)
  router.patch('/:id', requirePermission('inventory:write'), controller.update)
  return router
}
