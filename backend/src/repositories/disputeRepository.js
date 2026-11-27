import { BaseRepository } from './baseRepository.js'
import * as model from '../models/disputeModel.js'
export class DisputeRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
  async findByCustomer(customerId) { return this.collection.find({ customerId }).sort({ createdAt: -1 }).toArray() }
  async findByOrder(orderId) { return this.collection.find({ orderId }).sort({ createdAt: -1 }).toArray() }
}
