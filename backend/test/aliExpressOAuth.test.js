import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AliExpressOAuthService } from '../src/services/aliExpressOAuthService.js'

function makeRepository() {
  const docs = new Map()
  return {
    collection: {
      findOne: async (filter) => {
        if (filter.provider === 'aliexpress') return docs.get('integration') || null
        return null
      },
      updateOne: async () => ({ matchedCount: 1 }),
      insertOne: async (doc) => {
        docs.set('integration', { _id: 'oid-1', ...doc })
        return { insertedId: 'oid-1' }
      },
    },
    async findByProvider() {
      return docs.get('integration') || null
    },
    async findConnected() {
      const doc = docs.get('integration')
      if (doc && doc.status === 'connected') return doc
      return null
    },
    async createIntegration(data) {
      docs.set('integration', { _id: 'oid-1', ...data })
      return { id: 'oid-1', ...data, hasAccessToken: Boolean(data.encryptedAccessToken), hasRefreshToken: Boolean(data.encryptedRefreshToken) }
    },
    async updateIntegration(filter, changes) {
      const existing = docs.get('integration')
      if (!existing) return null
      const next = { ...existing, ...changes, updatedAt: new Date() }
      docs.set('integration', next)
      return next
    },
    async disconnect() {
      docs.delete('integration')
      return { matchedCount: 1 }
    },
  }
}

const TEST_ENV = {
  ALIEXPRESS_APP_KEY: 'test-app-key',
  ALIEXPRESS_APP_SECRET: 'test-app-secret',
  ALIEXPRESS_OAUTH_CALLBACK_URL: 'https://staging.example.com/callback',
  ALIEXPRESS_BASE_URL: 'https://api-sg.aliexpress.com',
  ALIEXPRESS_TOKEN_ENCRYPTION_KEY: 'test-encryption-key-that-is-at-least-32-chars-long',
}

test('OAuth generateState returns a 64-character hex string', () => {
  const repo = makeRepository()
  const svc = new AliExpressOAuthService({ repository: repo, encryptionEnv: TEST_ENV, env: TEST_ENV })
  const state = svc.generateState()
  assert.equal(/^[0-9a-f]{64}$/.test(state), true)
})

test('OAuth buildAuthorizeUrl contains required parameters', () => {
  const repo = makeRepository()
  const svc = new AliExpressOAuthService({ repository: repo, encryptionEnv: TEST_ENV, env: TEST_ENV })
  const state = 'abcd1234'
  const url = svc.buildAuthorizeUrl({ state, redirectUri: TEST_ENV.ALIEXPRESS_OAUTH_CALLBACK_URL })
  assert.ok(url.includes('response_type=code'))
  assert.ok(url.includes(`client_id=${TEST_ENV.ALIEXPRESS_APP_KEY}`))
  assert.ok(url.includes(`state=${state}`))
  assert.ok(url.includes('redirect_uri='))
})

test('OAuth consumePendingAuthorization consumes a stored state exactly once', () => {
  const repo = makeRepository()
  const svc = new AliExpressOAuthService({ repository: repo, encryptionEnv: TEST_ENV, env: TEST_ENV })
  svc.storePendingAuthorization('state-1', { adminId: 'admin-1' })
  assert.equal(svc.consumePendingAuthorization('state-1', { adminId: 'admin-1' }), true)
  assert.equal(svc.consumePendingAuthorization('state-1', { adminId: 'admin-1' }), null)
  assert.equal(svc.consumePendingAuthorization('unknown-state', { adminId: 'admin-1' }), null)
})

test('OAuth consumePendingAuthorization rejects another administrator', () => {
  const repo = makeRepository()
  const svc = new AliExpressOAuthService({ repository: repo, encryptionEnv: TEST_ENV, env: TEST_ENV })
  svc.storePendingAuthorization('state-1', { adminId: 'admin-1' })
  assert.equal(svc.consumePendingAuthorization('state-1', { adminId: 'admin-2' }), null)
  // The originating administrator can still consume it.
  assert.equal(svc.consumePendingAuthorization('state-1', { adminId: 'admin-1' }), true)
})

test('OAuth consumePendingAuthorization rejects expired state', () => {
  const repo = makeRepository()
  const svc = new AliExpressOAuthService({ repository: repo, encryptionEnv: TEST_ENV, env: TEST_ENV })
  const store = svc._stateStore()
  svc.storePendingAuthorization('state-1', { adminId: 'admin-1' })
  const entry = store.get('state-1')
  entry.expiresAt = Date.now() - 60000
  store.set('state-1', entry)
  assert.equal(svc.consumePendingAuthorization('state-1', { adminId: 'admin-1' }), null)
})

test('OAuth consumePendingAuthorization rejects missing state', () => {
  const repo = makeRepository()
  const svc = new AliExpressOAuthService({ repository: repo, encryptionEnv: TEST_ENV, env: TEST_ENV })
  assert.equal(svc.consumePendingAuthorization(undefined, { adminId: 'admin-1' }), null)
  assert.equal(svc.consumePendingAuthorization('', { adminId: 'admin-1' }), null)
})
