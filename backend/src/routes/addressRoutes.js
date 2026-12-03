import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createAddressController } from '../controllers/addressController.js'
import { AddressService } from '../services/addressService.js'

export function createAddressRoutes(db, {
  authenticate,
  service,
} = {}) {
  if (typeof authenticate !== 'function') {
    throw new Error('authenticate middleware is required for address routes.')
  }
  const addressService = service || new AddressService(db)
  const controller = createAddressController({ service: addressService })
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many address requests, please try again later.' } },
  })
  const router = Router()
  router.use(limiter, authenticate)
  router.get('/', controller.list)
  router.post('/', controller.add)
  router.patch('/:addressId', controller.update)
  router.delete('/:addressId', controller.remove)
  router.post('/:addressId/default', controller.setDefault)
  return router
}