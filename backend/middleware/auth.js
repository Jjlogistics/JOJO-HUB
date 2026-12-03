import { verifyAccessToken } from '../src/utils/authTokens.js'

export function createAuthMiddleware(jwtSecret) {
  return (req, res, next) => {
    const header = req.headers.authorization || ''
    const token = header.startsWith('Bearer ') ? header.slice(7) : req.cookies?.accessToken
    if (!token) return res.status(401).json({ error: 'Authentication required.' })
    try {
      const payload = verifyAccessToken(token, jwtSecret)
      req.user = { id: payload.sub, role: payload.role, email: payload.email }
      next()
    } catch {
      return res.status(401).json({ error: 'Invalid or expired token.' })
    }
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin' && req.user?.role !== 'catalogAdmin') {
    return res.status(403).json({ error: 'Administrator access required.' })
  }
  next()
}

export function requireOwnership(paramName = 'userId') {
  return (req, res, next) => {
    if (req.user?.id !== req.params[paramName] && req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied.' })
    }
    next()
  }
}

const auth = (req, res, next) => createAuthMiddleware(process.env.JWT_SECRET)(req, res, next)

export default auth
