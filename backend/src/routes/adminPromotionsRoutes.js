import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminPromotionController } from '../controllers/adminPromotionController.js'
import { CouponRepository } from '../repositories/couponRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminPromotionsRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  couponRepository,
  activityLogService,
} = {}) {
  const router = Router()
  const repository = couponRepository || new CouponRepository(db)
  const logs = activityLogService
  const controller = createAdminPromotionController({ couponRepository: repository, activityLogService: logs })

  router.use(authenticate)
  router.get('/', requirePermission('promotions:read'), controller.list)
  router.get('/:id', requirePermission('promotions:read'), controller.get)
  router.post('/', requirePermission('promotions:write'), controller.create)
  router.patch('/:id', requirePermission('promotions:write'), controller.update)
  router.delete('/:id', requirePermission('promotions:write'), controller.delete)
  return router
}
