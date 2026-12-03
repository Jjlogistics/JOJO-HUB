import { BaseRepository } from './baseRepository.js'
import * as model from '../models/aliexpressTokenModel.js'

export class AliExpressTokenRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }

  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }

  async findByAppKey(appKey) {
    return this.collection.findOne({ appKey })
  }

  async deleteByAppKey(appKey) {
    return this.collection.deleteOne({ appKey })
  }
}