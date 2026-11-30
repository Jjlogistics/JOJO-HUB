import { BaseRepository } from './baseRepository.js'
import * as model from '../models/aliExpressIntegrationModel.js'

export class AliExpressIntegrationRepository extends BaseRepository {
  constructor(db) { super(db, model.COLLECTION) }

  async ensureIndexes() { return super.ensureIndexes(model.indexes || []) }

  async findByProvider(provider) {
    return this.collection.findOne({ provider })
  }

  async findConnected() {
    return this.collection.findOne({
      provider: model.INTEGRATION_PROVIDER,
      status: 'connected',
    })
  }

  async createIntegration(data) {
    const existing = await this.findByProvider(data.provider || model.INTEGRATION_PROVIDER)
    if (existing) {
      const error = new Error('An AliExpress integration already exists.')
      error.code = 'INTEGRATION_ALREADY_EXISTS'
      throw error
    }
    const created = await this.create(data)
    return model.sanitize(created)
  }

  async updateIntegration(filter, changes) {
    const result = await this.collection.updateOne(filter, { $set: { ...changes, updatedAt: new Date() } })
    if (result.matchedCount === 0) return null
    return this.collection.findOne(filter)
  }

  async disconnect(filter) {
    return this.collection.updateOne(filter, {
      $set: {
        status: 'disconnected',
        encryptedAccessToken: null,
        encryptedRefreshToken: null,
        accessTokenExpiresAt: null,
        refreshTokenExpiresAt: null,
        aliexpressAccountId: null,
        authorizedAt: null,
        lastSuccessfulConnectionAt: null,
        lastRefreshAttemptAt: null,
        lastError: null,
        updatedAt: new Date(),
      },
    })
  }
}
