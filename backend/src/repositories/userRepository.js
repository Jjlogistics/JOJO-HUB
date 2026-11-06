import { BaseRepository } from './baseRepository.js'
import * as model from '../models/userModel.js'
export class UserRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
