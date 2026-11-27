import { BaseRepository } from './baseRepository.js'
import * as model from '../models/paymentReconciliationModel.js'

export class PaymentReconciliationRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }
  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }
  async findByPaymentId(paymentId) {
    if (paymentId === undefined || paymentId === null) return null
    return this.collection.findOne({ paymentId: String(paymentId) })
  }
  async findByOrderId(orderId) {
    if (orderId === undefined || orderId === null) return []
    return this.collection.find({ orderId: String(orderId) }).sort({ createdAt: -1 }).toArray()
  }
}