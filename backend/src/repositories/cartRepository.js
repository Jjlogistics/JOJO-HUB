import { BaseRepository } from './baseRepository.js'
import * as model from '../models/cartModel.js'
export class CartRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
