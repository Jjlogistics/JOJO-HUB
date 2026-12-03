import { getDatabase } from '../config/db.js'
import { AdminRepository } from '../repositories/adminRepository.js'
import {
  signAccessToken,
  signRefreshToken,
  hashToken,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/authTokens.js'
import { hasPermission } from '../models/adminModel.js'
import { normalizeEmail } from '../utils/emailIdentity.js'
import { sessionCookieOptions } from '../utils/cookieOptions.js'
import { ObjectId } from 'mongodb'

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function adminCookieOptions() {
  return sessionCookieOptions()
}

function setAdminSessionCookies(res, accessToken, refreshToken) {
  const options = adminCookieOptions()
  res.cookie('adminAccessToken', accessToken, { ...options, maxAge: 15 * 60 * 1000 })
  res.cookie('adminRefreshToken', refreshToken, { ...options, maxAge: 7 * 24 * 60 * 60 * 1000 })
}

function clearAdminSessionCookies(res) {
  const options = adminCookieOptions()
  res.clearCookie('adminAccessToken', options)
  res.clearCookie('adminRefreshToken', options)
}

const ALL_ADMIN_PERMISSIONS = [
  'products:read', 'products:write', 'products:delete',
  'categories:read', 'categories:write', 'categories:delete',
  'inventory:read', 'inventory:write',
  'customers:read', 'customers:write',
  'orders:read', 'orders:write',
  'tickets:read', 'tickets:write',
  'promotions:read', 'promotions:write', 'promotions:delete',
  'activity:read', 'analytics:read',
  'settings:read', 'settings:write',
  'admins:read', 'admins:write',
  'suppliers:read', 'suppliers:write', 'suppliers:delete',
  'refunds:read', 'refunds:write',
  'disputes:read', 'disputes:write',
  'payments:read', 'payments:write',
]

function permissionsForRole(role) {
  if (!role || typeof role !== 'string') return []
  return ALL_ADMIN_PERMISSIONS.filter((perm) => hasPermission(role, perm))
}

export function createAdminAuthController({
  adminRepository,
  activityLogService,
  jwtSecret,
  jwtRefreshSecret,
} = {}) {
  if (!jwtSecret || typeof jwtSecret !== 'string' || !jwtSecret.trim()) {
    throw new Error('JWT_SECRET is required for admin authentication.')
  }
  if (!jwtRefreshSecret || typeof jwtRefreshSecret !== 'string' || !jwtRefreshSecret.trim()) {
    throw new Error('JWT_REFRESH_SECRET is required for admin authentication.')
  }
  const repository = adminRepository || new AdminRepository(getDatabase())
  const logs = activityLogService

  return {
    async login(req, res) {
      try {
        const { email, password } = req.body || {}
        if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
          return apiError(res, 400, 'MISSING_CREDENTIALS', 'Email and password are required.')
        }

        const identity = normalizeEmail(email)
        if (!identity.valid) {
          return apiError(res, 400, 'INVALID_EMAIL', 'Email address is invalid.')
        }

        let admin
        try {
          admin = await repository.collection.findOne({ email: identity.email })
        } catch {
          return apiError(res, 503, 'DATABASE_UNAVAILABLE', 'The administrator directory is unavailable.')
        }

        if (!admin || !admin.passwordHash || !(await verifyPassword(password, admin.passwordHash))) {
          return apiError(res, 401, 'INVALID_CREDENTIALS', 'Invalid administrator credentials.')
        }

        const permissions = permissionsForRole(admin.role || 'ADMIN')

        const accessToken = signAccessToken({
          _id: admin._id.toString(),
          role: admin.role || 'ADMIN',
          email: admin.email,
          permissions,
        }, jwtSecret)

        const refreshToken = signRefreshToken({
          _id: admin._id.toString(),
          type: 'refresh',
        }, jwtRefreshSecret)

        try {
          await repository.collection.updateOne(
            { _id: admin._id },
            { $push: { refreshTokens: hashToken(refreshToken) } },
          )
        } catch {
          return apiError(res, 500, 'SESSION_STORAGE_FAILED', 'Could not store administrator session.')
        }

        setAdminSessionCookies(res, accessToken, refreshToken)

        try {
          await logs?.log?.({
            adminId: admin._id.toString(),
            adminEmail: admin.email,
            action: 'admin.login',
            resourceType: 'admin',
            resourceId: admin._id.toString(),
            details: { method: 'POST', path: '/api/admin/auth/login' },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}

        return res.json({
          ok: true,
          admin: {
            id: admin._id.toString(),
            email: admin.email,
            role: admin.role || 'ADMIN',
            permissions,
          },
          accessToken,
        })
      } catch (error) {
        return apiError(res, 500, 'ADMIN_LOGIN_FAILED', 'Administrator login could not be completed.')
      }
    },

    async logout(req, res) {
      try {
        const refreshToken = req.cookies?.adminRefreshToken || req.body?.refreshToken
        if (req.admin?.id && refreshToken) {
          try {
            await repository.collection.updateOne(
              { _id: new ObjectId(req.admin.id) },
              { $pull: { refreshTokens: hashToken(refreshToken) } },
            ).catch(() => {})
          } catch {}
        }

        clearAdminSessionCookies(res)

        try {
          await logs?.log?.({
            adminId: req.admin?.id || 'unknown',
            adminEmail: req.admin?.email || 'unknown',
            action: 'admin.logout',
            resourceType: 'admin',
            resourceId: req.admin?.id || null,
            details: { method: 'POST', path: '/api/admin/auth/logout' },
            ipAddress: req.ip || null,
            userAgent: req.get('User-Agent') || null,
          }).catch(() => {})
        } catch {}

        return res.json({ ok: true })
      } catch {
        clearAdminSessionCookies(res)
        return res.json({ ok: true })
      }
    },

    async refresh(req, res) {
      try {
        const refreshToken = req.cookies?.adminRefreshToken || req.body?.refreshToken
        const payload = verifyRefreshToken(refreshToken, jwtRefreshSecret)
        const admin = await repository.findById(payload.sub)
        if (!admin) return apiError(res, 401, 'INVALID_REFRESH_TOKEN', 'Session refresh failed.')
        const oldHash = hashToken(refreshToken)
        const storedTokens = admin.refreshTokens || []
        if (!storedTokens.includes(oldHash)) {
          // Not in the active family: either a genuine replay or a benign
          // concurrent rotation. Reject this request without revoking the
          // family so a race does not log the administrator out.
          return apiError(res, 401, 'INVALID_REFRESH_TOKEN', 'Session refresh failed.')
        }

        const permissions = permissionsForRole(admin.role || 'ADMIN')
        const nextRefreshToken = signRefreshToken({ _id: admin._id.toString() }, jwtRefreshSecret)
        const nextAccessToken = signAccessToken({
          _id: admin._id.toString(),
          role: admin.role || 'ADMIN',
          email: admin.email,
          permissions,
        }, jwtSecret)
        const nextTokens = storedTokens
          .filter((token) => token !== oldHash)
          .concat(hashToken(nextRefreshToken))
        const result = await repository.collection.updateOne(
          { _id: admin._id, refreshTokens: oldHash },
          { $set: { refreshTokens: nextTokens } },
        )
        if (result.modifiedCount !== 1) {
          // Another tab rotated the same token first. Do not revoke the family;
          // reject this request so the client retries with the newest cookie.
          return apiError(res, 401, 'INVALID_REFRESH_TOKEN', 'Session refresh failed.')
        }

        setAdminSessionCookies(res, nextAccessToken, nextRefreshToken)
        return res.json({ accessToken: nextAccessToken })
      } catch {
        return apiError(res, 401, 'INVALID_REFRESH_TOKEN', 'Session refresh failed.')
      }
    },

    async me(req, res) {
      if (!req.admin) {
        return apiError(res, 401, 'AUTHENTICATION_REQUIRED', 'Administrator authentication is required.')
      }
      return res.json({
        admin: {
          id: req.admin.id,
          email: req.admin.email,
          role: req.admin.role,
          permissions: req.admin.permissions,
        },
      })
    },
  }
}