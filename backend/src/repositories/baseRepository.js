import { ObjectId } from 'mongodb'
import { toObjectId } from '../models/common.js'

export class DuplicateKeyError extends Error {
  constructor(message = 'A record with this value already exists.') {
    super(message)
    this.name = 'DuplicateKeyError'
    this.code = 'duplicate-key'
  }
}

export class BaseRepository {
  constructor(db, collectionName) {
    this.collection = db.collection(collectionName)
  }

  _toId(id) {
    const objectId = toObjectId(id)
    if (!objectId) throw new Error('Invalid identifier.')
    return objectId
  }

  async create(doc, session) {
    try {
      const result = await this.collection.insertOne(doc, session ? { session } : undefined)
      return { ...doc, _id: result.insertedId }
    } catch (error) {
      if (error?.code === 11000) throw new DuplicateKeyError()
      throw error
    }
  }

  async findById(id, session) {
    let objectId
    try { objectId = this._toId(id) } catch { return null }
    return this.collection.findOne({ _id: objectId }, session ? { session } : undefined)
  }

  async findAll(filter = {}, options = {}, session) {
    return this.collection.find(filter, { ...options, ...(session ? { session } : {}) }).toArray()
  }

  async updateById(id, changes, session) {
    let objectId
    try { objectId = this._toId(id) } catch { return null }
    await this.collection.updateOne(
      { _id: objectId },
      { $set: { ...changes, updatedAt: new Date() } },
      session ? { session } : undefined
    )
    return this.findById(id, session)
  }

  async deleteById(id, session) {
    let objectId
    try { objectId = this._toId(id) } catch { return { deletedCount: 0 } }
    return this.collection.deleteOne({ _id: objectId }, session ? { session } : undefined)
  }

  async ensureIndexes(indexes = []) {
    for (const index of indexes) {
      await this.collection.createIndex(index.key, { unique: index.unique, sparse: index.sparse })
    }
  }
}
