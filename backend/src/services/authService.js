import { UserRepository } from '../repositories/userRepository.js'
import { hashPassword, verifyPassword, signAccessToken, signRefreshToken, verifyRefreshToken, hashToken, generateSecureToken } from '../utils/authTokens.js'
import { getDatabase } from '../config/db.js'
import { ObjectId } from 'mongodb'
import { normalizeEmail } from '../utils/emailIdentity.js'

export class AuthService {
  constructor(db, jwtSecret, jwtRefreshSecret) {
    this.users = new UserRepository(db || getDatabase())
    this.jwtSecret = jwtSecret
    this.jwtRefreshSecret = jwtRefreshSecret
  }

  getUsers() {
    try {
      const db = getDatabase()
      return new UserRepository(db)
    } catch {
      return this.users
    }
  }

  async register({ email, password, name }) {
    const users = this.getUsers()
    const emailIdentity = normalizeEmail(email)
    if (!emailIdentity.valid) throw new Error(emailIdentity.error.message)

    const existing = await users.collection.findOne({
      $or: [
        { email: emailIdentity.email },
        { emailNormalized: emailIdentity.emailNormalized },
      ],
    })
    if (existing) throw new Error('Email already in use.')
    const passwordHash = await hashPassword(password)
    const user = await users.create({
      email: emailIdentity.email,
      emailNormalized: emailIdentity.emailNormalized,
      name,
      passwordHash,
      role: 'customer',
      emailVerified: false,
      refreshTokens: [],
    })
    return this.sanitize(user)
  }

  async login({ email, password }) {
    const users = this.getUsers()
    const user = await users.collection.findOne({ email })
    if (!user || !(await verifyPassword(password, user.passwordHash))) throw new Error('Invalid credentials.')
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
    const oldHash = hashToken(refreshToken)
    const tokens = user.refreshTokens || []
    if (!tokens.includes(oldHash)) {
      await users.updateById(user._id.toString(), { refreshTokens: [] })
      throw new Error('Refresh token reuse detected. All sessions revoked.')
    }
    const newRefreshToken = signRefreshToken(user, this.jwtRefreshSecret)
    const result = await users.collection.updateOne(
      { _id: user._id, refreshTokens: oldHash },
      { $set: { refreshTokens: (tokens.filter(t => t !== oldHash)).concat([hashToken(newRefreshToken)]) } },
    )
    if (result.modifiedCount === 0) {
      await users.updateById(user._id.toString(), { refreshTokens: [] })
      throw new Error('Refresh token reuse detected. All sessions revoked.')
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
    const { passwordHash, refreshTokens, resetTokenHash, verificationTokenHash, ...rest } = user
    return rest
  }

  async getProfile(userId) {
    const users = this.getUsers()
    const user = await users.findById(userId)
    if (!user) throw new Error('User not found.')
    return this.sanitize(user)
  }

  async updateProfile(userId, changes) {
    const users = this.getUsers()
    const allowed = { name: changes.name }
    const updated = await users.updateById(userId, allowed)
    return this.sanitize(updated)
  }

  async changePassword(userId, currentPassword, newPassword) {
    const users = this.getUsers()
    const user = await users.findById(userId)
    if (!user || !(await verifyPassword(currentPassword, user.passwordHash))) throw new Error('Current password is incorrect.')
    const passwordHash = await hashPassword(newPassword)
    await users.updateById(userId, { passwordHash, refreshTokens: [] })
  }

  async createEmailVerificationToken(userId) {
    const token = generateSecureToken()
    const hash = hashToken(token)
    await this.users.updateById(userId, { verificationTokenHash: hash, verificationTokenExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) })
    return token
  }

  async verifyEmail(token) {
    const hash = hashToken(token)
    const user = await this.users.collection.findOne({ verificationTokenHash: hash, verificationTokenExpiresAt: { $gt: new Date() } })
    if (!user) throw new Error('Invalid or expired verification token.')
    await this.users.updateById(user._id.toString(), { emailVerified: true, verificationTokenHash: null, verificationTokenExpiresAt: null })
    return this.sanitize(user)
  }

  async createPasswordResetToken(email) {
    const user = await this.users.collection.findOne({ email })
    if (!user) return null
    const token = generateSecureToken()
    const hash = hashToken(token)
    await this.users.updateById(user._id.toString(), { resetTokenHash: hash, resetTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000) })
    return token
  }

  async resetPassword(token, newPassword) {
    const hash = hashToken(token)
    const user = await this.users.collection.findOne({ resetTokenHash: hash, resetTokenExpiresAt: { $gt: new Date() } })
    if (!user) throw new Error('Invalid or expired reset token.')
    const passwordHash = await hashPassword(newPassword)
    await this.users.updateById(user._id.toString(), { passwordHash, resetTokenHash: null, resetTokenExpiresAt: null, refreshTokens: [] })
  }
}
