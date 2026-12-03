import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAdminAliExpressController } from '../src/controllers/adminAliExpressController.js'

function mockRes() {
  const res = {}
  res.status = function (code) { this._status = code; return this }
  res.json = function (body) { this._body = body; return this }
  return res
}

function mockReq(body, admin = { id: 'admin-1' }) {
  return { admin, body: body || {} }
}

function makeTokenRepo(pendingDoc) {
  const stored = []
  const deleted = []
  let currentDoc = pendingDoc ? { ...pendingDoc } : null
  const collection = {
    findOne: async (filter) => {
      if (currentDoc && filter.appKey === currentDoc.appKey) return { ...currentDoc }
      return null
    },
    updateOne: async (filter, update, options) => {
      stored.push({ filter, update, options })
      if (!currentDoc || currentDoc.appKey !== filter.appKey) return { matchedCount: 0 }
      if (update.$set) Object.assign(currentDoc, update.$set)
      if (update.$unset) {
        for (const key of Object.keys(update.$unset)) delete currentDoc[key]
      }
      return { matchedCount: 1 }
    },
  }
  return {
    collection,
    findByAppKey: async () => (currentDoc ? { ...currentDoc } : null),
    deleteByAppKey: async (appKey) => { deleted.push(appKey); currentDoc = null; return { deletedCount: 1 } },
    stored,
    deleted,
  }
}

const FUTURE = new Date(Date.now() + 1000 * 60 * 10)
const PAST = new Date(Date.now() - 1000)
const PENDING_STATE = {
  appKey: 'test-app-key',
  oauthState: 'valid-state-1234',
  oauthStateExpiresAt: FUTURE,
  oauthRedirectUri: 'https://example.com/callback',
}

function makeController({ pendingDoc = PENDING_STATE, appKey = 'test-app-key' } = {}) {
  const tokenRepo = makeTokenRepo(pendingDoc)
  const controller = createAdminAliExpressController({
    aliexpressService: {},
    aliexpressTokenRepository: tokenRepo,
    supplierRepository: {},
    supplierProductRepository: {},
    supplierService: {},
    productRepository: {},
    activityLogService: {},
    appKey,
    appSecret: 'test-app-secret',
    encryptionKey: 'a'.repeat(32),
  })
  return { controller, tokenRepo }
}

function stubFetch(response) {
  const originalFetch = globalThis.fetch
  let captured = null
  globalThis.fetch = async (url, options) => {
    captured = { url, options }
    return response
  }
  return {
    get captured() { return captured },
    restore: () => { globalThis.fetch = originalFetch },
  }
}

const TOKEN_RESPONSE = {
  ok: true,
  status: 200,
  json: async () => ({
    aliexpress_auth_token_create_response: {
      result: {
        access_token: 'access-token-1',
        refresh_token: 'refresh-token-1',
        expires_in: 86400,
        refresh_token_timeout: 2592000,
      },
    },
  }),
}

test('initiateAuth builds the authorize URL with client_id and random state, never appSecret/encryptionKey', async () => {
  const { controller, tokenRepo } = makeController()
  const req = mockReq({ redirectUri: 'https://example.com/callback' })
  const res = mockRes()

  await controller.initiateAuth(req, res)

  assert.equal(res._status, undefined)
  assert.ok(res._body.data.authUrl)
  const url = res._body.data.authUrl
  assert.ok(url.includes('https://api-sg.aliexpress.com/oauth/authorize'), 'wrong authorize URL: ' + url)
  assert.ok(url.includes('client_id=test-app-key'), 'missing client_id: ' + url)
  assert.ok(url.includes('response_type=code'), 'missing response_type: ' + url)
  assert.ok(url.includes('force_auth=true'), 'missing force_auth: ' + url)
  assert.ok(url.includes('redirect_uri='), 'missing redirect_uri: ' + url)
  const stateMatch = url.match(/[?&]state=([^&]+)/)
  assert.ok(stateMatch, 'missing state parameter')
  assert.equal(decodeURIComponent(stateMatch[1]).length, 64, 'state must be 32 random bytes as hex')
  assert.ok(!url.includes('app_secret'), 'app_secret must not appear in authorize URL')
  assert.ok(!url.includes('encryptionKey'), 'encryptionKey must not appear in authorize URL')

  assert.equal(tokenRepo.stored.length, 1)
  const update = tokenRepo.stored[0].update.$set
  assert.equal(typeof update.oauthState, 'string')
  assert.equal(update.oauthState.length, 64)
  assert.equal(update.oauthRedirectUri, 'https://example.com/callback')
  assert.ok(update.oauthStateExpiresAt instanceof Date)
})

test('initiateAuth rejects a missing redirectUri', async () => {
  const { controller } = makeController()
  const res = mockRes()
  await controller.initiateAuth(mockReq({}), res)
  assert.equal(res._status, 400)
  assert.equal(res._body.error.code, 'MISSING_PARAMETERS')
})

test('callback rejects a mismatched OAuth state', async () => {
  const { controller } = makeController()
  const res = mockRes()
  await controller.handleCallback(mockReq({ code: 'code', state: 'wrong-state', redirectUri: 'https://example.com/callback' }), res)
  assert.equal(res._status, 400)
  assert.equal(res._body.error.code, 'INVALID_STATE')
})

test('callback rejects an expired OAuth state', async () => {
  const { controller } = makeController({ pendingDoc: { ...PENDING_STATE, oauthStateExpiresAt: PAST } })
  const res = mockRes()
  await controller.handleCallback(mockReq({ code: 'code', state: 'valid-state-1234', redirectUri: 'https://example.com/callback' }), res)
  assert.equal(res._status, 400)
  assert.equal(res._body.error.code, 'INVALID_STATE')
})

test('callback rejects a redirectUri that does not match the authorized one', async () => {
  const { controller } = makeController()
  const res = mockRes()
  await controller.handleCallback(mockReq({ code: 'code', state: 'valid-state-1234', redirectUri: 'https://evil.com/callback' }), res)
  assert.equal(res._status, 400)
  assert.equal(res._body.error.code, 'INVALID_STATE')
})

test('callback consumes state (single use): replaying the same state is rejected', async () => {
  const { controller, tokenRepo } = makeController()
  const fetch = stubFetch(TOKEN_RESPONSE)
  const req = mockReq({ code: 'code', state: 'valid-state-1234', redirectUri: 'https://example.com/callback' })
  const res1 = mockRes()
  await controller.handleCallback(req, res1)
  assert.equal(res1._status, undefined, 'first callback should succeed: ' + JSON.stringify(res1._body))

  const res2 = mockRes()
  await controller.handleCallback(req, res2)
  assert.equal(res2._status, 400)
  assert.equal(res2._body.error.code, 'INVALID_STATE')

  fetch.restore()
})

test('callback exchanges the code using server-configured credentials at /rest/auth/token/create', async () => {
  const { controller, tokenRepo } = makeController()
  const fetch = stubFetch(TOKEN_RESPONSE)
  const req = mockReq({ code: 'auth-code', state: 'valid-state-1234', redirectUri: 'https://example.com/callback' })
  const res = mockRes()

  await controller.handleCallback(req, res)
  fetch.restore()

  assert.equal(res._status, undefined)
  assert.ok(res._body.data.success)
  assert.ok(fetch.captured, 'fetch should have been called')
  assert.ok(fetch.captured.url.includes('/rest/auth/token/create'), 'wrong token URL: ' + fetch.captured.url)
  assert.equal(fetch.captured.options.method, 'POST')
  const body = Object.fromEntries(new URLSearchParams(fetch.captured.options.body))
  assert.equal(body.app_key, 'test-app-key', 'must use server-configured app key')
  assert.equal(body.grant_type, 'authorization_code')
  assert.equal(body.code, 'auth-code')
  assert.equal(body.redirect_uri, 'https://example.com/callback')
  assert.ok(body.sign, 'token request must be signed')

  // Tokens are stored encrypted with the server-configured encryption key.
  assert.equal(tokenRepo.stored.length, 2)
  const tokenUpdate = tokenRepo.stored[1].update.$set
  assert.ok(tokenUpdate.encryptedAccessToken)
  assert.ok(tokenUpdate.encryptedRefreshToken)
})

test('callback never accepts appSecret or encryptionKey from the request body', async () => {
  const { controller } = makeController()
  const fetch = stubFetch(TOKEN_RESPONSE)
  // Body includes secrets that must be ignored.
  const res = mockRes()
  await controller.handleCallback(mockReq({
    code: 'code',
    state: 'valid-state-1234',
    redirectUri: 'https://example.com/callback',
    appSecret: 'body-app-secret',
    encryptionKey: 'body-encryption-key',
    appKey: 'body-app-key',
  }), res)
  fetch.restore()
  assert.equal(res._status, undefined)
})

test('disconnect rejects an appKey different from the configured application', async () => {
  const { controller, tokenRepo } = makeController()
  const res = mockRes()
  await controller.disconnect(mockReq({ appKey: 'other-app-key' }), res)
  assert.equal(res._status, 403)
  assert.equal(res._body.error.code, 'INVALID_APP_KEY')
  assert.equal(tokenRepo.deleted.length, 0, 'tokens for another app must not be deleted')
})

test('disconnect invalidates tokens for the configured application', async () => {
  const { controller, tokenRepo } = makeController()
  const res = mockRes()
  await controller.disconnect(mockReq({ appKey: 'test-app-key' }), res)
  assert.equal(res._status, undefined)
  assert.ok(res._body.data.success)
  assert.deepEqual(tokenRepo.deleted, ['test-app-key'])
})
