import { BaseRepository } from './baseRepository.js'
import * as model from '../models/ticketModel.js'

export class TicketRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }

  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }

  async generateTicketNumber() {
    const prefix = 'JHS'
    let attempts = 0
    const maxAttempts = 5
    while (attempts < maxAttempts) {
      attempts += 1
      const random = String(Math.floor(Math.random() * 900000) + 100000)
      const ticketNumber = `${prefix}-${random}`
      const existing = await this.collection.findOne({ ticketNumber })
      if (!existing) return ticketNumber
    }
    throw new Error('Unable to generate a unique ticket number.')
  }
}
