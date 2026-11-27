import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminUserController } from '../controllers/adminUserController.js'
import { AdminRepository } from '../repositories/adminRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminUsersRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  adminRepository,
  activityLogService,
} = {}) {
  const router = Router()
  const repository = adminRepository || new AdminRepository(db)
  const logs = activityLogService
  const controller = createAdminUserController({ adminRepository: repository, activityLogService: logs })

  router.use(authenticate)
  router.get('/', requirePermission('admins:read'), controller.list)
  router.get('/:id', requirePermission('admins:read'), controller.get)
  router.post('/', requirePermission('admins:write'), controller.create)
  router.patch('/:id', requirePermission('admins:write'), controller.update)
  router.delete('/:id', requirePermission('admins:write'), controller.delete)
  return router
}
