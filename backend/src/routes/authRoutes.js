import { Router } from 'express'
import { createAuthController } from '../controllers/authController.js'
import { createAuthMiddleware } from '../middleware/authMiddleware.js'

export function createAuthRoutes(authService, jwtSecret, authLimiter) {
  const router = Router()
  const controller = createAuthController(authService)
  const auth = createAuthMiddleware(jwtSecret)
  router.post('/register', authLimiter, controller.register)
  router.post('/login', authLimiter, controller.login)
  router.post('/refresh', controller.refresh)
  router.post('/logout', auth, controller.logout)
  router.get('/me', auth, controller.me)
  router.patch('/me', auth, controller.updateProfile)
  router.post('/change-password', auth, controller.changePassword)
  return router
}
