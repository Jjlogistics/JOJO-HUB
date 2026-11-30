import { BaseRepository } from './baseRepository.js'
import * as model from '../models/aliExpressOAuthStateModel.js'

export class AliExpressOAuthStateRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }

  async ensureIndexes() {
    const definitions = await super.ensureIndexes(model.indexes || [])
    try {
      await this.collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    } catch {
      // TTL index is deployment-side defense in depth; expiration is always
      // enforced by the application layer on consume, so this is non-fatal.
    }
    return definitions
  }

  async createPendingAuthorization(state, { adminId, expiresAt }) {
    const validation = model.validateAliExpressOAuthState({ state, adminId, expiresAt })
    if (!validation.valid) {
      const error = new Error('Invalid OAuth state record.')
      error.code = 'ALIEXPRESS_OAUTH_STATE_INVALID'
      error.errors = validation.errors
      throw error
    }
    const result = await this.collection.insertOne(validation.value)
    return { ...validation.value, _id: result.insertedId }
  }

  /**
   * Atomically consumes a pending authorization state exactly once.
   *
   * The state is bound to the initiating administrator, so one administrator
   * cannot complete another administrator's authorization flow. Deletion and
   * validation happen in a single findOneAndDelete, so concurrent or repeated
   * consumption returns null after the first success.
   *
   * Returns the stored record when the state is valid and unexpired, otherwise
   * null (missing, expired, already consumed, or bound to another admin).
   */
  async consumePendingAuthorization(state, adminId) {
    if (!model.validateAliExpressOAuthState({ state, adminId }).valid) {
      return null
    }
    const result = await this.collection.findOneAndDelete({
      state,
      adminId,
      expiresAt: { $gt: new Date() },
    })
    return result.value || null
  }

  async findPendingAuthorization(state, adminId) {
    if (!model.validateAliExpressOAuthState({ state, adminId }).valid) {
      return null
    }
    const doc = await this.collection.findOne({
      state,
      adminId,
      expiresAt: { $gt: new Date() },
    })
    return doc || null
  }

  async purgeExpired() {
    const result = await this.collection.deleteMany({
      expiresAt: { $lte: new Date() },
    })
    return result.deletedCount
  }
}
