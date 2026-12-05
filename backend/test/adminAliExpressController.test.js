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

function makeProductRepository({ existingById = null, existingSupplierProduct = null } = {}) {
  let created = null
  return {
    collection: {
      findOne: async () => existingSupplierProduct,
    },
    findById: async () => existingById,
    create: async (document) => {
      created = document
      return document
    },
    get created() { return created },
  }
}

const FUTURE = new Date(Date.now() + 1000 * 60 * 10)
const PAST = new Date(Date.now() - 1000)
const PENDING_STATE = {
  appKey: 'test-app-key',
  oauthState: 'valid-state-1234',
  oauthStateExpiresAt: FUTURE,
  oauthRedirectUri: 'https://example.com/admin/aliexpress/callback',
}

function makeController({
  pendingDoc = PENDING_STATE,
  appKey = 'test-app-key',
  appSecret = 'test-app-secret',
  encryptionKey = 'a'.repeat(32),
  redirectUri = 'https://example.com/admin/aliexpress/callback',
  aliexpressService = {},
  productRepository = makeProductRepository(),
} = {}) {
  const tokenRepo = makeTokenRepo(pendingDoc)
  const controller = createAdminAliExpressController({
    aliexpressService,
    aliexpressTokenRepository: tokenRepo,
    supplierRepository: {},
    supplierProductRepository: {},
    supplierService: {},
    productRepository,
    activityLogService: {},
    appKey,
    appSecret,
    encryptionKey,
    redirectUri,
  })
  return { controller, tokenRepo, productRepository }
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
  const req = mockReq({ redirectUri: 'https://example.com/admin/aliexpress/callback' })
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
  assert.equal(update.oauthRedirectUri, 'https://example.com/admin/aliexpress/callback')
  assert.ok(update.oauthStateExpiresAt instanceof Date)
})

test('initiateAuth rejects a missing redirectUri', async () => {
  const { controller } = makeController()
  const res = mockRes()
  await controller.initiateAuth(mockReq({}), res)
  assert.equal(res._status, 400)
  assert.equal(res._body.error.code, 'MISSING_PARAMETERS')
})

test('getConfig distinguishes configured app credentials from an OAuth-connected account', async () => {
  const { controller } = makeController()
  const res = mockRes()

  await controller.getConfig(mockReq(), res)

  assert.deepEqual(res._body.data, {
    appConfigured: true,
    configured: false,
    connected: false,
  })
  assert.equal(JSON.stringify(res._body).includes('test-app-secret'), false)
  assert.equal(JSON.stringify(res._body).includes('aaaa'), false)
})

test('getConfig marks OAuth tokens with an expired refresh lifetime as disconnected', async () => {
  const { controller } = makeController({
    pendingDoc: {
      ...PENDING_STATE,
      encryptedAccessToken: 'encrypted-access',
      encryptedRefreshToken: 'encrypted-refresh',
      refreshExpiresAt: PAST,
    },
  })
  const res = mockRes()

  await controller.getConfig(mockReq(), res)

  assert.equal(res._body.data.appConfigured, true)
  assert.equal(res._body.data.connected, false)
})

test('initiateAuth reports incomplete server configuration before redirect mismatch', async () => {
  const { controller } = makeController({
    appSecret: '',
    encryptionKey: '',
    redirectUri: null,
  })
  const res = mockRes()

  await controller.initiateAuth(mockReq({ redirectUri: 'https://example.com/admin/aliexpress/callback' }), res)

  assert.equal(res._status, 503)
  assert.equal(res._body.error.code, 'ALIEXPRESS_NOT_CONFIGURED')
})

test('importProduct generates a Mongo ObjectId and valid unique slug for a draft', async () => {
  const supplierProduct = {
    supplierProductId: 'aliexpress-item-123',
    supplierName: 'Gold Pendant',
    supplierDescription: 'Pendant description',
    supplierPrice: 15,
    supplierCurrency: 'USD',
    supplierStock: 4,
    supplierStockStatus: 'active',
    supplierShippingInfo: '10 days',
    supplierUrl: 'https://aliexpress.com/item/123',
    images: [{ url: 'https://images.example.test/pendant.jpg', altText: 'Gold pendant' }],
    variants: [{
      supplierVariantId: 'variant-1',
      supplierSku: 'SKU-1',
      price: 15,
      currency: 'USD',
      stock: 4,
      status: 'active',
    }],
    category: 'Jewelry',
    brand: '',
    lastCheckedAt: new Date().toISOString(),
  }
  const productRepository = makeProductRepository()
  const { controller } = makeController({
    productRepository,
    aliexpressService: { getProductDetails: async () => supplierProduct },
  })
  const res = mockRes()

  await controller.importProduct(mockReq({
    supplierProductId: supplierProduct.supplierProductId,
    productData: {
      name: supplierProduct.supplierName,
      images: supplierProduct.images,
      variants: [{
        id: 'aliexpress-variants',
        name: 'Supplier option',
        required: true,
        status: 'active',
        options: [{
          id: 'aliexpress-option-1',
          label: 'SKU-1 (1)',
          sku: 'SKU-1',
          status: 'active',
          stockTrackingMode: 'untracked',
          stockQuantity: null,
        }],
      }],
      inventory: { trackingMode: 'untracked', quantity: null },
    },
  }), res)

  assert.equal(res._status, 201)
  assert.match(res._body.data.id, /^[a-f\d]{24}$/)
  assert.match(res._body.data.slug, /^gold-pendant-[a-f\d]{12}$/)
  assert.equal(productRepository.created.status, 'draft')
  assert.equal(productRepository.created.priceKobo, null)
  assert.equal(productRepository.created.verificationStatus, 'unverified')
  assert.equal(productRepository.created.variants[0].options[0].stockTrackingMode, 'untracked')
})

test('importProduct prevents importing the same AliExpress product twice', async () => {
  const supplierProduct = {
    supplierProductId: 'aliexpress-item-123',
    supplierName: 'Gold Pendant',
    images: [],
    variants: [],
  }
  const productRepository = makeProductRepository({
    existingSupplierProduct: { id: 'existing-product' },
  })
  const { controller } = makeController({
    productRepository,
    aliexpressService: { getProductDetails: async () => supplierProduct },
  })
  const res = mockRes()

  await controller.importProduct(mockReq({
    supplierProductId: supplierProduct.supplierProductId,
  }), res)

  assert.equal(res._status, 409)
  assert.equal(res._body.error.code, 'SUPPLIER_PRODUCT_ALREADY_IMPORTED')
  assert.equal(productRepository.created, null)
})

test('importProduct rejects price fields rather than accepting client-supplied catalog pricing', async () => {
  const { controller } = makeController()
  const res = mockRes()

  await controller.importProduct(mockReq({
    supplierProductId: 'aliexpress-item-123',
    productData: { priceKobo: 100 },
  }), res)

  assert.equal(res._status, 400)
  assert.equal(res._body.error.code, 'INVALID_PRODUCT_FIELDS')
})

test('callback rejects a mismatched OAuth state', async () => {
  const { controller } = makeController()
  const res = mockRes()
  await controller.handleCallback(mockReq({ code: 'code', state: 'wrong-state', redirectUri: 'https://example.com/admin/aliexpress/callback' }), res)
  assert.equal(res._status, 400)
  assert.equal(res._body.error.code, 'INVALID_STATE')
})

test('callback rejects an expired OAuth state', async () => {
  const { controller } = makeController({ pendingDoc: { ...PENDING_STATE, oauthStateExpiresAt: PAST } })
  const res = mockRes()
  await controller.handleCallback(mockReq({ code: 'code', state: 'valid-state-1234', redirectUri: 'https://example.com/admin/aliexpress/callback' }), res)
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
  const req = mockReq({ code: 'code', state: 'valid-state-1234', redirectUri: 'https://example.com/admin/aliexpress/callback' })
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
  const req = mockReq({ code: 'auth-code', state: 'valid-state-1234', redirectUri: 'https://example.com/admin/aliexpress/callback' })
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
  assert.equal(body.redirect_uri, 'https://example.com/admin/aliexpress/callback')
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
    redirectUri: 'https://example.com/admin/aliexpress/callback',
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
