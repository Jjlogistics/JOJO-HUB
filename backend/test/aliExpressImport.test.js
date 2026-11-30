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

function makeImportService({ existing = null } = {}) {
  const collection = {
    findOne: async () => existing,
    insertOne: async (doc) => ({ insertedId: 'oid-new', ...doc }),
    updateOne: async () => ({ matchedCount: 1 }),
  }
  const db = { collection: (name) => collection }
  const repository = {
    async findByProvider() { return null },
    async findConnected() { return null },
    async createIntegration() { return { id: 'oid-1', status: 'connected' } },
    async updateIntegration() { return null },
    async disconnect() { return { matchedCount: 1 } },
    collection,
  }
  const oauthService = {
    getDecryptedAccessToken: async () => 'token-123',
    getDecryptedRefreshToken: async () => null,
  }
  const svc = new AliExpressService({ repository, oauthService, env: CONFIG, db })
  return { svc, collection }
}

test('importProduct creates a draft product with supplier metadata', async () => {
  const { svc, collection } = makeImportService()
  let createdDoc = null
  collection.insertOne = async (doc) => { createdDoc = doc; return { insertedId: 'oid-new' } }
  const result = await svc.importProduct({
    supplierProductId: 'ae-1000001',
    productData: {
      name: 'Imported Widget',
      supplierProductName: 'AliExpress Widget',
      supplierCurrency: 'USD',
      supplierPrice: 1050,
      supplierStock: 500,
      supplierCategory: 'Gadgets',
      supplierBrand: 'ExampleBrand',
      supplierSourceUrl: 'https://aliexpress.com/item/1000001.html',
      supplierUrl: 'https://aliexpress.com/item/1000001.html',
      supplierImages: [{ url: 'https://example.com/img.jpg', altText: 'Widget image' }],
      supplierVariants: [{ supplierVariantId: 'v1', supplierSku: 'SKU-1', supplierPrice: 1050, supplierCurrency: 'USD', supplierStock: 100, supplierStatus: 'active' }],
      supplierShippingInfo: '5-12 business days',
    },
    adminId: 'admin-1',
    adminEmail: 'admin@example.com',
  })
  assert.equal(result.status, 'draft')
  assert.equal(result.supplierProductId, 'ae-1000001')
  assert.equal(createdDoc.supplier.supplierProductId, 'ae-1000001')
  assert.equal(createdDoc.supplier.supplierPrice, 1050)
  assert.equal(createdDoc.supplier.supplierStock, 500)
  assert.equal(createdDoc.importSource, 'aliexpress')
  assert.equal(createdDoc.importStatus, 'pending')
})

test('importProduct rejects duplicate supplier product ID', async () => {
  const { svc } = makeImportService({ existing: { _id: 'oid-existing' } })
  await assert.rejects(
    svc.importProduct({
      supplierProductId: 'ae-dup',
      productData: { name: 'Dup' },
      adminId: 'admin-1',
      adminEmail: 'admin@example.com',
    }),
    (error) => error.code === 'DUPLICATE_IMPORT'
  )
})

test('importProduct does not overwrite supplier price as selling price', async () => {
  const { svc, collection } = makeImportService()
  let createdDoc = null
  collection.insertOne = async (doc) => { createdDoc = doc; return { insertedId: 'oid-new' } }
  await svc.importProduct({
    supplierProductId: 'ae-2',
    productData: {
      name: 'Product',
      supplierPrice: 500, // supplier cost in cents
      supplierCurrency: 'USD',
    },
    adminId: 'admin-1',
    adminEmail: 'admin@example.com',
  })
  // supplierPrice is stored under supplier.supplierPrice, not priceKobo
  assert.equal(createdDoc.priceKobo, undefined)
  assert.equal(createdDoc.supplier.supplierPrice, 500)
})
