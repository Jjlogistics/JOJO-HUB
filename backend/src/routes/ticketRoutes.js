import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createTicketController } from '../controllers/ticketController.js'
import { TicketRepository } from '../repositories/ticketRepository.js'
import { TicketService } from '../services/ticketService.js'

export function createTicketRoutes(db, {
  authenticate,
  ticketRepository,
  ticketService,
} = {}) {
  if (typeof authenticate !== 'function') {
    throw new Error('authenticate middleware is required for ticket routes.')
  }
  const router = Router()
  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      error: { code: 'CUSTOMER_SUPPORT_RATE_LIMITED', message: 'Too many support requests.' },
    }),
  })

  const repository = ticketRepository || new TicketRepository(db)
  const service = ticketService || new TicketService({ ticketRepository: repository })
  const controller = createTicketController({ ticketService: service })

  router.use(limiter, authenticate)

  router.post('/support/tickets', controller.create)
  router.get('/support/tickets', controller.list)
  router.get('/support/tickets/:ticketId', controller.get)
  router.post('/support/tickets/:ticketId/replies', controller.reply)

  return router
}
