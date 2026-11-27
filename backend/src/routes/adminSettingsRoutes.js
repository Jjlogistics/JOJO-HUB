import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminSettingsController } from '../controllers/adminSettingsController.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminSettingsRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  activityLogService,
} = {}) {
  const router = Router()
  const logs = activityLogService
  const controller = createAdminSettingsController({ activityLogService: logs, db })

  router.use(authenticate)
  router.get('/', requirePermission('settings:read'), controller.get)
  router.patch('/', requirePermission('settings:write'), controller.update)
  router.get('/history', requirePermission('settings:read'), controller.history)
  return router
}