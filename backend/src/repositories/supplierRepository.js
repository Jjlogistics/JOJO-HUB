import { BaseRepository } from './baseRepository.js'
import * as model from '../models/supplierModel.js'

export class SupplierRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }

  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }

  async generateSupplierId() {
    const prefix = 'SUP'
    let attempts = 0
    const maxAttempts = 5
    while (attempts < maxAttempts) {
      attempts += 1
      const random = String(Math.floor(Math.random() * 900000) + 100000)
      const supplierId = `${prefix}-${random}`
      const existing = await this.collection.findOne({ supplierId })
      if (!existing) return supplierId
    }
    throw new Error('Unable to generate a unique supplier ID.')
  }

  async findBySupplierId(supplierId) {
    return this.collection.findOne({ supplierId })
  }
}
