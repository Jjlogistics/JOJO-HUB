import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import crypto from 'node:crypto'

export const hashPassword = (password) => bcrypt.hash(password, 12)
export const verifyPassword = (password, hash) => bcrypt.compare(password, hash)

export function signAccessToken(user, secret) {
  return jwt.sign({
    sub: user._id.toString(),
    role: user.role || 'customer',
    email: user.email || undefined,
    ...(Array.isArray(user.permissions) ? { permissions: user.permissions } : {}),
    type: 'access',
  }, secret, { expiresIn: '15m' })
}

export function signRefreshToken(user, secret) {
  return jwt.sign({ sub: user._id.toString(), type: 'refresh', jti: crypto.randomBytes(16).toString('hex') }, secret, { expiresIn: '7d' })
}

export function verifyToken(token, secret) {
  return jwt.verify(token, secret)
}

export function verifyAccessToken(token, secret) {
  const payload = verifyToken(token, secret)
  if (payload?.type !== 'access' || typeof payload.sub !== 'string' || !payload.sub.trim()) {
    throw new Error('Invalid access token.')
  }
  return payload
}

export function verifyRefreshToken(token, secret) {
  if (typeof token !== 'string' || !token.trim()) {
    throw new Error('Invalid refresh token.')
  }
  const payload = verifyToken(token, secret)
  if (
    payload?.type !== 'refresh'
    || typeof payload.sub !== 'string'
    || !payload.sub.trim()
    || typeof payload.jti !== 'string'
    || !payload.jti.trim()
  ) {
    throw new Error('Invalid refresh token.')
  }
  return payload
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

export function generateSecureToken() {
  return crypto.randomBytes(32).toString('hex')
}
