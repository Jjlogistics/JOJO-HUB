import { BaseRepository } from './baseRepository.js'
import * as model from '../models/addressModel.js'

export class AddressRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }

  async findByUserId(userId, session) {
    return this.collection
      .find({ userId }, session ? { session } : undefined)
      .sort({ createdAt: 1 })
      .toArray()
  }

  async createValidated(doc, session) {
    const result = model.validateAddress(doc)
    if (!result.valid) {
      const error = new Error(result.errors.join('; '))
      error.code = 'ADDRESS_INVALID'
      throw error
    }
    return super.create(result.value, session)
  }

  async updateByIdValidated(id, changes, session) {
    const existing = await this.findById(id, session)
    if (!existing) return null
    const result = model.validateAddress({ ...existing, ...changes })
    if (!result.valid) {
      const error = new Error(result.errors.join('; '))
      error.code = 'ADDRESS_INVALID'
      throw error
    }
    const { _id, ...validated } = result.value
    return super.updateById(id, validated, session)
  }
}