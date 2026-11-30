import { initializeFirebaseAdmin, FIREBASE_ADMIN_APP_NAME } from '../config/firebaseAdmin.js'
import { normalizeEmail } from '../utils/emailIdentity.js'
import { AdminRepository } from '../repositories/adminRepository.js'
import { getDatabase } from '../config/db.js'
import { permissionsForRole } from '../models/adminModel.js'

function authError(res, status, code, message) {
  return res.status(status).json({ error: { code, message } })
}

function matchesAudience(audience, projectId) {
  if (typeof audience === 'string') return audience === projectId
  return Array.isArray(audience) && audience.includes(projectId)
}

function classifyVerificationError(error) {
  const code = error?.code || ''
  const message = error?.message || ''
  if (code.includes('revoked') || message.includes('revoked') || message.includes('REVOKED_CLAIM')) {
    return { status: 401, code: 'FIREBASE_TOKEN_REVOKED', message: 'Firebase authentication has been revoked.' }
  }
  if (code.includes('expired') || message.includes('expired') || message.includes('EXPIRED')) {
    return { status: 401, code: 'FIREBASE_TOKEN_EXPIRED', message: 'Firebase authentication has expired.' }
  }
  return { status: 401, code: 'FIREBASE_TOKEN_INVALID', message: 'Firebase authentication token is invalid.' }
}

export function createFirebaseAuthMiddleware({
  initialize = initializeFirebaseAdmin,
  normalize = normalizeEmail,
} = {}) {
  return async function firebaseAuthMiddleware(req, res, next) {
    if (req.auth || req.firebaseIdentity || req.user) {
      return authError(res, 409, 'AUTHENTICATION_CONTEXT_EXISTS', 'An authentication identity is already established.')
    }

    const authorization = req.headers.authorization
    if (typeof authorization !== 'string') {
      return authError(res, 401, 'AUTHENTICATION_REQUIRED', 'Authentication is required.')
    }
    const match = /^Bearer\s+(\S+)$/i.exec(authorization)
    if (!match) {
      return authError(res, 401, 'AUTH_HEADER_MALFORMED', 'Malformed Firebase bearer authentication header.')
    }
    const token = match[1]

    let firebaseAdminResult
    try {
      firebaseAdminResult = initialize()
    } catch {
      return authError(res, 503, 'FIREBASE_ADMIN_UNAVAILABLE', 'Firebase authentication is unavailable.')
    }
    const { admin, projectId } = firebaseAdminResult
    if (!admin?.auth) {
      return authError(res, 503, 'FIREBASE_ADMIN_UNAVAILABLE', 'Firebase authentication is unavailable.')
    }

    let app
    try {
      app = admin.app(FIREBASE_ADMIN_APP_NAME)
    } catch {
      return authError(res, 503, 'FIREBASE_ADMIN_UNAVAILABLE', 'Firebase authentication is unavailable.')
    }

    let decoded
    try {
      decoded = await admin.auth(app).verifyIdToken(token, true)
    } catch (error) {
      const classified = classifyVerificationError(error)
      return authError(res, classified.status, classified.code, classified.message)
    }
    if (typeof decoded.uid !== 'string' || !decoded.uid.trim()) {
      return authError(res, 401, 'FIREBASE_UID_MISSING', 'Firebase identity is missing a UID.')
    }
    if (!matchesAudience(decoded.aud, projectId)) {
      return authError(res, 401, 'FIREBASE_AUDIENCE_INVALID', 'Firebase authentication audience is invalid.')
    }
    if (decoded.iss !== `https://securetoken.google.com/${projectId}`) {
      return authError(res, 401, 'FIREBASE_ISSUER_INVALID', 'Firebase authentication issuer is invalid.')
    }
    if (typeof decoded.email !== 'string' || !decoded.email.trim()) {
      return authError(res, 401, 'FIREBASE_EMAIL_MISSING', 'Firebase identity has no email address.')
    }
    if (decoded.email_verified !== true) {
      return authError(res, 403, 'FIREBASE_EMAIL_UNVERIFIED', 'Firebase email must be verified.')
    }

    const normalizedTokenEmail = normalize(decoded.email)
    if (!normalizedTokenEmail.valid) {
      return authError(res, 401, 'FIREBASE_EMAIL_INVALID', 'Firebase email address is invalid.')
    }

    let userRecord
    try {
      userRecord = await admin.auth(app).getUser(decoded.uid)
    } catch (error) {
      const code = error?.code || ''
      if (code.includes('auth/user-not-found')) {
        return authError(res, 401, 'FIREBASE_USER_NOT_FOUND', 'Firebase user no longer exists.')
      }
      return authError(res, 503, 'FIREBASE_ADMIN_UNAVAILABLE', 'Firebase user verification is unavailable.')
    }
    if (userRecord.disabled) {
      return authError(res, 403, 'FIREBASE_USER_DISABLED', 'Firebase user is disabled.')
    }
    if (typeof userRecord.email !== 'string' || !userRecord.email.trim()) {
      return authError(res, 401, 'FIREBASE_EMAIL_MISSING', 'Firebase identity has no current email address.')
    }
    if (userRecord.emailVerified !== true) {
      return authError(res, 403, 'FIREBASE_EMAIL_UNVERIFIED', 'Firebase email must be verified.')
    }
    const normalizedCurrentEmail = normalize(userRecord.email)
    if (!normalizedCurrentEmail.valid) {
      return authError(res, 401, 'FIREBASE_EMAIL_INVALID', 'Firebase current email address is invalid.')
    }
    if (normalizedCurrentEmail.emailNormalized !== normalizedTokenEmail.emailNormalized) {
      return authError(res, 401, 'FIREBASE_EMAIL_MISMATCH', 'Firebase email claims are stale or inconsistent.')
    }

    req.auth = { type: 'firebase', subjectId: decoded.uid }
    req.firebaseUserRecord = {
      uid: userRecord.uid,
      email: userRecord.email,
      emailVerified: userRecord.emailVerified === true,
      disabled: userRecord.disabled === true,
      displayName: typeof userRecord.displayName === 'string' ? userRecord.displayName : null,
      providerData: Array.isArray(userRecord.providerData)
        ? userRecord.providerData.map((entry) => ({
          providerId: entry?.providerId || null,
          email: typeof entry?.email === 'string' ? entry.email : null,
        })).filter((entry) => entry.providerId)
        : [],
    }
    req.firebaseIdentity = {
      uid: decoded.uid,
      email: normalizedTokenEmail.email,
      emailNormalized: normalizedTokenEmail.emailNormalized,
      emailVerified: true,
      catalogAdmin: decoded.catalogAdmin === true &&
        userRecord.customClaims?.catalogAdmin === true,
    }
    next()
  }
}

export function requireFirebaseCatalogAdmin(req, res, next) {
  if (req.firebaseIdentity?.catalogAdmin !== true) {
    return res.status(403).json({
      error: { code: 'CATALOG_ADMIN_REQUIRED', message: 'Catalog administrator access is required.' },
    })
  }
  return next()
}

/**
 * Resolves the JOJO HUB administrator identity for a verified Firebase user.
 *
 * Mounted after firebaseAuthMiddleware on administrator routes. Firebase
 * verifies the ID token; the administrator identity (role, permissions) is
 * then resolved from the MongoDB admins directory and exposed as req.admin so
 * the existing RBAC middleware (requirePermission, requireRole, ...) keeps
 * its current contract without any JWT authentication on these routes.
 */
export function createFirebaseAdminIdentityMiddleware({
  adminRepository,
  getDb = getDatabase,
} = {}) {
  return async function firebaseAdminIdentityMiddleware(req, res, next) {
    if (!req.firebaseIdentity) {
      return authError(res, 401, 'AUTHENTICATION_REQUIRED', 'Firebase authentication is required.')
    }

    const repository = adminRepository || new AdminRepository(getDb())
    let admin
    try {
      admin = await repository.collection.findOne({ email: req.firebaseIdentity.email })
    } catch {
      return authError(res, 503, 'ADMIN_DIRECTORY_UNAVAILABLE', 'The administrator directory is unavailable.')
    }
    if (!admin) {
      return authError(res, 403, 'ADMIN_NOT_ENROLLED', 'This Firebase identity is not enrolled as an administrator. Contact an authorized operator to create an administrator account.')
    }

    const role = typeof admin.role === 'string' && admin.role.length > 0 ? admin.role : 'ADMIN'
    req.admin = {
      id: admin._id.toString(),
      email: admin.email,
      role,
      permissions: permissionsForRole(role),
    }
    next()
  }
}
