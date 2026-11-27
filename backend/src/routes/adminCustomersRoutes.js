import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminCustomerController } from '../controllers/adminCustomerController.js'
import { UserRepository } from '../repositories/userRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminCustomersRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  userRepository,
  activityLogService,
} = {}) {
  const router = Router()
  const repository = userRepository || new UserRepository(db)
  const logs = activityLogService
  const controller = createAdminCustomerController({ userRepository: repository, activityLogService: logs })

  router.use(authenticate)
  router.get('/', requirePermission('customers:read'), controller.list)
  router.get('/:id', requirePermission('customers:read'), controller.get)
  router.patch('/:id', requirePermission('customers:write'), controller.update)
  // Deletion disabled to protect customer identity/auth records.
  return router
}
