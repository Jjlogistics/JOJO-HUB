import { BaseRepository } from './baseRepository.js'
import * as model from '../models/activityLogModel.js'

export class ActivityLogRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }

  async log(entry) {
    const result = model.validate(entry)
    if (!result.valid) {
      const error = new Error(result.errors.join('; '))
      error.code = 'ACTIVITY_LOG_INVALID'
      throw error
    }
    return super.create(result.value)
  }

  async findAll(filter = {}, options = {}, session) {
    return super.findAll(filter, { sort: { createdAt: -1 }, ...options }, session)
  }
}
