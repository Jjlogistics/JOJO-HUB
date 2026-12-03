import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createCustomerProfileController } from '../controllers/customerProfileController.js'
import { CustomerProfileService } from '../services/customerProfileService.js'

export function createCustomerProfileRoutes(db, {
  authenticate,
  service,
} = {}) {
  if (typeof authenticate !== 'function') {
    throw new Error('authenticate middleware is required for customer profile routes.')
  }
  const router = Router()
  const limiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      error: { code: 'CUSTOMER_PROFILE_RATE_LIMITED', message: 'Too many requests.' },
    }),
  })
  const controller = createCustomerProfileController(
    service || new CustomerProfileService(db),
  )

  router.use(limiter, authenticate)
  router.get('/me', controller.me)
  return router
}