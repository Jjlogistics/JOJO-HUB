import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createCartController } from '../controllers/cartController.js'
import { CartService } from '../services/cartService.js'

export function createCartRoutes(db, {
  authenticate,
  service,
} = {}) {
  if (typeof authenticate !== 'function') {
    throw new Error('authenticate middleware is required for cart routes.')
  }
  const router = Router()
  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      error: { code: 'CART_RATE_LIMITED', message: 'Too many cart requests.' },
    }),
  })
  const controller = createCartController(service || new CartService(db))

  router.use(limiter, authenticate)
  router.get('/', controller.get)
  router.post('/merge', controller.merge)
  router.post('/items', controller.addItem)
  router.patch('/items/:productId', controller.updateItem)
  router.delete('/items/:productId', controller.removeItem)
  router.delete('/', controller.clear)
  return router
}
