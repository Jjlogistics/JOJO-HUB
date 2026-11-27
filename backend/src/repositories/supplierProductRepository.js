import { BaseRepository } from './baseRepository.js'
import * as model from '../models/supplierProductModel.js'

export class SupplierProductRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }

  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }

  async findBySupplier(supplierId) {
    return this.collection.find({ supplierId }).sort({ updatedAt: -1 }).toArray()
  }

  async findByProduct(productId) {
    return this.collection.find({ productId }).sort({ updatedAt: -1 }).toArray()
  }

  async findBySupplierAndProduct(supplierId, productId) {
    return this.collection.findOne({ supplierId, productId })
  }
}
