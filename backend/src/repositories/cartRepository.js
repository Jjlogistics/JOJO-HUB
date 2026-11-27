import { BaseRepository } from './baseRepository.js'
import * as model from '../models/cartModel.js'

export class CartRevisionConflictError extends Error {
  constructor(message = 'Cart was updated by another request.') {
    super(message)
    this.name = 'CartRevisionConflictError'
    this.code = 'CART_REVISION_CONFLICT'
  }
}
export class CartRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }

  async findByUserId(userId, session) {
    if (typeof userId !== 'string' || !userId.trim()) return null
    return this.collection.findOne({ userId }, session ? { session } : undefined)
  }

  async createIfAbsent(userId, cartDoc, session) {
    const now = new Date()
    const doc = {
      userId,
      items: cartDoc.items || [],
      revision: 1,
      ...(Array.isArray(cartDoc.recentOperations) ? { recentOperations: cartDoc.recentOperations } : {}),
      createdAt: now,
      updatedAt: now,
    }
    try {
      await this.collection.insertOne(doc, session ? { session } : undefined)
      return { created: true, cart: doc }
    } catch (error) {
      if (error?.code === 11000) return { created: false, cart: null }
      throw error
    }
  }

  // Conditional recovery: sets revision to 1 only when the observed revision is exactly invalid (not a positive safe integer).
  // Matches missing, null, or the exact observed scalar value; for absent non-scalar values ($exists/missing key), service reloads.
  async recoverInvalidRevision(userId, observedRevision, session) {
    if (typeof userId !== 'string' || !userId.trim()) return { ok: false, cart: null }
    const now = new Date()
    let filter
    if (observedRevision == null) {
      filter = { userId, $or: [{ revision: { $exists: false } }, { revision: null }] }
    } else if (typeof observedRevision === 'number' || typeof observedRevision === 'string' || typeof observedRevision === 'boolean') {
      filter = { userId, revision: observedRevision }
    } else {
      return { ok: false, cart: null }
    }
    const result = await this.collection.findOneAndUpdate(
      filter,
      { $set: { revision: 1, updatedAt: now } },
      { returnDocument: 'after', ...(session ? { session } : {}) },
    )
    const cart = result?.value ?? result
    if (!cart) return { ok: false, cart: null }
    return { ok: true, cart }
  }

  async upgradeLegacyRevision(userId, session) {
    return this.recoverInvalidRevision(userId, null, session)
  }

  async saveIfRevisionMatches(userId, expectedRevision, cartDoc, session) {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1) {
      throw new CartRevisionConflictError('Invalid cart revision.')
    }
    const now = new Date()
    const nextRevision = expectedRevision + 1
    const result = await this.collection.findOneAndUpdate(
      { userId, revision: expectedRevision },
      { $set: { userId, items: cartDoc.items || [], revision: nextRevision, updatedAt: now } },
      { returnDocument: 'after', ...(session ? { session } : {}) },
    )
    const cart = result?.value ?? result
    if (!cart) return { ok: false, cart: null }
    return { ok: true, cart }
  }

  async findOperationReceipt(userId, operationId, session) {
    const result = await this.collection.findOne(
      { userId, 'recentOperations.operationId': operationId },
      { projection: { recentOperations: 1 }, ...(session ? { session } : {}) },
    )
    const receipts = Array.isArray(result?.recentOperations) ? result.recentOperations : []
    return receipts.find((receipt) => receipt?.operationId === operationId) || null
  }

  async saveMergeIfRevisionMatches(userId, expectedRevision, items, recentOperations, session, now = new Date()) {
    const operationId = Array.isArray(recentOperations) ? recentOperations.at(-1)?.operationId : null
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 1 ||
      !Array.isArray(recentOperations) || typeof operationId !== 'string' || !operationId.trim()) {
      throw new CartRevisionConflictError('Invalid cart revision.')
    }
    const result = await this.collection.findOneAndUpdate(
      {
        userId,
        revision: expectedRevision,
        recentOperations: {
          $not: {
            $elemMatch: {
              operationId,
              $or: [
                { expiresAt: { $gt: now } },
                { expiresAt: { $exists: false } },
                { expiresAt: null },
              ],
            },
          },
        },
      },
      {
        $set: {
          userId,
          items: items || [],
          revision: expectedRevision + 1,
          recentOperations,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after', ...(session ? { session } : {}) },
    )
    const cart = result?.value ?? result
    if (!cart) return { ok: false, cart: null }
    return { ok: true, cart }
  }

  async deleteByUserId(userId, session) {
    if (typeof userId !== 'string' || !userId.trim()) return { deletedCount: 0 }
    return this.collection.deleteOne({ userId }, session ? { session } : undefined)
  }

  // Legacy unconditional save retained for compatibility with non-concurrent callers; cart mutations use optimistic methods.
  async saveForUser(userId, cartDoc, session) {
    const now = new Date()
    const revision = Number.isSafeInteger(cartDoc?.revision) && cartDoc.revision >= 1 ? cartDoc.revision : 1
    const update = { $set: { ...cartDoc, userId, revision, updatedAt: now }, $setOnInsert: { createdAt: now } }
    const options = { upsert: true, returnDocument: 'after', ...(session ? { session } : {}) }
    const result = await this.collection.findOneAndUpdate({ userId }, update, options)
    return result?.value ?? result
  }
}

