import { Router } from 'express'
import { createAuthController } from '../controllers/authController.js'
import { createAuthMiddleware } from '../middleware/authMiddleware.js'

export function createAuthRoutes(
  authService,
  jwtSecret,
  authLimiter,
  refreshLimiter = authLimiter,
  { emailService } = {},
) {
  const router = Router()
  const controller = createAuthController(authService, { emailService })
  const auth = createAuthMiddleware(jwtSecret)
  router.post('/register', authLimiter, controller.register)
  router.post('/login', authLimiter, controller.login)
  router.post('/verify-email', authLimiter, controller.verifyEmail)
  router.post('/resend-verification', authLimiter, controller.resendVerification)
  // Refresh mints new access tokens, so it is a sensitive operation and must be
  // bounded. A separate, more lenient limiter is used because automatic refreshes
  // legitimately occur more often than interactive logins.
  router.post('/refresh', refreshLimiter, controller.refresh)
  router.post('/logout', auth, controller.logout)
  router.get('/me', auth, controller.me)
  router.patch('/me', auth, controller.updateProfile)
  router.post('/change-password', auth, controller.changePassword)
  return router
}
