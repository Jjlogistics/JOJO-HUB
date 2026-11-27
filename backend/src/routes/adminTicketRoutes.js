import { Router } from 'express'
import { createAdminAuthMiddleware, requirePermission } from '../middleware/rbacMiddleware.js'
import { createAdminTicketController } from '../controllers/adminTicketController.js'
import { TicketRepository } from '../repositories/ticketRepository.js'
import { TicketService } from '../services/ticketService.js'

export function createAdminTicketRoutes(db, {
  authenticate = createAdminAuthMiddleware(process.env.JWT_SECRET),
  ticketRepository,
  ticketService,
  activityLogService,
} = {}) {
  const router = Router()
  const repository = ticketRepository || new TicketRepository(db)
  const service = ticketService || new TicketService({
    ticketRepository: repository,
    activityLogService,
  })
  const controller = createAdminTicketController({ ticketService: service })

  router.use(authenticate)
  router.get('/support/tickets', requirePermission('tickets:read'), controller.list)
  router.get('/support/tickets/:ticketId', requirePermission('tickets:read'), controller.get)
  router.post('/support/tickets/:ticketId/replies', requirePermission('tickets:write'), controller.reply)
  router.patch('/support/tickets/:ticketId/status', requirePermission('tickets:write'), controller.updateStatus)
  router.patch('/support/tickets/:ticketId/assign', requirePermission('tickets:write'), controller.assign)

  return router
}
