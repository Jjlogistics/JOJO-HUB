import { UserRepository } from '../repositories/userRepository.js'
import { hashPassword, verifyPassword, signAccessToken, signRefreshToken, verifyRefreshToken, hashToken, generateSecureToken } from '../utils/authTokens.js'
import { getDatabase } from '../config/db.js'
import { ObjectId } from 'mongodb'
import { normalizeEmail } from '../utils/emailIdentity.js'
import {
  validateRegisterInput,
  validateLoginInput,
  validateProfileUpdate,
  validatePasswordChange,
  validatePassword,
} from '../utils/authValidation.js'

function emailAlreadyExistsError() {
  const error = new Error('An account with this email already exists.')
  error.code = 'EMAIL_ALREADY_EXISTS'
  return error
}

function emailNotVerifiedError() {
  const error = new Error('Please verify your email address before signing in.')
  error.code = 'EMAIL_NOT_VERIFIED'
  return error
}

function invalidVerificationTokenError() {
  const error = new Error('This verification link is invalid or has expired.')
  error.code = 'INVALID_OR_EXPIRED_VERIFICATION_TOKEN'
  return error
}

export class AuthService {
  constructor(db, jwtSecret, jwtRefreshSecret, options = {}) {
    this.users = new UserRepository(db || getDatabase())
    this.jwtSecret = jwtSecret
    this.jwtRefreshSecret = jwtRefreshSecret
    this.disableEmailVerification = options.disableEmailVerification === true
  }

  getUsers() {
    try {
      const db = getDatabase()
      return new UserRepository(db)
    } catch {
      return this.users
    }
  }

  async register(input) {
    const {
      email, password, name, emailNormalized, firstName, lastName, country, phone,
    } = validateRegisterInput(input)
    const users = this.getUsers()
    const emailIdentity = { valid: true, email, emailNormalized }

    let existing
    try {
      existing = await users.findByEmailNormalized(emailIdentity.emailNormalized)
    } catch (error) {
      if (error?.code === 'EMAIL_IDENTITY_CONFLICT' || error?.code === 11000 || error?.code === 'duplicate-key') {
        throw emailAlreadyExistsError()
      }
      throw error
    }
    if (existing) throw emailAlreadyExistsError()
    const passwordHash = await hashPassword(password)
    let user
    try {
      user = await users.create({
        email: emailIdentity.email,
        emailNormalized: emailIdentity.emailNormalized,
        name,
        ...(firstName !== undefined ? { firstName } : {}),
        ...(lastName !== undefined ? { lastName } : {}),
        ...(country !== undefined ? { country } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(firstName && lastName && country && phone ? { profileComplete: true } : {}),
        passwordHash,
        role: 'customer',
        emailVerified: false,
        refreshTokens: [],
      })
    } catch (error) {
      if (error?.code === 'EMAIL_IDENTITY_CONFLICT' || error?.code === 11000 || error?.code === 'duplicate-key') {
        throw emailAlreadyExistsError()
      }
      throw error
    }
    return this.sanitize(user)
  }

  async login(input) {
    const { email, password, emailNormalized } = validateLoginInput(input)
    const users = this.getUsers()
    const emailIdentity = { valid: true, email, emailNormalized }
    let user
    try {
      user = await users.findByEmailNormalized(emailIdentity.emailNormalized)
    } catch (error) {
      if (error?.code === 'EMAIL_IDENTITY_CONFLICT') throw new Error('Invalid credentials.')
      throw error
    }
    if (!user || !(await verifyPassword(password, user.passwordHash))) throw new Error('Invalid credentials.')
    if (!this.disableEmailVerification && user.emailVerified !== true) throw emailNotVerifiedError()
    const accessToken = signAccessToken(user, this.jwtSecret)
    const refreshToken = signRefreshToken(user, this.jwtRefreshSecret)
    await users.collection.updateOne({ _id: user._id }, { $push: { refreshTokens: hashToken(refreshToken) } })
    return { user: this.sanitize(user), accessToken, refreshToken }
  }

  async refresh(refreshToken) {
    const users = this.getUsers()
    const payload = verifyRefreshToken(refreshToken, this.jwtRefreshSecret)
    const user = await users.findById(payload.sub)
    if (!user) throw new Error('Invalid refresh token.')
    if (!this.disableEmailVerification && user.emailVerified !== true) {
      await users.collection.updateOne({ _id: user._id }, { $set: { refreshTokens: [] } })
      throw emailNotVerifiedError()
    }
    const oldHash = hashToken(refreshToken)
    const tokens = user.refreshTokens || []
    if (!tokens.includes(oldHash)) {
      // The presented token is not part of the active family. This is either a
      // genuine reuse (an already-rotated token replayed later) or a benign
      // concurrent rotation (two tabs presented the same valid token and one
      // already rotated it). Revoking the whole family on a benign race would
      // log the user out, so we reject this single request without wiping the
      // family; a true attacker replay gains no new token, and the legitimate
      // client retries with the newest cookie.
      throw new Error('Invalid refresh token.')
    }
    const newRefreshToken = signRefreshToken(user, this.jwtRefreshSecret)
    const result = await users.collection.updateOne(
      { _id: user._id, refreshTokens: oldHash },
      { $set: { refreshTokens: (tokens.filter(t => t !== oldHash)).concat([hashToken(newRefreshToken)]) } },
    )
    if (result.modifiedCount === 0) {
      // Another tab rotated the same token first. Do not revoke the family;
      // reject this request so the client retries with the newest cookie.
      throw new Error('Invalid refresh token.')
    }
    const accessToken = signAccessToken(user, this.jwtSecret)
    return { accessToken, refreshToken: newRefreshToken }
  }

  async logout(userId, refreshToken) {
    const users = this.getUsers()
    if (refreshToken) {
      await users.collection.updateOne({ _id: new ObjectId(userId) }, { $pull: { refreshTokens: hashToken(refreshToken) } })
    }
  }

  sanitize(user) {
    const rest = { ...user }
    const id = rest._id?.toString()
    for (const field of [
      '_id',
      'passwordHash',
      'refreshTokens',
      'resetTokenHash',
      'resetTokenExpiresAt',
      'verificationTokenHash',
      'verificationTokenExpiresAt',
      'firebaseUid',
    ]) {
      delete rest[field]
    }
    return {
      ...rest,
      ...(id ? { id, uid: id } : {}),
      displayName: rest.displayName || rest.name || '',
    }
  }

  async getProfile(userId) {
    const users = this.getUsers()
    const user = await users.findById(userId)
    if (!user) throw new Error('User not found.')
    return this.sanitize(user)
  }

  async updateProfile(userId, changes) {
    const users = this.getUsers()
    const allowed = validateProfileUpdate(changes)
    const updated = await users.updateById(userId, allowed)
    return this.sanitize(updated)
  }

  async changePassword(userId, currentPassword, newPassword) {
    validatePasswordChange(currentPassword, newPassword)
    const users = this.getUsers()
    const user = await users.findById(userId)
    if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) throw new Error('Current password is incorrect.')
    const passwordHash = await hashPassword(newPassword)
    await users.updateById(userId, { passwordHash, refreshTokens: [] })
  }

  async createEmailVerificationToken(userId) {
    const token = generateSecureToken()
    const hash = hashToken(token)
    const users = this.getUsers()
    const user = await users.findById(userId)
    if (!user || user.emailVerified === true) return null
    const result = await users.collection.updateOne(
      { _id: user._id, emailVerified: { $ne: true } },
      {
        $set: {
          verificationTokenHash: hash,
          verificationTokenExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      },
    )
    return result.modifiedCount === 1 ? token : null
  }

  async createEmailVerificationForEmail(email) {
    const emailIdentity = normalizeEmail(email)
    if (!emailIdentity.valid) return null
    const users = this.getUsers()
    let user
    try {
      user = await users.findByEmailNormalized(emailIdentity.emailNormalized)
    } catch (error) {
      if (error?.code === 'EMAIL_IDENTITY_CONFLICT') return null
      throw error
    }
    if (!user || user.emailVerified === true) return null
    const token = await this.createEmailVerificationToken(user._id.toString())
    return token ? { email: user.email, token } : null
  }

  async verifyEmail(token) {
    if (typeof token !== 'string' || !/^[a-f\d]{64}$/i.test(token)) {
      throw invalidVerificationTokenError()
    }
    const hash = hashToken(token)
    const users = this.getUsers()
    const user = await users.collection.findOneAndUpdate(
      {
        verificationTokenHash: hash,
        verificationTokenExpiresAt: { $gt: new Date() },
        emailVerified: { $ne: true },
      },
      {
        $set: {
          emailVerified: true,
          verificationTokenHash: null,
          verificationTokenExpiresAt: null,
        },
      },
      { returnDocument: 'after' },
    )
    if (!user) throw invalidVerificationTokenError()
    return this.sanitize(user)
  }

  async createPasswordResetToken(email) {
    const emailIdentity = normalizeEmail(email)
    if (!emailIdentity.valid) return null
    let user
    try {
      user = await this.getUsers().findByEmailNormalized(emailIdentity.emailNormalized)
    } catch (error) {
      if (error?.code === 'EMAIL_IDENTITY_CONFLICT') return null
      throw error
    }
    if (!user) return null
    const token = generateSecureToken()
    const hash = hashToken(token)
    await this.users.updateById(user._id.toString(), { resetTokenHash: hash, resetTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000) })
    return token
  }

  async resetPassword(token, newPassword) {
    validatePassword(newPassword, 'New password')
    const hash = hashToken(token)
    const user = await this.users.collection.findOne({ resetTokenHash: hash, resetTokenExpiresAt: { $gt: new Date() } })
    if (!user) throw new Error('Invalid or expired reset token.')
    const passwordHash = await hashPassword(newPassword)
    await this.users.updateById(user._id.toString(), { passwordHash, resetTokenHash: null, resetTokenExpiresAt: null, refreshTokens: [] })
  }
}
