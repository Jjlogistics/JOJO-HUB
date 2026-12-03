import { verifyAccessToken } from '../utils/authTokens.js'
import { hasPermission } from '../models/adminModel.js'

export function createAdminAuthMiddleware(jwtSecret) {
  return (req, res, next) => {
    const header = req.headers.authorization || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : req.cookies?.adminAccessToken
    if (!token) return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Administrator authentication is required.' } })
    try {
      const payload = verifyAccessToken(token, jwtSecret)
      req.admin = { id: payload.sub, email: payload.email, role: payload.role, permissions: payload.permissions }
      next()
    } catch {
      return res.status(401).json({ error: { code: 'INVALID_OR_EXPIRED_TOKEN', message: 'Invalid or expired administrator token.' } })
    }
  }
}

export function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.admin) return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Administrator authentication is required.' } })
    if (!hasPermission(req.admin.role, permission)) {
      return res.status(403).json({ error: { code: 'INSUFFICIENT_PERMISSIONS', message: `This action requires the ${permission} permission.` } })
    }
    next()
  }
}

export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.admin) return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Administrator authentication is required.' } })
    if (!allowedRoles.includes(req.admin.role)) {
      return res.status(403).json({ error: { code: 'INSUFFICIENT_ROLE', message: 'This action requires a higher administrator role.' } })
    }
    next()
  }
}

export function requireSuperAdmin(req, res, next) {
  return requireRole('SUPER_ADMIN')(req, res, next)
}
