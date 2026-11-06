import { BaseRepository } from './baseRepository.js'
import * as model from '../models/paymentModel.js'
export class PaymentRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
}
