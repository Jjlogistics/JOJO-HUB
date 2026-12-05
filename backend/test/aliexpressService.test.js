import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac, createHash } from 'node:crypto'
import { AliExpressService, createAliExpressClient, validateAliExpressConfig, encryptToken, decryptToken, isAliExpressError, aliExpressErrorCode, AliExpressError } from '../src/services/aliexpressService.js'

function makeMockFetch(responses) {
  let callIndex = 0
  return async (url, options) => {
    const response = responses[callIndex] || responses[responses.length - 1]
    callIndex++
    return {
      ok: response.ok ?? true,
      status: response.status ?? 200,
      json: async () => response.body ?? {},
    }
  }
}

function makeTokenRepository(tokens = new Map()) {
  // Pre-populate with a valid token for the test appKey
  const encryptionKey = 'a'.repeat(32)
  const now = new Date()
  const defaultToken = {
    appKey: 'test-app-key',
    encryptedAccessToken: encryptToken('test-access-token', encryptionKey),
    encryptedRefreshToken: encryptToken('test-refresh-token', encryptionKey),
    scope: 'product.read',
    expiresAt: new Date(now.getTime() + 86400000),
    refreshExpiresAt: new Date(now.getTime() + 2592000000),
  }
  tokens.set('test-app-key', defaultToken)
  
  return {
    collection: {
      findOne: async (filter) => {
        const key = filter.appKey
        return tokens.get(key) || null
      },
      updateOne: async (filter, update) => {
        const key = filter.appKey
        const existing = tokens.get(key) || { appKey: key }
        tokens.set(key, { ...existing, ...update.$set })
        return { matchedCount: 1 }
      },
      deleteOne: async (filter) => {
        const key = filter.appKey
        tokens.delete(key)
        return { deletedCount: 1 }
      },
    },
    findByAppKey: async (appKey) => tokens.get(appKey) || null,
    deleteByAppKey: async (appKey) => {
      tokens.delete(appKey)
      return { deletedCount: 1 }
    },
  }
}

const VALID_CONFIG = {
  appKey: 'test-app-key',
  appSecret: 'test-app-secret',
  encryptionKey: 'a'.repeat(32),
  tokenRepository: makeTokenRepository(),
}

test('validateAliExpressConfig validates configuration', () => {
  assert.throws(() => validateAliExpressConfig(null), /required/)
  assert.throws(() => validateAliExpressConfig({}), /app key is required/)
  assert.throws(() => validateAliExpressConfig({ appKey: 'key' }), /app secret is required/)
  assert.throws(() => validateAliExpressConfig({ appKey: 'key', appSecret: 'secret' }), /encryption key must be at least 32/)
  validateAliExpressConfig(VALID_CONFIG)
})

test('encryptToken and decryptToken are symmetric', () => {
  const encryptionKey = 'a'.repeat(32)
  const token = 'test-access-token-12345'
  const encrypted = encryptToken(token, encryptionKey)
  assert.ok(typeof encrypted === 'string' && encrypted.length > 0)
  const decrypted = decryptToken(encrypted, encryptionKey)
  assert.equal(decrypted, token)
})

test('searchProducts returns normalized products', async () => {
  const mockResponse = {
    ok: true,
    body: {
      aliexpress_ds_text_search_response: {
        result: {
          rsp_code: '200',
          products: {
            product: [{
              product_id: '12345',
              product_title: 'Test Product',
              ae_item_base_info_dto: {
                product_id: '12345',
                subject: 'Test Product',
                detail: 'Product description',
                currency_code: 'USD',
                category_id: 1001,
                product_status_type: 'active',
              },
              sale_price: '10.50',
              sale_price_currency: 'USD',
              sku_available_stock: 100,
              product_detail_url: 'https://aliexpress.com/item/12345',
              ae_multimedia_info_dto: { image_urls: 'https://img.com/1.jpg;https://img.com/2.jpg' },
              logistics_info_dto: { delivery_time: 15 },
              ae_item_sku_info_dtos: {
                ae_item_sku_info_d_t_o: [{
                  id: 'sku-1',
                  sku_code: 'SKU-001',
                  sku_price: '10.50',
                  currency_code: 'USD',
                  sku_available_stock: 50,
                  sku_stock: true,
                }],
              },
            }],
          },
        },
      },
    },
  }

  const fetchFn = makeMockFetch([mockResponse])
  const config = { ...VALID_CONFIG, tokenRepository: makeTokenRepository() }
  const client = createAliExpressClient(config, fetchFn)

  const products = await client.searchProducts({ keywords: 'test', pageNo: 1, pageSize: 20 })
  assert.equal(products.length, 1)
  assert.equal(products[0].supplierProductId, '12345')
  assert.equal(products[0].supplierName, 'Test Product')
  assert.equal(products[0].supplierPrice, 10.5)
  assert.equal(products[0].supplierCurrency, 'USD')
  assert.equal(products[0].supplierStock, 50)
  assert.ok(products[0].variants.length === 1)
  assert.equal(products[0].variants[0].supplierVariantId, 'sku-1')
  assert.ok(products[0].images.length === 2)
})

test('searchProducts bounds imported images and supplier variants to product model limits', async () => {
  const skuVariants = Array.from({ length: 105 }, (_, index) => ({
    id: `variant-${index + 1}`,
    sku_code: `SKU-${index + 1}`,
    sku_price: '10.50',
    currency_code: 'USD',
    sku_available_stock: 1,
    sku_stock: true,
  }))
  const imageUrls = Array.from(
    { length: 15 },
    (_, index) => `https://images.example.test/${index + 1}.jpg`,
  )
  const client = createAliExpressClient(
    { ...VALID_CONFIG, tokenRepository: makeTokenRepository() },
    makeMockFetch([{
      ok: true,
      body: {
        aliexpress_ds_text_search_response: {
          result: {
            rsp_code: '200',
            products: {
              product: [{
                product_id: '12345',
                product_title: 'Limited Product',
                ae_item_base_info_dto: {
                  product_id: '12345',
                  subject: 'Limited Product',
                  currency_code: 'USD',
                },
                product_detail_url: 'https://aliexpress.com/item/12345',
                ae_multimedia_info_dto: { image_urls: imageUrls.join(';') },
                ae_item_sku_info_dtos: {
                  ae_item_sku_info_d_t_o: skuVariants,
                },
              }],
            },
          },
        },
      },
    }]),
  )

  const [product] = await client.searchProducts({ keywords: 'limited' })

  assert.equal(product.images.length, 12)
  assert.equal(product.variants.length, 100)
})

test('searchProducts validates keywords', async () => {
  const fetchFn = makeMockFetch([{ ok: true, body: {} }])
  const config = { ...VALID_CONFIG, tokenRepository: makeTokenRepository() }
  const client = createAliExpressClient(config, fetchFn)

  await assert.rejects(
    client.searchProducts({ keywords: '', pageNo: 1, pageSize: 20 }),
    { code: 'invalid-argument' }
  )
  await assert.rejects(
    client.searchProducts({ keywords: 'a'.repeat(201), pageNo: 1, pageSize: 20 }),
    { code: 'invalid-argument' }
  )
})

test('getRecommendationFeed returns normalized products', async () => {
  const mockResponse = {
    ok: true,
    body: {
      aliexpress_ds_recommend_feed_get_response: {
        rsp_code: '200',
        result: {
          products: {
            integer: [{
              product_id: '67890',
              product_title: 'Feed Product',
              ae_item_base_info_dto: {
                product_id: '67890',
                subject: 'Feed Product',
                detail: 'Feed description',
                currency_code: 'USD',
                category_id: 2002,
                product_status_type: 'active',
              },
              sale_price: '25.00',
              sale_price_currency: 'USD',
              sku_available_stock: 200,
              product_detail_url: 'https://aliexpress.com/item/67890',
              ae_multimedia_info_dto: { image_urls: 'https://img.com/feed.jpg' },
              logistics_info_dto: { delivery_time: 10 },
              ae_item_sku_info_dtos: {
                ae_item_sku_info_d_t_o: [{
                  id: 'sku-feed',
                  sku_code: 'SKU-FEED',
                  sku_price: '25.00',
                  currency_code: 'USD',
                  sku_available_stock: 100,
                  sku_stock: true,
                }],
              },
            }],
          },
        },
      },
    },
  }

  const fetchFn = makeMockFetch([mockResponse])
  const config = { ...VALID_CONFIG, tokenRepository: makeTokenRepository() }
  const client = createAliExpressClient(config, fetchFn)

  const products = await client.getRecommendationFeed({ feedName: 'hot_sale', pageNo: 1, pageSize: 20 })
  assert.equal(products.length, 1)
  assert.equal(products[0].supplierProductId, '67890')
  assert.equal(products[0].supplierName, 'Feed Product')
})

test('getProductDetails returns normalized product', async () => {
  const mockResponse = {
    ok: true,
    body: {
      aliexpress_ds_product_get_response: {
        result: {
          rsp_code: '200',
          product: {
            product_id: '11111',
            product_title: 'Detail Product',
            ae_item_base_info_dto: {
              product_id: '11111',
              subject: 'Detail Product',
              detail: 'Detail description',
              currency_code: 'EUR',
              category_id: 3003,
              product_status_type: 'active',
            },
            sale_price: '50.00',
            sale_price_currency: 'EUR',
            sku_available_stock: 75,
            product_detail_url: 'https://aliexpress.com/item/11111',
            ae_multimedia_info_dto: { image_urls: 'https://img.com/detail.jpg' },
            logistics_info_dto: { delivery_time: 7 },
            ae_item_sku_info_dtos: {
              ae_item_sku_info_d_t_o: [{
                id: 'sku-detail',
                sku_code: 'SKU-DETAIL',
                sku_price: '50.00',
                currency_code: 'EUR',
                sku_available_stock: 75,
                sku_stock: true,
              }],
            },
          },
        },
      },
    },
  }

  const fetchFn = makeMockFetch([mockResponse])
  const config = { ...VALID_CONFIG, tokenRepository: makeTokenRepository() }
  const client = createAliExpressClient(config, fetchFn)

  const product = await client.getProductDetails({ supplierProductId: '11111' })
  assert.equal(product.supplierProductId, '11111')
  assert.equal(product.supplierName, 'Detail Product')
  assert.equal(product.supplierCurrency, 'EUR')
})

test('getProductDetails validates product ID', async () => {
  const fetchFn = makeMockFetch([{ ok: true, body: {} }])
  const config = { ...VALID_CONFIG, tokenRepository: makeTokenRepository() }
  const client = createAliExpressClient(config, fetchFn)

  await assert.rejects(
    client.getProductDetails({ supplierProductId: '' }),
    { code: 'invalid-argument' }
  )
  await assert.rejects(
    client.getProductDetails({ supplierProductId: 'invalid@id' }),
    { code: 'invalid-argument' }
  )
})

test('getShippingQuote returns normalized quote', async () => {
  const mockResponse = {
    ok: true,
    body: {
      aliexpress_ds_freight_query_response: {
        result: {
          rsp_code: '200',
          product_id: '22222',
          freight_result_dto: {
            freight_service_dto: [{
              service_name: 'ePacket',
              delivery_time: 12,
              freight_amount: '5.00',
              currency_code: 'USD',
            }, {
              service_name: 'DHL',
              delivery_time: 5,
              freight_amount: '25.00',
              currency_code: 'USD',
            }],
          },
        },
      },
    },
  }

  const fetchFn = makeMockFetch([mockResponse])
  const config = { ...VALID_CONFIG, tokenRepository: makeTokenRepository() }
  const client = createAliExpressClient(config, fetchFn)

  const quote = await client.getShippingQuote({
    supplierProductId: '22222',
    quantity: 2,
    destinationCountry: 'US',
    destinationZip: '90210',
  })
  assert.equal(quote.supplierProductId, '22222')
  assert.equal(quote.options.length, 2)
  assert.equal(quote.options[0].serviceName, 'ePacket')
  assert.equal(quote.options[0].deliveryTime, 12)
  assert.equal(quote.options[0].freightAmount, 5)
  assert.equal(quote.options[1].serviceName, 'DHL')
  assert.equal(quote.options[1].deliveryTime, 5)
})

test('getShippingQuote validates parameters', async () => {
  const fetchFn = makeMockFetch([{ ok: true, body: {} }])
  const config = { ...VALID_CONFIG, tokenRepository: makeTokenRepository() }
  const client = createAliExpressClient(config, fetchFn)

  await assert.rejects(
    client.getShippingQuote({ supplierProductId: '', quantity: 1, destinationCountry: 'US' }),
    { code: 'invalid-argument' }
  )
  await assert.rejects(
    client.getShippingQuote({ supplierProductId: '123', quantity: 0, destinationCountry: 'US' }),
    { code: 'invalid-argument' }
  )
  await assert.rejects(
    client.getShippingQuote({ supplierProductId: '123', quantity: 1, destinationCountry: '' }),
    { code: 'invalid-argument' }
  )
})

test('isAliExpressError and aliExpressErrorCode helpers', () => {
  const error = new AliExpressError('test-code', 'Test message', 400, '1001')
  assert.ok(isAliExpressError(error))
  assert.equal(aliExpressErrorCode(error), 'test-code')
  assert.equal(aliExpressErrorCode(new Error('regular')), 'unknown')
})

test('AliExpressService class wraps client', async () => {
  const mockResponse = {
    ok: true,
    body: {
      aliexpress_ds_text_search_response: {
        result: {
          rsp_code: '200',
          products: { product: [{ product_id: '999', product_title: 'Class Product', ae_item_base_info_dto: { product_id: '999', subject: 'Class Product', detail: '', currency_code: 'USD', category_id: 1, product_status_type: 'active' }, sale_price: '10', sale_price_currency: 'USD', sku_available_stock: 10, product_detail_url: 'https://aliexpress.com/999', ae_multimedia_info_dto: {}, logistics_info_dto: {}, ae_item_sku_info_dtos: {} }] },
        },
      },
    },
  }

  const fetchFn = makeMockFetch([mockResponse])
  const config = { ...VALID_CONFIG, tokenRepository: makeTokenRepository(), fetchFn }
  const service = new AliExpressService(config)

  // The service should use the client internally
  const products = await service.searchProducts({ keywords: 'test', pageNo: 1, pageSize: 20 })
  assert.equal(products.length, 1)
  assert.equal(products[0].supplierProductId, '999')
})

test('AliExpressService static methods', () => {
  assert.equal(typeof AliExpressService.validateAliExpressConfig, 'function')
  assert.equal(typeof AliExpressService.encryptToken, 'function')
  assert.equal(typeof AliExpressService.decryptToken, 'function')
  assert.equal(typeof AliExpressService.normalizeSupplierProductForDraft, 'function')
  assert.equal(typeof AliExpressService.isAliExpressError, 'function')
  assert.equal(typeof AliExpressService.aliExpressErrorCode, 'function')
  assert.equal(AliExpressService.AliExpressError, AliExpressError)
})

function makeRecordingFetch(responses) {
  const calls = []
  let callIndex = 0
  const fetchFn = async (url, options) => {
    const response = responses[callIndex] || responses[responses.length - 1]
    callIndex++
    const bodyParams = {}
    if (options && options.body) {
      for (const [key, value] of new URLSearchParams(options.body)) {
        bodyParams[key] = value
      }
    }
    calls.push({ url, bodyParams, options })
    return {
      ok: response.ok ?? true,
      status: response.status ?? 200,
      json: async () => response.body ?? {},
    }
  }
  return { fetchFn, calls }
}

function expectedHmac(appSecret, signString) {
  return createHmac('sha256', appSecret).update(signString, 'utf8').digest('hex').toUpperCase()
}

function canonicalFromBody(bodyParams) {
  const signed = { ...bodyParams }
  delete signed.sign
  for (const key of Object.keys(signed)) {
    if (signed[key] === undefined || signed[key] === null || signed[key] === '') {
      delete signed[key]
    }
  }
  return Object.keys(signed).sort().map((key) => `${key}${signed[key]}`).join('')
}

const SECRET = 'test-app-secret'
const ENCRYPTION_KEY = 'a'.repeat(32)
const BASE_CONFIG = {
  appKey: 'test-app-key',
  appSecret: SECRET,
  encryptionKey: ENCRYPTION_KEY,
}

test('product requests use the new platform /sync gateway, millisecond timestamps, and HMAC-SHA256 signatures', async () => {
  const encryptionKey = ENCRYPTION_KEY
  const now = new Date()
  const defaultToken = {
    appKey: 'test-app-key',
    encryptedAccessToken: encryptToken('test-access-token', encryptionKey),
    encryptedRefreshToken: encryptToken('test-refresh-token', encryptionKey),
    scope: 'product.read',
    expiresAt: new Date(now.getTime() + 86400000),
    refreshExpiresAt: new Date(now.getTime() + 2592000000),
  }
  const tokens = new Map([['test-app-key', defaultToken]])
  const tokenRepository = {
    collection: {
      findOne: async (filter) => tokens.get(filter.appKey) || null,
      updateOne: async () => ({ matchedCount: 1 }),
    },
    findByAppKey: async (appKey) => tokens.get(appKey) || null,
    deleteByAppKey: async (appKey) => { tokens.delete(appKey); return { deletedCount: 1 } },
  }

  const searchResponse = {
    ok: true,
    body: {
      aliexpress_ds_text_search_response: {
        result: {
          rsp_code: '200',
          products: { product: [] },
        },
      },
    },
  }

  const { fetchFn, calls } = makeRecordingFetch([searchResponse])
  const client = createAliExpressClient({ ...BASE_CONFIG, tokenRepository }, fetchFn)

  await client.searchProducts({ keywords: 'test', pageNo: 1, pageSize: 20 })
  assert.equal(calls.length, 1)
  assert.ok(calls[0].url.includes('/sync?method=aliexpress.ds.text.search'), 'unexpected gateway URL: ' + calls[0].url)

  const body = calls[0].bodyParams
  assert.ok(/^\d{13}$/.test(body.timestamp), 'timestamp must be epoch milliseconds: ' + body.timestamp)
  assert.equal(body.sign_method, 'sha256')
  assert.equal(body.app_key, 'test-app-key')
  assert.equal(body.access_token, 'test-access-token')
  assert.ok(body.sign, 'signature must be present')

  const signString = 'aliexpress.ds.text.search' + canonicalFromBody(body)
  const expected = expectedHmac(SECRET, signString)
  assert.equal(body.sign, expected, 'signature must be HMAC-SHA256')
  assert.notEqual(
    body.sign,
    createHash('sha256').update(signString).digest('hex').toUpperCase(),
    'signature must not be plain SHA-256',
  )
})

test('token refresh uses the /rest endpoint, rotates the refresh token, and persists atomically', async () => {
  const encryptionKey = ENCRYPTION_KEY
  const now = new Date()
  const expiredToken = {
    appKey: 'test-app-key',
    encryptedAccessToken: encryptToken('old-access-token', encryptionKey),
    encryptedRefreshToken: encryptToken('old-refresh-token', encryptionKey),
    scope: 'product.read',
    expiresAt: new Date(now.getTime() - 1000),
    refreshExpiresAt: new Date(now.getTime() + 2592000000),
  }
  const tokens = new Map([['test-app-key', expiredToken]])
  const tokenRepository = {
    collection: {
      findOne: async (filter) => tokens.get(filter.appKey) || null,
      updateOne: async (filter, update) => {
        const key = filter.appKey
        const existing = tokens.get(key) || { appKey: key }
        tokens.set(key, { ...existing, ...update.$set })
        return { matchedCount: 1 }
      },
    },
    findByAppKey: async (appKey) => tokens.get(appKey) || null,
    deleteByAppKey: async (appKey) => { tokens.delete(appKey); return { deletedCount: 1 } },
  }

  const refreshResponse = {
    ok: true,
    body: {
      aliexpress_auth_token_refresh_response: {
        result: {
          access_token: 'new-access-token',
          refresh_token: 'new-refresh-token',
          expires_in: 86400,
          refresh_token_timeout: 2592000,
        },
      },
    },
  }
  const searchResponse = {
    ok: true,
    body: {
      aliexpress_ds_text_search_response: {
        result: {
          rsp_code: '200',
          products: { product: [] },
        },
      },
    },
  }

  const { fetchFn, calls } = makeRecordingFetch([refreshResponse, searchResponse])
  const client = createAliExpressClient({ ...BASE_CONFIG, tokenRepository }, fetchFn)

  await client.searchProducts({ keywords: 'test', pageNo: 1, pageSize: 20 })
  assert.equal(calls.length, 2)

  const refreshCall = calls[0]
  assert.ok(refreshCall.url.includes('/rest/auth/token/refresh'), 'unexpected refresh URL: ' + refreshCall.url)
  const refreshBody = refreshCall.bodyParams
  assert.equal(refreshBody.grant_type, 'refresh_token')
  assert.equal(refreshBody.refresh_token, 'old-refresh-token')
  assert.ok(refreshBody.sign, 'refresh signature must be present')
  const refreshSignString = '/rest/auth/token/refresh' + canonicalFromBody(refreshBody)
  assert.equal(refreshBody.sign, expectedHmac(SECRET, refreshSignString))

  // Rotation: the stored refresh token must be the new one, not the old one.
  const stored = tokens.get('test-app-key')
  const decryptedRefresh = decryptToken(stored.encryptedRefreshToken, encryptionKey)
  assert.equal(decryptedRefresh, 'new-refresh-token', 'refresh token must be rotated')
  const decryptedAccess = decryptToken(stored.encryptedAccessToken, encryptionKey)
  assert.equal(decryptedAccess, 'new-access-token')
})