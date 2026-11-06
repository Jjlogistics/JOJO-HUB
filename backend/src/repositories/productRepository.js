import { BaseRepository } from './baseRepository.js'
import * as model from '../models/productModel.js'
export class ProductRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
