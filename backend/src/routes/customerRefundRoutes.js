import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createFirebaseAuthMiddleware } from '../middleware/firebaseAuthMiddleware.js'
import { createCustomerRefundController } from '../controllers/customerRefundController.js'
import { RefundRepository } from '../repositories/refundRepository.js'
import { RefundService } from '../services/refundService.js'
import { OrderRepository } from '../repositories/orderRepository.js'

export function createCustomerRefundRoutes(db, {
  authenticate = createFirebaseAuthMiddleware(),
  refundRepository,
  refundService,
  orderRepository,
} = {}) {
  const router = Router()
  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      error: { code: 'CUSTOMER_REFUND_RATE_LIMITED', message: 'Too many refund requests.' },
    }),
  })

  const repository = refundRepository || new RefundRepository(db)
  const orderRepo = orderRepository || new OrderRepository(db)
  const service = refundService || new RefundService({ refundRepository: repository })
  const controller = createCustomerRefundController({ refundService: service, orderRepository: orderRepo })

  router.use(limiter, authenticate)

  router.get('/refunds/eligible-orders', controller.getEligibleOrders)
  router.post('/refunds', controller.create)
  router.get('/refunds', controller.list)
  router.get('/refunds/:id', controller.get)

  return router
}