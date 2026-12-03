import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { createAdminAuthMiddleware } from '../middleware/rbacMiddleware.js'
import { createAdminAuthController } from '../controllers/adminAuthController.js'
import { AdminRepository } from '../repositories/adminRepository.js'
import { ActivityLogService } from '../services/activityLogService.js'

export function createAdminAuthRoutes(db, {
  authenticate,
  jwtSecret,
  jwtRefreshSecret,
  adminRepository,
  activityLogService,
} = {}) {
  if (!jwtSecret || typeof jwtSecret !== 'string' || !jwtSecret.trim()) {
    throw new Error('JWT_SECRET is required for admin authentication routes.')
  }
  const router = Router()
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      error: { code: 'ADMIN_AUTH_RATE_LIMITED', message: 'Too many administrator authentication requests.' },
    }),
  })
  const repository = adminRepository || new AdminRepository(db)
  const logs = activityLogService
  const authMiddleware = authenticate || createAdminAuthMiddleware(jwtSecret)
  const controller = createAdminAuthController({ adminRepository: repository, activityLogService: logs, jwtSecret, jwtRefreshSecret })

  router.post('/login', limiter, controller.login)
  router.post('/refresh', limiter, controller.refresh)
  router.post('/logout', authMiddleware, controller.logout)
  router.get('/me', authMiddleware, controller.me)
  return router
}
