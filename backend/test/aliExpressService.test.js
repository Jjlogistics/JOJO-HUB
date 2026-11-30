import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AliExpressService } from '../src/services/aliExpressService.js'

function makeServiceOverrides() {
  const integrationDoc = {
    _id: 'oid-1',
    provider: 'aliexpress',
    status: 'connected',
    aliexpressAccountId: 'acc_123',
    encryptedAccessToken: 'enc-access',
    encryptedRefreshToken: 'enc-refresh',
    accessTokenExpiresAt: new Date(Date.now() + 86400000),
    refreshTokenExpiresAt: new Date(Date.now() + 86400000 * 30),
    authorizedAt: new Date(),
    lastSuccessfulConnectionAt: new Date(),
    lastError: null,
    collection: {
      findOne: async (filter) => {
        if (filter.provider === 'aliexpress') return integrationDoc
        return null
      },
      updateOne: async () => ({ matchedCount: 1 }),
    },
  }
  const repository = {
    async findByProvider() { return integrationDoc },
    async findConnected() { return integrationDoc.status === 'connected' ? integrationDoc : null },
    async createIntegration() { return { id: 'oid-1', status: 'connected', hasAccessToken: true, hasRefreshToken: true } },
    async updateIntegration() { return integrationDoc },
    async disconnect() { return { matchedCount: 1 } },
    collection: integrationDoc.collection,
  }
  const oauthService = {
    generateState: () => 'state-123',
    buildAuthorizeUrl: ({ state }) => `https://api-sg.aliexpress.com/oauth/authorize?state=${state}`,
    storePendingAuthorization: async () => {},
    consumePendingAuthorization: (state, { adminId }) => state === 'state-123' && adminId === 'admin-1',
    exchangeAuthorizationCode: async () => ({ id: 'oid-1', status: 'connected' }),
    refreshAccessToken: async () => ({ id: 'oid-1', status: 'connected' }),
    getDecryptedAccessToken: async () => 'decrypted-access-token',
    getDecryptedRefreshToken: async () => 'decrypted-refresh-token',
    disconnect: async () => true,
  }
  const config = {
    ALIEXPRESS_APP_KEY: 'app-key',
    ALIEXPRESS_APP_SECRET: 'app-secret',
    ALIEXPRESS_BASE_URL: 'https://api-sg.aliexpress.com',
    ALIEXPRESS_OAUTH_CALLBACK_URL: 'https://example.com/callback',
    ALIEXPRESS_TOKEN_ENCRYPTION_KEY: 'test-encryption-key-that-is-at-least-32-chars-long',
  }
  return { repository, oauthService, config, integrationDoc }
}

test('AliExpressService getConnectionStatus returns sanitized integration', async () => {
  const { repository, oauthService, config } = makeServiceOverrides()
  const svc = new AliExpressService({ repository, oauthService, env: config })
  const result = await svc.getConnectionStatus()
  assert.equal(result.status, 'connected')
  assert.equal(result.encryptedAccessToken, undefined)
})

test('AliExpressService initiateAuthorization returns state and URL', async () => {
  const { repository, oauthService, config } = makeServiceOverrides()
  const svc = new AliExpressService({ repository, oauthService, env: config })
  const result = await svc.initiateAuthorization({ redirectUri: 'https://example.com/callback', adminId: 'admin-1' })
  assert.equal(result.state, 'state-123')
  assert.ok(result.authorizationUrl.includes('state=state-123'))
})

test('AliExpressService handleOAuthCallback exchanges code and returns connected', async () => {
  const { repository, oauthService, config } = makeServiceOverrides()
  const svc = new AliExpressService({ repository, oauthService, env: config })
  const result = await svc.handleOAuthCallback({ code: 'auth-code-1', state: 'state-123', adminId: 'admin-1' })
  assert.equal(result.connected, true)
  assert.equal(result.integration.status, 'connected')
})

test('AliExpressService handleOAuthCallback rejects missing code', async () => {
  const { repository, oauthService, config } = makeServiceOverrides()
  const svc = new AliExpressService({ repository, oauthService, env: config })
  await assert.rejects(
    svc.handleOAuthCallback({ code: '', state: 'state-123', adminId: 'admin-1' }),
    (error) => error.code === 'ALIEXPRESS_OAUTH_MISSING_CODE'
  )
})

test('AliExpressService handleOAuthCallback rejects missing state', async () => {
  const { repository, oauthService, config } = makeServiceOverrides()
  const svc = new AliExpressService({ repository, oauthService, env: config })
  await assert.rejects(
    svc.handleOAuthCallback({ code: 'auth-code-1', adminId: 'admin-1' }),
    (error) => error.code === 'ALIEXPRESS_OAUTH_MISSING_STATE'
  )
})

test('AliExpressService handleOAuthCallback rejects invalid state', async () => {
  const { repository, oauthService, config } = makeServiceOverrides()
  const svc = new AliExpressService({ repository, oauthService, env: config })
  await assert.rejects(
    svc.handleOAuthCallback({ code: 'auth-code-1', state: 'short', adminId: 'admin-1' }),
    (error) => error.code === 'ALIEXPRESS_OAUTH_INVALID_STATE'
  )
})

test('AliExpressService handleOAuthCallback rejects state bound to another administrator', async () => {
  const { repository, oauthService, config } = makeServiceOverrides()
  const svc = new AliExpressService({ repository, oauthService, env: config })
  await assert.rejects(
    svc.handleOAuthCallback({ code: 'auth-code-1', state: 'state-123', adminId: 'admin-2' }),
    (error) => error.code === 'ALIEXPRESS_OAUTH_INVALID_STATE'
  )
})

test('AliExpressService disconnect returns true', async () => {
  const { repository, oauthService, config } = makeServiceOverrides()
  const svc = new AliExpressService({ repository, oauthService, env: config })
  const result = await svc.disconnect()
  assert.equal(result, true)
})

test('AliExpressService importProduct rejects duplicate supplier product ID', async () => {
  const { repository, oauthService, config } = makeServiceOverrides()
  repository.collection.findOne = async () => ({ _id: 'existing' })
  const svc = new AliExpressService({ repository, oauthService, env: config, db: { collection: () => repository.collection } })
  await assert.rejects(
    svc.importProduct({ supplierProductId: 'dup-1', productData: {}, adminId: 'admin-1', adminEmail: 'a@b.com' }),
    (error) => error.code === 'DUPLICATE_IMPORT'
  )
})
