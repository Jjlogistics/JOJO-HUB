import { initializeFirebaseAdmin, FIREBASE_ADMIN_APP_NAME } from '../config/firebaseAdmin.js'
import { normalizeEmail } from '../utils/emailIdentity.js'
import { signAccessToken, signRefreshToken, hashToken } from '../utils/authTokens.js'
import { ObjectId } from 'mongodb'
import { getDatabase } from '../config/db.js'
import { AdminRepository } from '../repositories/adminRepository.js'
import { hasPermission } from '../models/adminModel.js'

function apiError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function classifyFirebaseError(error) {
  const code = error?.code || ''
  const message = error?.message || ''
  if (code.includes('user-not-found') || message.includes('user-not-found')) {
    return { status: 401, code: 'ADMIN_NOT_FOUND', message: 'No administrator account matches this Firebase identity.' }
  }
  if (code.includes('invalid-id-token') || message.includes('invalid-id-token')) {
    return { status: 401, code: 'INVALID_FIREBASE_TOKEN', message: 'The Firebase identity token is invalid.' }
  }
  return { status: 503, code: 'FIREBASE_ADMIN_UNAVAILABLE', message: 'Firebase authentication is temporarily unavailable.' }
}

const ALL_ADMIN_PERMISSIONS = [
  'products:read', 'products:write', 'products:delete',
  'categories:read', 'categories:write', 'categories:delete',
  'inventory:read', 'inventory:write',
  'customers:read', 'customers:write',
  'orders:read', 'orders:write',
  'promotions:read', 'promotions:write', 'promotions:delete',
  'activity:read', 'analytics:read',
  'settings:read', 'settings:write',
  'admins:read', 'admins:write',
]

function permissionsForRole(role) {
  if (!role || typeof role !== 'string') return []
  return ALL_ADMIN_PERMISSIONS.filter((perm) => hasPermission(role, perm))
}

async function verifyFirebaseIdToken(token) {
  let adminResult
  try {
    adminResult = initializeFirebaseAdmin()
  } catch {
    throw { status: 503, code: 'FIREBASE_ADMIN_UNAVAILABLE', message: 'Firebase authentication is unavailable.' }
  }
  const { admin, projectId } = adminResult
  let app
  try {
    app = admin.app(FIREBASE_ADMIN_APP_NAME)
  } catch {
    throw { status: 503, code: 'FIREBASE_ADMIN_UNAVAILABLE', message: 'Firebase authentication is unavailable.' }
  }
  let decoded
  try {
    decoded = await admin.auth(app).verifyIdToken(token, true)
  } catch (error) {
    throw classifyFirebaseError(error)
  }
  if (typeof decoded.uid !== 'string' || !decoded.uid.trim()) {
    throw { status: 401, code: 'FIREBASE_UID_MISSING', message: 'Firebase identity is missing a UID.' }
  }
  if (typeof decoded.email !== 'string' || !decoded.email.trim()) {
    throw { status: 401, code: 'FIREBASE_EMAIL_MISSING', message: 'Firebase identity has no email address.' }
  }
  if (decoded.email_verified !== true) {
    throw { status: 403, code: 'FIREBASE_EMAIL_UNVERIFIED', message: 'Firebase email must be verified.' }
  }
  const normalized = normalizeEmail(decoded.email)
  if (!normalized.valid) {
    throw { status: 401, code: 'FIREBASE_EMAIL_INVALID', message: 'Firebase email address is invalid.' }
  }
  return { uid: decoded.uid, email: normalized.email, emailNormalized: normalized.emailNormalized }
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
        const { idToken } = req.body || {}
        if (typeof idToken !== 'string' || !idToken.trim()) {
          return apiError(res, 400, 'MISSING_ID_TOKEN', 'Firebase ID token is required.')
        }

        let identity
        try {
          identity = await verifyFirebaseIdToken(idToken)
        } catch (error) {
          const classified = error.status ? error : classifyFirebaseError(error)
          return apiError(res, classified.status, classified.code, classified.message)
        }

        let admin
        try {
          admin = await repository.collection.findOne({ email: identity.email })
        } catch {
          return apiError(res, 503, 'DATABASE_UNAVAILABLE', 'The administrator directory is unavailable.')
        }

        if (!admin) {
          return apiError(res, 403, 'ADMIN_NOT_ENROLLED', 'This Firebase identity is not enrolled as an administrator. Contact an authorized operator to create an administrator account.')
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

        const secure = process.env.NODE_ENV === 'production'
        res.cookie('accessToken', accessToken, {
          httpOnly: true,
          secure,
          sameSite: 'lax',
          maxAge: 15 * 60 * 1000,
        })
        res.cookie('refreshToken', refreshToken, {
          httpOnly: true,
          secure,
          sameSite: 'lax',
          maxAge: 7 * 24 * 60 * 60 * 1000,
        })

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
        const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken
        if (req.admin?.id && refreshToken) {
          try {
            await repository.collection.updateOne(
              { _id: new ObjectId(req.admin.id) },
              { $pull: { refreshTokens: hashToken(refreshToken) } },
            ).catch(() => {})
          } catch {}
        }

        res.clearCookie('accessToken')
        res.clearCookie('refreshToken')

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
        res.clearCookie('accessToken')
        res.clearCookie('refreshToken')
        return res.json({ ok: true })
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
