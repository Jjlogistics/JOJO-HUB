import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createCatalogController } from '../controllers/catalogController.js'
import { CatalogService } from '../services/catalogService.js'
import { ProductRepository } from '../repositories/productRepository.js'
import { CategoryRepository } from '../repositories/categoryRepository.js'

export function createCatalogRoutes(db, {
  authenticate,
  catalogService,
} = {}) {
  if (typeof authenticate !== 'function') {
    throw new Error('authenticate middleware is required for catalog routes.')
  }
  const router = Router()
  const catalogueLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      error: { code: 'CATALOGUE_RATE_LIMITED', message: 'Too many catalogue requests.' },
    }),
  })
  const service = catalogService ||
    new CatalogService(new ProductRepository(db), new CategoryRepository(db))
  const controller = createCatalogController(service)

  router.use(catalogueLimiter)

  const publicAuth = (req, res, next) => {
    if (req.method === 'GET') {
      return next()
    }
    return authenticate(req, res, next)
  }

  router.get('/products', publicAuth, controller.listProducts)
  router.get('/products/:identifier', publicAuth, controller.getProduct)
  router.get('/categories', publicAuth, controller.listCategories)
  router.get('/categories/:slug/products', publicAuth, controller.getCategory)
  return router
}
