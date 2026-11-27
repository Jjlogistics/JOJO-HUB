import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminRefundController } from '../controllers/adminRefundController.js'
import { RefundRepository } from '../repositories/refundRepository.js'
import { RefundService } from '../services/refundService.js'

export function createAdminRefundRoutes(db,{authenticate=createAdminAuthMiddleware(process.env.JWT_SECRET),refundRepository,refundService,activityLogService}={}) {
  const router = Router()
  const repository = refundRepository || new RefundRepository(db)
  const service = refundService || new RefundService({refundRepository:repository,activityLogService})
  const controller = createAdminRefundController({refundService:service})
  router.use(authenticate)
  router.get('/refunds/stats', requirePermission('refunds:read'), controller.stats)
  router.get('/refunds', requirePermission('refunds:read'), controller.list)
  router.get('/refunds/:id', requirePermission('refunds:read'), controller.get)
  router.patch('/refunds/:id/status', requirePermission('refunds:write'), controller.updateStatus)
  return router
}
