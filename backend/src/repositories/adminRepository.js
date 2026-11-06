import { BaseRepository } from './baseRepository.js'
import * as model from '../models/adminModel.js'
export class AdminRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
