import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as model from '../src/models/aliExpressIntegrationModel.js'
import { loadAliExpressConfig } from '../src/config/aliExpressConfig.js'

test('aliExpressIntegrationModel validates a complete connected integration', () => {
  const result = model.validateAliExpressIntegration({
    status: 'connected',
    aliexpressAccountId: 'acc_123',
    encryptedAccessToken: 'enc-token',
    encryptedRefreshToken: 'enc-refresh',
    accessTokenExpiresAt: new Date(Date.now() + 3600000),
    refreshTokenExpiresAt: new Date(Date.now() + 86400000),
    authorizedAt: new Date(),
    lastError: null,
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.provider, 'aliexpress')
  assert.equal(result.value.status, 'connected')
})

test('aliExpressIntegrationModel rejects invalid status', () => {
  const result = model.validateAliExpressIntegration({ status: 'not-a-status' })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('status')))
})

test('aliExpressIntegrationModel rejects invalid provider', () => {
  const result = model.validateAliExpressIntegration({ provider: 'not-aliexpress' })
  assert.equal(result.valid, false)
})

test('aliExpressIntegrationModel sanitize excludes encrypted tokens', () => {
  const sanitized = model.sanitize({
    _id: 'oid-1',
    provider: 'aliexpress',
    status: 'connected',
    encryptedAccessToken: 'secret',
    encryptedRefreshToken: 'secret',
  })
  assert.equal(sanitized.hasAccessToken, true)
  assert.equal(sanitized.hasRefreshToken, true)
  assert.equal(sanitized.encryptedAccessToken, undefined)
  assert.equal(sanitized.encryptedRefreshToken, undefined)
})

test('aliExpressIntegrationModel sanitize returns null for null input', () => {
  assert.equal(model.sanitize(null), null)
})

test('loadAliExpressConfig accepts valid config', () => {
  const config = loadAliExpressConfig({
    ALIEXPRESS_APP_KEY: 'app-key',
    ALIEXPRESS_APP_SECRET: 'app-secret',
    ALIEXPRESS_OAUTH_CALLBACK_URL: 'https://example.com/callback',
    ALIEXPRESS_BASE_URL: 'https://api-sg.aliexpress.com',
    ALIEXPRESS_TOKEN_ENCRYPTION_KEY: 'test-encryption-key-that-is-at-least-32-chars-long',
  })
  assert.equal(config.ALIEXPRESS_APP_KEY, 'app-key')
})

test('loadAliExpressConfig rejects missing app key', () => {
  assert.throws(() => loadAliExpressConfig({
    ALIEXPRESS_APP_SECRET: 'secret',
    ALIEXPRESS_OAUTH_CALLBACK_URL: 'https://example.com/callback',
    ALIEXPRESS_BASE_URL: 'https://api-sg.aliexpress.com',
    ALIEXPRESS_TOKEN_ENCRYPTION_KEY: 'test-encryption-key-that-is-at-least-32-chars-long',
  }), /ALIEXPRESS_APP_KEY/)
})

test('loadAliExpressConfig rejects short encryption key', () => {
  assert.throws(() => loadAliExpressConfig({
    ALIEXPRESS_APP_KEY: 'app-key',
    ALIEXPRESS_APP_SECRET: 'secret',
    ALIEXPRESS_OAUTH_CALLBACK_URL: 'https://example.com/callback',
    ALIEXPRESS_BASE_URL: 'https://api-sg.aliexpress.com',
    ALIEXPRESS_TOKEN_ENCRYPTION_KEY: 'short',
  }), /ALIEXPRESS_TOKEN_ENCRYPTION_KEY/)
})
