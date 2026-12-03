import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createCustomerOrderController } from '../controllers/customerOrderController.js'
import { OrderRepository } from '../repositories/orderRepository.js'

export function createCustomerOrderRoutes(db, {
  authenticate,
  orderRepository,
} = {}) {
  if (typeof authenticate !== 'function') {
    throw new Error('authenticate middleware is required for customer order routes.')
  }
  const router = Router()
  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      error: { code: 'CUSTOMER_ORDER_RATE_LIMITED', message: 'Too many order requests.' },
    }),
  })

  const repository = orderRepository || new OrderRepository(db)
  const controller = createCustomerOrderController({ orderRepository: repository })

  router.use(limiter, authenticate)

  router.get('/orders', controller.list)
  router.get('/orders/:orderId', controller.get)

  return router
}