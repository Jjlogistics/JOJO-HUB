import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminActivityController } from '../controllers/adminActivityController.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminActivityRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  activityLogService,
} = {}) {
  const router = Router()
  const logs = activityLogService
  const controller = createAdminActivityController({ activityLogService: logs })

  router.use(authenticate)
  router.get('/', requirePermission('activity:read'), controller.list)
  return router
}
