import { BaseRepository } from './baseRepository.js'
import * as model from '../models/inventoryAdjustmentModel.js'
export class InventoryAdjustmentRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
  async logAdjustment(entry) {
    const result = model.validate(entry)
    if (!result.valid) {
      const error = new Error(result.errors.join('; '))
      error.code = 'INVENTORY_ADJUSTMENT_INVALID'
      throw error
    }
    return super.create(result.value)
  }
  async listForProduct(productId, options = {}) {
    return this.collection.find({ productId }, { sort: { createdAt: -1 }, ...options }).toArray()
  }
}
