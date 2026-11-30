import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AliExpressService } from '../src/services/aliExpressService.js'

const CONFIG = {
  ALIEXPRESS_APP_KEY: 'app-key',
  ALIEXPRESS_APP_SECRET: 'app-secret',
  ALIEXPRESS_BASE_URL: 'https://api-sg.aliexpress.com',
  ALIEXPRESS_OAUTH_CALLBACK_URL: 'https://example.com/callback',
  ALIEXPRESS_TOKEN_ENCRYPTION_KEY: 'test-encryption-key-that-is-at-least-32-chars-long',
}

function makeService({ apiResponses = {}, accessToken = 'token-123', failWith = null } = {}) {
  const repository = {
    async findByProvider() { return null },
    async findConnected() { return null },
    async createIntegration() { return { id: 'oid-1', status: 'connected' } },
    async updateIntegration() { return null },
    async disconnect() { return { matchedCount: 1 } },
    collection: {
      findOne: async () => null,
      updateOne: async () => ({ matchedCount: 1 }),
    },
  }
  const oauthService = {
    getDecryptedAccessToken: async () => accessToken,
    getDecryptedRefreshToken: async () => null,
  }

  let callCount = 0
  const apiClient = {
    request: async (opts) => {
      callCount++
      if (failWith) throw failWith
      const key = opts.apiName
      if (apiResponses[key]) return apiResponses[key]
      return { ok: true, data: {}, raw: {} }
    },
  }
  const svc = new AliExpressService({ repository, oauthService, env: CONFIG })
  svc._buildApiClient = () => apiClient
  return { svc, apiClient, repository, oauthService, callCount: () => callCount }
}

test('product search returns normalized items', async () => {
  const { svc } = makeService({
    apiResponses: {
      'aliexpress.ds.text.search': {
        ok: true,
        data: [
          {
            itemId: '1000001',
            title: 'Widget A',
            itemMainPic: 'https://example.com/img.jpg',
            salePrice: '10.50',
            currency: 'USD',
            orders: 42,
          },
        ],
      },
    },
  })
  const result = await svc.searchProducts({ keyword: 'widget', countryCode: 'US', pageSize: 10, pageIndex: 1 })
  assert.equal(result.length, 1)
  assert.equal(result[0].itemId, '1000001')
  assert.equal(result[0].title, 'Widget A')
  assert.equal(result[0].currency, 'USD')
})

test('product search handles empty response', async () => {
  const { svc } = makeService({
    apiResponses: { 'aliexpress.ds.text.search': { ok: true, data: [] } },
  })
  const result = await svc.searchProducts({ keyword: 'nothing', countryCode: 'US' })
  assert.equal(result.length, 0)
})

test('product search passes pagination parameters', async () => {
  let receivedParams = null
  const { svc } = makeService({
    apiResponses: { 'aliexpress.ds.text.search': { ok: true, data: [] } },
  })
  // Wrap the apiClient to capture params
  const orig = svc._buildApiClient
  svc._buildApiClient = () => ({
    request: async (opts) => {
      receivedParams = opts.params
      return { ok: true, data: [] }
    },
  })
  await svc.searchProducts({ keyword: 'widget', countryCode: 'US', pageSize: 20, pageIndex: 2, currency: 'NGN' })
  assert.equal(receivedParams.pageSize, 20)
  assert.equal(receivedParams.pageIndex, 2)
  assert.equal(receivedParams.currency, 'NGN')
  assert.equal(receivedParams.keyWord, 'widget')
})

test('product search rejects missing authorization', async () => {
  const { svc } = makeService({ accessToken: null })
  await assert.rejects(
    svc.searchProducts({ keyword: 'widget', countryCode: 'US' }),
    (error) => error.code === 'ALIEXPRESS_NOT_AUTHORIZED'
  )
})

test('product details returns normalized data', async () => {
  const { svc } = makeService({
    apiResponses: {
      'aliexpress.ds.product.get': {
        ok: true,
        data: {
          productId: '1000001',
          productTitle: 'Widget A',
          productDescription: 'A great widget',
          productMainImageUrl: ['https://example.com/img1.jpg'],
          productVideoUrl: 'https://example.com/video.mp4',
          skuInfoList: [
            { skuId: 'sku-1', skuName: 'Red', price: '12.00', stock: 100, currency: 'USD' },
            { skuId: 'sku-2', skuName: 'Blue', price: '12.00', stock: 50, currency: 'USD' },
          ],
          totalStock: 150,
          categoryName: 'Gadgets',
          categoryId: 'cat-1',
          storeName: 'Example Store',
          storeId: 'store-1',
          currency: 'USD',
          evaluateRate: 0.95,
          evaluateCount: 120,
        },
      },
    },
  })
  const result = await svc.getProductDetails({ shipToCountry: 'US', productId: '1000001' })
  assert.equal(result.productId, '1000001')
  assert.equal(result.title, 'Widget A')
  assert.equal(result.skus.length, 2)
  assert.equal(result.skus[0].skuId, 'sku-1')
  assert.equal(result.skus[0].price, '12.00')
  assert.equal(result.stock, 150)
  assert.equal(result.category, 'Gadgets')
  assert.equal(result.store, 'Example Store')
})

test('product details handles missing optional fields', async () => {
  const { svc } = makeService({
    apiResponses: { 'aliexpress.ds.product.get': { ok: true, data: { productId: '999' } } },
  })
  const result = await svc.getProductDetails({ shipToCountry: 'US', productId: '999' })
  assert.equal(result.productId, '999')
  assert.equal(result.title, '')
  assert.equal(result.skus.length, 0)
})

test('freight query returns shipping options', async () => {
  const { svc } = makeService({
    apiResponses: {
      'aliexpress.ds.freight.query': {
        ok: true,
        data: {
          shippingList: [
            {
              shippingCompany: 'AliExpress Standard Shipping',
              shippingFee: '0.00',
              currency: 'USD',
              freeShipping: true,
              minDeliveryDays: 7,
              maxDeliveryDays: 14,
              availableStock: 100,
              shippingOrigin: 'China',
            },
            {
              shippingCompany: 'DHL',
              shippingFee: '25.00',
              currency: 'USD',
              freeShipping: false,
              minDeliveryDays: 3,
              maxDeliveryDays: 5,
              availableStock: 100,
              shippingOrigin: 'China',
            },
          ],
        },
      },
    },
  })
  const result = await svc.queryFreight({ productId: '1000001', quantity: 1, destinationCountry: 'US' })
  assert.equal(result.shippingOptions.length, 2)
  assert.equal(result.shippingOptions[0].freeShipping, true)
  assert.equal(result.shippingOptions[0].shippingFee, '0.00')
  assert.equal(result.shippingOptions[1].freeShipping, false)
  assert.equal(result.shippingOptions[1].shippingFee, '25.00')
})

test('freight query handles empty shipping list', async () => {
  const { svc } = makeService({
    apiResponses: { 'aliexpress.ds.freight.query': { ok: true, data: {} } },
  })
  const result = await svc.queryFreight({ productId: '1000001', quantity: 1, destinationCountry: 'US' })
  assert.equal(result.shippingOptions.length, 0)
})

test('freight query rejects missing authorization', async () => {
  const { svc } = makeService({ accessToken: null })
  await assert.rejects(
    svc.queryFreight({ productId: '1000001', quantity: 1, destinationCountry: 'US' }),
    (error) => error.code === 'ALIEXPRESS_NOT_AUTHORIZED'
  )
})
