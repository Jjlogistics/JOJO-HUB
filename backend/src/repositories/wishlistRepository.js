import { BaseRepository } from './baseRepository.js'
import * as model from '../models/wishlistModel.js'
export class WishlistRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
