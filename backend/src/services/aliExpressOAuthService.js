import crypto from 'node:crypto'
import { ObjectId } from 'mongodb'
import { getDatabase } from '../config/db.js'
import { AliExpressIntegrationRepository } from '../repositories/aliExpressIntegrationRepository.js'
import * as model from '../models/aliExpressIntegrationModel.js'
import { encryptToken, decryptToken, isLegacyCiphertext, reEncryptIfLegacy } from '../utils/encryption.js'
import { loadAliExpressConfig, ALIEXPRESS_OAUTH_AUTHORIZE_URL } from '../config/aliExpressConfig.js'

const STATE_TOKEN_BYTES = 32
const AUTHORIZATION_CODE_TTL_MS = 10 * 60 * 1000

function oauthEndpoint(config, path) {
  const base = config.ALIEXPRESS_BASE_URL.replace(/\/$/, '')
  return `${base}/oauth${path}`
}

async function fetchJson(url, options = {}) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 30000)
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        ...options.headers,
      },
    })
    clearTimeout(timeoutId)
    const body = await response.text()
    if (!response.ok) {
      const error = new Error(`AliExpress OAuth HTTP ${response.status}`)
      error.status = response.status
      error.responseBody = body.slice(0, 1000)
      throw error
    }
    try {
      return JSON.parse(body)
    } catch {
      const error = new Error('AliExpress OAuth returned invalid JSON')
      error.responseBody = body.slice(0, 1000)
      throw error
    }
  } finally {
    clearTimeout(timeoutId)
  }
}

export class AliExpressOAuthService {
  constructor({
    repository,
    oauthStateRepository,
    encryptionEnv = process.env,
    env = process.env,
  } = {}) {
    this.repository = repository || new AliExpressIntegrationRepository(getDatabase())
    this.oauthStateRepository = oauthStateRepository
    this.encryptionEnv = encryptionEnv
    this.env = env
    this._configCache = null
    this._pendingStates = null
  }

  _getConfig() {
    if (!this._configCache) {
      this._configCache = loadAliExpressConfig(this.env)
    }
    return this._configCache
  }

  _stateStore() {
    if (this.oauthStateRepository) return this.oauthStateRepository
    if (!this._pendingStates) this._pendingStates = new Map()
    return this._pendingStates
  }

  generateState() {
    return crypto.randomBytes(STATE_TOKEN_BYTES).toString('hex')
  }

  buildAuthorizeUrl({ state, redirectUri }) {
    const config = this._getConfig()
    const params = new URLSearchParams()
    params.set('response_type', 'code')
    params.set('client_id', config.ALIEXPRESS_APP_KEY)
    params.set('redirect_uri', redirectUri || config.ALIEXPRESS_OAUTH_CALLBACK_URL)
    params.set('state', state)
    params.set('view', 'silent')
    return `${ALIEXPRESS_OAUTH_AUTHORIZE_URL}?${params.toString()}`
  }

  async storePendingAuthorization(state, { adminId } = {}) {
    const expiresAt = new Date(Date.now() + AUTHORIZATION_CODE_TTL_MS)
    const store = this._stateStore()
    if (store.createPendingAuthorization) {
      await store.createPendingAuthorization(state, { adminId, expiresAt })
      return
    }
    store.set(state, {
      adminId,
      expiresAt: expiresAt.getTime(),
    })
  }

  consumePendingAuthorization(state, { adminId } = {}) {
    const store = this._stateStore()
    if (store.consumePendingAuthorization) {
      return store.consumePendingAuthorization(state, adminId) || null
    }
    const entry = store.get(state)
    if (!entry) return null
    if (Date.now() > entry.expiresAt) {
      store.delete(state)
      return null
    }
    if (entry.adminId !== null && entry.adminId !== undefined && entry.adminId !== adminId) {
      return null
    }
    store.delete(state)
    return true
  }

  async findPendingAuthorization(state, { adminId } = {}) {
    const store = this._stateStore()
    if (store.findPendingAuthorization) {
      return store.findPendingAuthorization(state, adminId) || null
    }
    const entry = store.get(state)
    if (!entry || Date.now() > entry.expiresAt) return null
    if (entry.adminId !== null && entry.adminId !== undefined && entry.adminId !== adminId) return null
    return entry
  }

  async exchangeAuthorizationCode({ authorizationCode, redirectUri }) {
    const config = this._getConfig()
    const params = new URLSearchParams()
    params.set('grant_type', 'authorization_code')
    params.set('client_id', config.ALIEXPRESS_APP_KEY)
    params.set('client_secret', config.ALIEXPRESS_APP_SECRET)
    params.set('code', authorizationCode)
    params.set('redirect_uri', redirectUri || config.ALIEXPRESS_OAUTH_CALLBACK_URL)

    const response = await fetchJson(oauthEndpoint(config, '/auth/token/create'), {
      method: 'POST',
      body: params.toString(),
    })

    return this._persistTokens(response)
  }

  async refreshAccessToken({ refreshToken }) {
    const config = this._getConfig()
    const params = new URLSearchParams()
    params.set('grant_type', 'refresh_token')
    params.set('client_id', config.ALIEXPRESS_APP_KEY)
    params.set('client_secret', config.ALIEXPRESS_APP_SECRET)
    params.set('refresh_token', refreshToken)

    const response = await fetchJson(oauthEndpoint(config, '/auth/token/refresh'), {
      method: 'POST',
      body: params.toString(),
    })

    return this._persistTokens(response, { refreshOnly: true })
  }

  async _persistTokens(tokenData, { refreshOnly = false } = {}) {
    const accessToken = tokenData.access_token
    const refreshToken = tokenData.refresh_token
    const expiresIn = Number(tokenData.expires_in || 0)
    const refreshExpiresIn = Number(tokenData.refresh_token_expires_in || 0)
    const aliExpressId = tokenData.aliexpress_id || tokenData.user_id

    let integration = await this.repository.findByProvider(model.INTEGRATION_PROVIDER)

    const encryptedAccess = accessToken ? encryptToken(accessToken, this.encryptionEnv) : null
    const encryptedRefresh = refreshToken ? encryptToken(refreshToken, this.encryptionEnv) : null

    const now = new Date()
    const accessExpiresAt = expiresIn > 0 ? new Date(Date.now() + expiresIn * 1000) : null
    const refreshExpiresAt = refreshExpiresIn > 0 ? new Date(Date.now() + refreshExpiresIn * 1000) : null

    if (integration) {
      const changes = {
        status: 'connected',
        aliexpressAccountId: aliExpressId || integration.aliexpressAccountId,
        authorizedAt: integration.authorizedAt || now,
        lastSuccessfulConnectionAt: now,
        lastError: null,
      }
      if (!refreshOnly) {
        if (encryptedAccess) changes.encryptedAccessToken = encryptedAccess
        if (accessExpiresAt) changes.accessTokenExpiresAt = accessExpiresAt
      }
      if (encryptedRefresh) changes.encryptedRefreshToken = encryptedRefresh
      if (refreshExpiresAt) changes.refreshTokenExpiresAt = refreshExpiresAt

      const updated = await this.repository.updateIntegration({ provider: model.INTEGRATION_PROVIDER }, changes)
      return model.sanitize(updated)
    }

    return this.repository.createIntegration({
      status: 'connected',
      aliexpressAccountId: aliExpressId || null,
      encryptedAccessToken: encryptedAccess,
      encryptedRefreshToken: encryptedRefresh,
      accessTokenExpiresAt: accessExpiresAt,
      refreshTokenExpiresAt: refreshExpiresAt,
      authorizedAt: now,
      lastSuccessfulConnectionAt: now,
    })
  }

  async getDecryptedAccessToken() {
    const doc = await this.repository.collection.findOne({ provider: model.INTEGRATION_PROVIDER })
    if (!doc || !doc.encryptedAccessToken) return null
    if (doc.accessTokenExpiresAt && new Date(doc.accessTokenExpiresAt) <= new Date()) {
      return null
    }
    try {
      const { plaintext, migrated, encrypted } = reEncryptIfLegacy(doc.encryptedAccessToken, this.encryptionEnv)
      if (migrated) {
        await this.repository.updateIntegration(
          { provider: model.INTEGRATION_PROVIDER },
          { encryptedAccessToken: encrypted },
        ).catch(() => {})
      }
      return plaintext
    } catch {
      return null
    }
  }

  async getDecryptedRefreshToken() {
    const doc = await this.repository.collection.findOne({ provider: model.INTEGRATION_PROVIDER })
    if (!doc || !doc.encryptedRefreshToken) return null
    try {
      const { plaintext, migrated, encrypted } = reEncryptIfLegacy(doc.encryptedRefreshToken, this.encryptionEnv)
      if (migrated) {
        await this.repository.updateIntegration(
          { provider: model.INTEGRATION_PROVIDER },
          { encryptedRefreshToken: encrypted },
        ).catch(() => {})
      }
      return plaintext
    } catch {
      return null
    }
  }

  async disconnect() {
    const result = await this.repository.disconnect({ provider: model.INTEGRATION_PROVIDER })
    return result.matchedCount > 0
  }
}
