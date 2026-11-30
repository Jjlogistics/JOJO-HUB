import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAliExpressController } from '../src/controllers/aliExpressController.js'

function makeController() {
  const service = {
    getConnectionStatus: async () => ({ status: 'connected', hasAccessToken: true }),
    initiateAuthorization: async () => ({ state: 'state-1', authorizationUrl: 'https://api-sg.aliexpress.com/oauth/authorize?state=state-1' }),
    handleOAuthCallback: async () => ({ connected: true, integration: { id: 'oid-1', status: 'connected' } }),
    refreshTokensIfNeeded: async () => null,
    disconnect: async () => true,
    searchProducts: async () => ({ items: [], total: 0 }),
    getProductDetails: async () => ({ productId: '123', title: 'Test Product' }),
    queryFreight: async () => ({ shippingOptions: [], availableStock: 0 }),
    importProduct: async () => ({ id: 'prod-1', status: 'draft', supplierProductId: 'sup-1' }),
    updateImportedProduct: async () => ({ _id: 'oid-1' }),
  }
  const controller = createAliExpressController({ aliExpressService: service })
  return { controller, service }
}

function makeReqRes(overrides = {}) {
  const req = { admin: { id: 'admin-1', email: 'admin@example.com' }, query: {}, body: {}, params: {}, ...overrides }
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
  return { req, res }
}

test('AliExpressController status returns connection status', async () => {
  const { controller } = makeController()
  const { req, res } = makeReqRes()
  await controller.status(req, res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.status, 'connected')
})

test('AliExpressController status rejects unauthenticated', async () => {
  const { controller } = makeController()
  const { req, res } = makeReqRes({ admin: null })
  await controller.status(req, res)
  assert.equal(res.statusCode, 401)
})

test('AliExpressController authorize returns authorization URL', async () => {
  const { controller } = makeController()
  const { req, res } = makeReqRes({ body: { redirectUri: 'https://example.com/callback' } })
  await controller.authorize(req, res)
  assert.equal(res.statusCode, 200)
  assert.ok(res.body.data.authorizationUrl.includes('state='))
})

test('AliExpressController callback rejects missing code', async () => {
  const { controller } = makeController()
  const { req, res } = makeReqRes({ query: { state: 'state-1' } })
  await controller.callback(req, res)
  assert.equal(res.statusCode, 400)
})

test('AliExpressController callback rejects missing state', async () => {
  const { controller } = makeController()
  const { req, res } = makeReqRes({ query: { code: 'auth-code' } })
  await controller.callback(req, res)
  assert.equal(res.statusCode, 400)
})

test('AliExpressController disconnect returns disconnected true', async () => {
  const { controller } = makeController()
  const { req, res } = makeReqRes()
  await controller.disconnect(req, res)
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.data.disconnected, true)
})

test('AliExpressController importProduct rejects missing supplier product ID', async () => {
  const { controller } = makeController()
  const { req, res } = makeReqRes({ body: { productData: {} } })
  await controller.importProduct(req, res)
  assert.equal(res.statusCode, 400)
})

test('AliExpressController importProduct rejects missing product data', async () => {
  const { controller } = makeController()
  const { req, res } = makeReqRes({ body: { supplierProductId: 'sup-1' } })
  await controller.importProduct(req, res)
  assert.equal(res.statusCode, 400)
})
