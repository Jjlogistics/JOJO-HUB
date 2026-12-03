import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createCustomerRefundController } from '../controllers/customerRefundController.js'
import { RefundRepository } from '../repositories/refundRepository.js'
import { RefundService } from '../services/refundService.js'
import { OrderRepository } from '../repositories/orderRepository.js'

export function createCustomerRefundRoutes(db, {
  authenticate,
  refundRepository,
  refundService,
  orderRepository,
} = {}) {
  if (typeof authenticate !== 'function') {
    throw new Error('authenticate middleware is required for customer refund routes.')
  }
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

  router.get('/eligible-orders', controller.getEligibleOrders)
  router.post('/', controller.create)
  router.get('/', controller.list)
  router.get('/:id', controller.get)

  return router
}