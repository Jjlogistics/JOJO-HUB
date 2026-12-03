import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createCustomerDisputeController } from '../controllers/customerDisputeController.js'
import { DisputeRepository } from '../repositories/disputeRepository.js'
import { DisputeService } from '../services/disputeService.js'
import { OrderRepository } from '../repositories/orderRepository.js'

export function createCustomerDisputeRoutes(db, {
  authenticate,
  disputeRepository,
  disputeService,
  orderRepository,
} = {}) {
  if (typeof authenticate !== 'function') {
    throw new Error('authenticate middleware is required for customer dispute routes.')
  }
  const router = Router()
  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      error: { code: 'CUSTOMER_DISPUTE_RATE_LIMITED', message: 'Too many dispute requests.' },
    }),
  })

  const repository = disputeRepository || new DisputeRepository(db)
  const orderRepo = orderRepository || new OrderRepository(db)
  const service = disputeService || new DisputeService({ disputeRepository: repository })
  const controller = createCustomerDisputeController({ disputeService: service, orderRepository: orderRepo })

  router.use(limiter, authenticate)

  router.post('/', controller.create)
  router.get('/', controller.list)
  router.get('/:id', controller.get)
  router.post('/:id/messages', controller.addMessage)

  return router
}