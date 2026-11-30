import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { AliExpressService } from '../src/services/aliExpressService.js'
import { ProductRepository } from '../src/repositories/productRepository.js'

const ADMIN = { adminId: 'admin-1', adminEmail: 'admin@example.com' }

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

function makeService({ existing }) {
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
  const svc = new AliExpressService({ repository, db })
  svc._productRepository = productRepository
  return { svc, productRepository, collection }
}

test('updateImportedProduct accepts supplier-owned price and stock', async () => {
  const existing = existingProduct()
  const { svc, collection } = makeService({ existing })
  const updated = await svc.updateImportedProduct({
    supplierProductId: 'ae-1000001',
    changes: { supplier: { supplierPrice: 1200, supplierStock: 40 } },
    ...ADMIN,
  })
  assert.equal(updated.supplier.supplierPrice, 1200)
  assert.equal(updated.supplier.supplierStock, 40)
  // JOJO HUB selling price must remain untouched (not present on a draft import).
  assert.equal(updated.priceKobo, undefined)
  assert.equal(collection.docs.get(existing._id.toString()).priceKobo, undefined)
})

test('updateImportedProduct accepts supplier images, variants, URL and title', async () => {
  const existing = existingProduct()
  const { svc } = makeService({ existing })
  const updated = await svc.updateImportedProduct({
    supplierProductId: 'ae-1000001',
    changes: {
      supplier: {
        supplierProductName: 'Renamed Widget',
        supplierUrl: 'https://aliexpress.com/item/2000002.html',
        supplierImages: [{ url: 'https://example.com/img.jpg', altText: 'Widget' }],
        supplierVariants: [{ supplierVariantId: 'v1', supplierSku: 'SKU-1', supplierPrice: 1200, supplierCurrency: 'USD', supplierStock: 5, supplierStatus: 'active' }],
        supplierLastCheckedAt: new Date(),
      },
    },
    ...ADMIN,
  })
  assert.equal(updated.supplier.supplierProductName, 'Renamed Widget')
  assert.equal(updated.supplier.supplierUrl, 'https://aliexpress.com/item/2000002.html')
})

test('updateImportedProduct rejects attempts to overwrite the JOJO HUB selling price', async () => {
  const existing = existingProduct()
  const { svc } = makeService({ existing })
  await assert.rejects(
    svc.updateImportedProduct({
      supplierProductId: 'ae-1000001',
      changes: { priceKobo: 999 },
      ...ADMIN,
    }),
    (error) => error.code === 'VALIDATION_ERROR' && error.errors.some((e) => e.includes('priceKobo'))
  )
})

test('updateImportedProduct rejects attempts to overwrite status and description', async () => {
  const existing = existingProduct()
  const { svc, collection } = makeService({ existing })
  await assert.rejects(
    svc.updateImportedProduct({
      supplierProductId: 'ae-1000001',
      changes: { status: 'archived', description: 'supplier-owned description' },
      ...ADMIN,
    }),
    (error) => error.code === 'VALIDATION_ERROR'
  )
  const doc = collection.docs.get(existing._id.toString())
  assert.equal(doc.status, 'draft')
  assert.equal(doc.description, 'JOJO HUB maintained description')
})

test('updateImportedProduct rejects unexpected top-level fields', async () => {
  const existing = existingProduct()
  const { svc } = makeService({ existing })
  await assert.rejects(
    svc.updateImportedProduct({
      supplierProductId: 'ae-1000001',
      changes: { foo: 'bar' },
      ...ADMIN,
    }),
    (error) => error.code === 'VALIDATION_ERROR' && error.errors.some((e) => e.includes('unexpected top-level field'))
  )
})

test('updateImportedProduct rejects unknown supplier fields', async () => {
  const existing = existingProduct()
  const { svc } = makeService({ existing })
  await assert.rejects(
    svc.updateImportedProduct({
      supplierProductId: 'ae-1000001',
      changes: { supplier: { supplierCostPriceKobo: 100 } },
      ...ADMIN,
    }),
    (error) => error.code === 'VALIDATION_ERROR' && error.errors.some((e) => e.includes('unsupported supplier field'))
  )
})

test('updateImportedProduct rejects invalid supplier price and stock', async () => {
  const existing = existingProduct()
  const { svc } = makeService({ existing })
  await assert.rejects(
    svc.updateImportedProduct({
      supplierProductId: 'ae-1000001',
      changes: { supplier: { supplierPrice: -5 } },
      ...ADMIN,
    }),
    (error) => error.code === 'VALIDATION_ERROR'
  )
  await assert.rejects(
    svc.updateImportedProduct({
      supplierProductId: 'ae-1000001',
      changes: { supplier: { supplierStock: 'many' } },
      ...ADMIN,
    }),
    (error) => error.code === 'VALIDATION_ERROR'
  )
})

test('updateImportedProduct rejects invalid supplier images and variants', async () => {
  const existing = existingProduct()
  const { svc } = makeService({ existing })
  await assert.rejects(
    svc.updateImportedProduct({
      supplierProductId: 'ae-1000001',
      changes: { supplier: { supplierImages: [{ url: 'http://not-secure.com/img.jpg', altText: 'x' }] } },
      ...ADMIN,
    }),
    (error) => error.code === 'VALIDATION_ERROR'
  )
  await assert.rejects(
    svc.updateImportedProduct({
      supplierProductId: 'ae-1000001',
      changes: { supplier: { supplierVariants: [{ supplierPrice: -1 }] } },
      ...ADMIN,
    }),
    (error) => error.code === 'VALIDATION_ERROR'
  )
})

test('updateImportedProduct returns null when product is not imported', async () => {
  const { svc } = makeService({ existing: null })
  const result = await svc.updateImportedProduct({
    supplierProductId: 'ae-unknown',
    changes: { supplier: { supplierPrice: 100 } },
    ...ADMIN,
  })
  assert.equal(result, null)
})
