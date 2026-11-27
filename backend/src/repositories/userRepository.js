import { BaseRepository, DuplicateKeyError } from './baseRepository.js'
import * as model from '../models/userModel.js'

export class EmailIdentityConflictError extends Error {
  constructor() {
    super('More than one customer record matches this email identity.')
    this.name = 'EmailIdentityConflictError'
    this.code = 'EMAIL_IDENTITY_CONFLICT'
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export class UserRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }

  async findByFirebaseUid(firebaseUid, session) {
    if (typeof firebaseUid !== 'string' || !firebaseUid.trim()) return null
    return this.collection.findOne(
      { firebaseUid: firebaseUid.trim() },
      session ? { session } : undefined,
    )
  }

  async findAllByEmailNormalized(emailNormalized, session) {
    if (typeof emailNormalized !== 'string' || !emailNormalized) return []
    const matches = await this.collection.find({
      $or: [
        { emailNormalized },
        { email: new RegExp(`^${escapeRegex(emailNormalized)}$`, 'i') },
      ],
    }, session ? { session } : undefined).limit(2).toArray()
    return matches
  }

  async findByEmailNormalized(emailNormalized, session) {
    const matches = await this.findAllByEmailNormalized(emailNormalized, session)
    if (matches.length > 1) throw new EmailIdentityConflictError()
    return matches[0] || null
  }

  async createValidated(doc, session) {
    const result = model.validate(doc)
    if (!result.valid) {
      const error = new Error(result.errors.join('; '))
      error.code = 'CUSTOMER_PROFILE_INVALID'
      throw error
    }
    try {
      return await super.create(result.value, session)
    } catch (error) {
      if (error instanceof DuplicateKeyError || error?.code === 'duplicate-key') {
        error.code = 'CUSTOMER_PROFILE_CONFLICT'
      }
      throw error
    }
  }

  async updateByIdValidated(id, changes, session) {
    if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
      throw new Error('Invalid profile changes.')
    }
    const existing = await this.findById(id, session)
    if (!existing) return null
    const result = model.validate({ ...existing, ...changes })
    if (!result.valid) {
      const error = new Error(result.errors.join('; '))
      error.code = 'CUSTOMER_PROFILE_INVALID'
      throw error
    }
    const { _id, ...validated } = result.value
    try {
      return await super.updateById(id, validated, session)
    } catch (error) {
      if (error?.code === 11000) error.code = 'CUSTOMER_PROFILE_CONFLICT'
      throw error
    }
  }
}
