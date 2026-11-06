import { BaseRepository } from './baseRepository.js'
import * as model from '../models/notificationModel.js'
export class NotificationRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
