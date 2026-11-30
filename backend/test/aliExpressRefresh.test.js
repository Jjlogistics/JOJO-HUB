import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { AliExpressService } from '../src/services/aliExpressService.js'
import { ProductRepository } from '../src/repositories/productRepository.js'

const ADMIN = { adminId: 'admin-1', adminEmail: 'admin@example.com' }

const CONFIG = {
  ALIEXPRESS_APP_KEY: 'app-key',
  ALIEXPRESS_APP_SECRET: 'app-secret',
  ALIEXPRESS_BASE_URL: 'https://api-sg.aliexpress.com',
  ALIEXPRESS_OAUTH_CALLBACK_URL: 'https://example.com/callback',
  ALIEXPRESS_TOKEN_ENCRYPTION_KEY: 'test-encryption-key-that-is-at-least-32-chars-long',
}

function existingProduct(overrides = {}) {
  return {
    _id: new ObjectId(),
    name: 'Imported Widget',
    slug: 'imported-widget',
    status: 'draft',
    description: 'JOJO HUB maintained description',
    category: 'Gadgets',
    supplier: {
      supplierProductId: 'ae-1000001',
      supplierProductName: 'AliExpress Widget',
      supplierName: 'AliExpress Supplier',
      supplierCurrency: 'USD',
      supplierPrice: 1050,
      supplierStock: 50,
      supplierImages: [],
      supplierVariants: [],
      importStatus: 'pending',
      importSource: 'aliexpress',
    },
    supplierId: null,
    importStatus: 'pending',
    importSource: 'aliexpress',
    createdBy: 'admin-1',
    updatedBy: 'admin-1',
    revision: 1,
    ...overrides,
  }
}

function makeService({ existing, details, accessToken = 'token-123' } = {}) {
  const docs = new Map()
  if (existing) docs.set(existing._id.toString(), existing)
  const collection = {
    docs,
    async findOne(filter) {
      if (filter._id) return docs.get(filter._id.toString()) || null
      if (filter['supplier.supplierProductId']) {
        return [...docs.values()].find((d) => d.supplier.supplierProductId === filter['supplier.supplierProductId']) || null
      }
      return null
    },
    async updateOne(filter, update) {
      const id = filter._id.toString()
      const doc = docs.get(id)
      if (!doc) return { matchedCount: 0 }
      if (update.$set) Object.assign(doc, update.$set)
      return { matchedCount: 1 }
    },
  }
  const db = { collection: () => collection }
  const productRepository = new ProductRepository(db)
  const repository = {
    async findByProvider() { return null },
    async findConnected() { return null },
    async createIntegration() { return null },
    async updateIntegration() { return null },
    async disconnect() { return { matchedCount: 1 } },
  }
  const oauthService = {
    getDecryptedAccessToken: async () => accessToken,
    getDecryptedRefreshToken: async () => null,
  }
  const svc = new AliExpressService({ repository, oauthService, env: CONFIG, db })
  svc._productRepository = productRepository
  svc._buildApiClient = () => ({
    request: async () => ({ ok: true, data: details || {}, raw: {} }),
  })
  return { svc, productRepository, collection }
}

test('refreshImportedProduct updates only supplier-owned fields from fresh details', async () => {
  const existing = existingProduct()
  const { svc, collection } = makeService({
    existing,
    details: {
      productId: 'ae-1000001',
      productTitle: 'Updated Widget Title',
      productMainImageUrl: ['https://example.com/new.jpg'],
      skuInfoList: [
        { skuId: 'sku-1', skuName: 'Red', price: '13.50', stock: 80, currency: 'USD' },
      ],
      categoryName: 'Updated Gadgets',
      currency: 'USD',
    },
  })
  const result = await svc.refreshImportedProduct({ supplierProductId: 'ae-1000001', ...ADMIN })
  assert.equal(result.refreshed, true)
  const doc = collection.docs.get(existing._id.toString())
  assert.equal(doc.supplier.supplierProductName, 'Updated Widget Title')
  assert.equal(doc.supplier.supplierPrice, 13.5)
  assert.equal(doc.supplier.supplierStock, 80)
  assert.equal(doc.supplier.supplierCategory, 'Updated Gadgets')
  assert.ok(doc.supplier.supplierLastCheckedAt instanceof Date)
  // JOJO HUB-owned selling price and status are never touched by a refresh.
  assert.equal(doc.priceKobo, undefined)
  assert.equal(doc.status, 'draft')
  assert.equal(doc.description, 'JOJO HUB maintained description')
})

test('refreshImportedProduct throws when the product has not been imported', async () => {
  const { svc } = makeService({ existing: null, details: { productId: 'ae-unknown' } })
  await assert.rejects(
    svc.refreshImportedProduct({ supplierProductId: 'ae-unknown', ...ADMIN }),
    (error) => error.code === 'IMPORTED_PRODUCT_NOT_FOUND',
  )
})

test('refreshImportedProduct rejects an invalid supplier product ID', async () => {
  const { svc } = makeService({ existing: existingProduct() })
  await assert.rejects(
    svc.refreshImportedProduct({ supplierProductId: 'bad id with spaces', ...ADMIN }),
    (error) => error.code === 'VALIDATION_ERROR',
  )
})

test('refreshImportedProduct surfaces an authorization error from the supplier call', async () => {
  const existing = existingProduct()
  const { svc } = makeService({ existing, accessToken: null })
  await assert.rejects(
    svc.refreshImportedProduct({ supplierProductId: 'ae-1000001', ...ADMIN }),
    (error) => error.code === 'ALIEXPRESS_NOT_AUTHORIZED',
  )
})