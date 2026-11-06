import { BaseRepository } from './baseRepository.js'
import * as model from '../models/couponModel.js'
export class CouponRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
