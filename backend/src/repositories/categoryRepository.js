import { BaseRepository } from './baseRepository.js'
import * as model from '../models/categoryModel.js'
export class CategoryRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
