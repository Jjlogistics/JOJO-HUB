import { BaseRepository } from './baseRepository.js'
import * as model from '../models/orderModel.js'
export class OrderRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
