import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createFirebaseAuthMiddleware } from '../middleware/firebaseAuthMiddleware.js'
import { createCustomerDisputeController } from '../controllers/customerDisputeController.js'
import { DisputeRepository } from '../repositories/disputeRepository.js'
import { DisputeService } from '../services/disputeService.js'
import { OrderRepository } from '../repositories/orderRepository.js'

export function createCustomerDisputeRoutes(db, {
  authenticate = createFirebaseAuthMiddleware(),
  disputeRepository,
  disputeService,
  orderRepository,
} = {}) {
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

  router.post('/disputes', controller.create)
  router.get('/disputes', controller.list)
  router.get('/disputes/:id', controller.get)
  router.post('/disputes/:id/messages', controller.addMessage)

  return router
}