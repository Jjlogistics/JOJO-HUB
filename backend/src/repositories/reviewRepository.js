import { BaseRepository } from './baseRepository.js'
import * as model from '../models/reviewModel.js'
export class ReviewRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
