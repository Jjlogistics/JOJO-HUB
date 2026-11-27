import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminDisputeController } from '../controllers/adminDisputeController.js'
import { DisputeRepository } from '../repositories/disputeRepository.js'
import { DisputeService } from '../services/disputeService.js'

export function createAdminDisputeRoutes(db,{authenticate=createAdminAuthMiddleware(process.env.JWT_SECRET),disputeRepository,disputeService}={}) {
  const router = Router()
  const repository = disputeRepository || new DisputeRepository(db)
  const service = disputeService || new DisputeService({disputeRepository:repository})
  const controller = createAdminDisputeController({disputeService:service})
  router.use(authenticate)
  router.get('/disputes/stats', requirePermission('disputes:read'), controller.stats)
  router.get('/disputes', requirePermission('disputes:read'), controller.list)
  router.get('/disputes/:id', requirePermission('disputes:read'), controller.get)
  router.patch('/disputes/:id', requirePermission('disputes:write'), controller.update)
  return router
}
