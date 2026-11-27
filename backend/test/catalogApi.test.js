import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { CatalogService } from '../src/services/catalogService.js'
import { createCatalogController } from '../src/controllers/catalogController.js'
import { requireFirebaseCatalogAdmin } from '../src/middleware/firebaseAuthMiddleware.js'
import { createCatalogRoutes } from '../src/routes/catalogRoutes.js'
import { createAdminCatalogRoutes } from '../src/routes/adminCatalogRoutes.js'
import { ProductRepository } from '../src/repositories/productRepository.js'
import { createAdminCatalogController } from '../src/controllers/adminCatalogController.js'

function mockResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
}

function getPath(document, path) {
  return path.split('.').reduce((value, part) => value?.[part], document)
}

function matchesValue(value, query) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) {
    return value === query
  }
  if (Object.hasOwn(query, '$regex')) {
    const pattern = new RegExp(query.$regex, query.$options || '')
    return typeof value === 'string' && pattern.test(value)
  }
  if (Object.hasOwn(query, '$elemMatch')) {
    return Array.isArray(value) && value.some((entry) => matchesValue(entry, query.$elemMatch))
  }
  if (Object.hasOwn(query, '$type') && !(query.$type === 'number' ? typeof value === 'number' : true)) {
    return false
  }
  if (Object.hasOwn(query, '$in') && !query.$in.some((entry) => String(entry) === String(value))) {
    return false
  }
  if (Object.hasOwn(query, '$gt') && !(value > query.$gt)) return false
  if (Object.hasOwn(query, '$gte') && !(value >= query.$gte)) return false
  if (Object.hasOwn(query, '$lt') && !(value < query.$lt)) return false
  if (Object.hasOwn(query, '$lte') && !(value <= query.$lte)) return false
  const operators = ['$in', '$gt', '$gte', '$lt', '$lte', '$type']
  return Object.keys(query).every((key) => operators.includes(key))
}

function matchesFilter(document, filter) {
  return Object.entries(filter).every(([key, query]) => {
    if (key === '$and') return query.every((clause) => matchesFilter(document, clause))
    if (key === '$or') return query.some((clause) => matchesFilter(document, clause))
    return matchesValue(getPath(document, key), query)
  })
}

function catalogProduct({
  id,
  name = id,
  slug = id,
  categorySlug = 'flowers',
  status = 'published',
  priceKobo = 10000,
  quantity = 1,
  trackingMode = 'tracked',
  tags = [],
  variants = [],
} = {}) {
  const verifiedAt = new Date('2026-11-06T00:00:00.000Z')
  return {
    _id: id,
    id,
    slug,
    name,
    description: `${name} description`,
    category: categorySlug === 'flowers' ? 'Flowers' : 'Other',
    categoryId: `${categorySlug}-id`,
    categorySlug,
    tags,
    status,
    verificationStatus: 'verified',
    baseCurrency: 'NGN',
    priceKobo,
    priceVerification: {
      status: 'verified',
      sourceRef: 'https://admin.jojohub.local/price-evidence',
      verificationMethod: 'admin-attestation-v1',
      verifiedBy: 'catalog-admin',
      verifiedAt,
    },
    images: [{ url: '/products/test.svg', altText: name, order: 0, primary: true }],
    variants,
    inventory: {
      trackingMode,
      quantity: trackingMode === 'tracked' ? quantity : null,
    },
    availability: {
      status: 'verified',
      sourceRef: 'https://admin.jojohub.local/availability-evidence',
      verificationMethod: 'admin-attestation-v1',
      verifiedBy: 'catalog-admin',
      verifiedAt,
    },
    createdBy: 'catalog-admin',
    updatedBy: 'catalog-admin',
    revision: 1,
    updatedAt: verifiedAt,
  }
}

function createMemoryCatalogService(documents) {
  const collection = {
    find(filter, options = {}) {
      const sortFields = Object.entries(options.sort || {})
      const found = documents.filter((document) => matchesFilter(document, filter))
      found.sort((left, right) => {
        for (const [field, direction] of sortFields) {
          const a = getPath(left, field)
          const b = getPath(right, field)
          if (a === b) continue
          if (a == null) return -direction
          if (b == null) return direction
          return (a < b ? -1 : 1) * direction
        }
        return 0
      })
      const start = options.skip || 0
      const end = options.limit == null ? undefined : start + options.limit
      return { toArray: async () => found.slice(start, end) }
    },
    async findOne(filter) {
      return documents.find((document) => matchesFilter(document, filter)) || null
    },
    async countDocuments(filter) {
      return documents.filter((document) => matchesFilter(document, filter)).length
    },
  }
  const repository = new ProductRepository({ collection: () => collection })
  return new CatalogService(repository, { findAll: async () => [] })
}

async function withServer(app, run) {
  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, () => resolve(listeningServer))
  })
  try {
    const { port } = server.address()
    await run(`http://127.0.0.1:${port}`)
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
}

test('catalog controller rejects invalid pagination including limit above max', async () => {
  const controller = createCatalogController({
    listProducts: async () => ({ items: [], pagination: {} }),
  })
  for (const [query, expectedCode] of [
    [{ page: '-1' }, 'INVALID_PAGINATION'],
    [{ page: '0' }, 'INVALID_PAGINATION'],
    [{ limit: '0' }, 'INVALID_PAGINATION'],
    [{ limit: '51' }, 'INVALID_PAGINATION'],
    [{ limit: 'abc' }, 'INVALID_PAGINATION'],
  ]) {
    const res = mockResponse()
    await controller.listProducts({ query }, res)
    assert.equal(res.statusCode, 400)
    assert.equal(res.body.error.code, expectedCode)
  }
})

test('catalog controller forwards max limit 50 and valid subcategory/sort filters', async () => {
  let receivedQuery
  const controller = createCatalogController({
    listProducts: async (query) => {
      receivedQuery = query
      return { items: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false } }
    },
  })
  const res = mockResponse()
  await controller.listProducts({
    query: {
      limit: '50', categorySlug: 'flowers', subcategorySlug: 'bouquets',
      availability: 'in-stock', sort: 'price-asc', minPriceKobo: '1000', maxPriceKobo: '5000',
    },
  }, res)
  assert.equal(res.statusCode, 200)
  assert.equal(receivedQuery.limit, 50)
  assert.equal(receivedQuery.subcategorySlug, 'bouquets')
  assert.equal(receivedQuery.availability, 'in-stock')
  assert.equal(receivedQuery.sort, 'price-asc')
  assert.equal(receivedQuery.minPriceKobo, 1000)
  assert.equal(res.body.products?.length, 0)
  assert.equal(res.body.pagination.hasNextPage, false)
  assert.equal(res.body.pagination.hasPreviousPage, false)
})

test('category endpoint validates and forwards pagination filters', async () => {
  let receivedSlug
  let receivedQuery
  const controller = createCatalogController({
    getCategoryProducts: async (slug, query) => {
      receivedSlug = slug
      receivedQuery = query
      return { items: [], pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 1, hasNextPage: false, hasPreviousPage: query.page > 1 } }
    },
  })
  const res = mockResponse()
  await controller.getCategory({
    params: { slug: 'flowers' },
    query: { page: '2', limit: '5', search: 'rose' },
  }, res)
  assert.equal(res.statusCode, 200)
  assert.equal(receivedSlug, 'flowers')
  assert.equal(receivedQuery.page, 2)
  assert.equal(receivedQuery.limit, 5)
  assert.equal(receivedQuery.search, 'rose')
})

test('catalog controller rejects unsupported sort, availability, and price filters', async () => {
  const controller = createCatalogController({
    listProducts: async () => ({ items: [], pagination: {} }),
  })
  for (const [query, expectedCode] of [
    [{ sort: 'supplier-cost' }, 'INVALID_SORT'],
    [{ sort: '' }, 'INVALID_SORT'],
    [{ availability: 'unknown' }, 'INVALID_AVAILABILITY'],
    [{ minPriceKobo: '-1' }, 'INVALID_PRICE_FILTER'],
    [{ minPriceKobo: '100', maxPriceKobo: '10' }, 'INVALID_PRICE_FILTER'],
    [{ search: ['rose', 'tulip'] }, 'INVALID_SEARCH'],
  ]) {
    const res = mockResponse()
    await controller.listProducts({ query }, res)
    assert.equal(res.statusCode, 400)
    assert.equal(res.body.error.code, expectedCode)
  }
})

test('catalog controller maps database read failures to generic API errors', async () => {
  const controller = createCatalogController({
    async listProducts() { throw new Error('private database details') },
    async getProduct() { throw new Error('private database details') },
    async listCategories() { throw new Error('private database details') },
    async getCategoryProducts() { throw new Error('private database details') },
  })
  const cases = [
    [controller.listProducts, { query: {} }, 'CATALOGUE_READ_FAILED'],
    [controller.getProduct, { params: { identifier: 'product' } }, 'CATALOGUE_READ_FAILED'],
    [controller.listCategories, {}, 'CATEGORY_READ_FAILED'],
    [controller.getCategory, { params: { slug: 'flowers' }, query: {} }, 'CATALOGUE_READ_FAILED'],
  ]
  for (const [handler, request, code] of cases) {
    const response = mockResponse()
    await handler(request, response)
    assert.equal(response.statusCode, 500)
    assert.equal(response.body.error.code, code)
    assert.equal(JSON.stringify(response.body).includes('private database details'), false)
  }
})

test('catalog service adds published-only repository reads and pagination', async () => {
  let receivedFilter
  let receivedOptions
  const repository = {
    collection: { countDocuments: async () => 1 },
    async findPublished(filter, options) {
      receivedFilter = filter
      receivedOptions = options
      return [{
        status: 'published',
        id: 'catalog-product',
        firebaseProductId: null,
        name: 'Catalogue product',
        slug: 'catalogue-product',
        description: 'A customer-facing description.',
        category: 'Flowers',
        categorySlug: 'flowers',
        subcategory: '',
        subcategorySlug: '',
        tags: [],
        baseCurrency: 'NGN',
        priceKobo: 10000,
        images: [{ url: '/products/flower.svg', altText: 'Flowers', order: 1, primary: true }],
        variants: [],
        inventory: { trackingMode: 'tracked', quantity: 2 },
        availability: { status: 'verified' },
        priceVerification: { status: 'verified' },
        verificationStatus: 'verified',
        specialDeliveryType: null,
        supplier: { supplierName: 'Private supplier' },
      }]
    },
  }
  const service = new CatalogService(repository, { findAll: async () => [] })
  const result = await service.listProducts({ page: 2, limit: 10 })
  assert.equal(receivedOptions.skip, 10)
  assert.equal(receivedOptions.limit, 10)
  assert.equal(receivedFilter.status, undefined)
  assert.equal(result.items[0].supplier, undefined)
  assert.equal(result.items[0].catalogAvailability.status, 'in-stock')
  assert.equal(result.pagination.total, 1)
})

test('catalog service combines search and availability filters without overwriting either', async () => {
  let receivedFilter
  const service = new CatalogService({
    collection: { countDocuments: async () => 0 },
    findPublished: async (filter) => {
      receivedFilter = filter
      return []
    },
  }, { findAll: async () => [] })
  await service.listProducts({
    page: 1, limit: 20, search: 'flower', availability: 'out-of-stock',
  })
  assert.equal(receivedFilter.$and.length, 3)
  assert.ok(receivedFilter.$and.some((clause) => Array.isArray(clause.$or)))
  assert.ok(receivedFilter.$and.some((clause) => clause['inventory.quantity'] === 0))
})

test('catalog service sorts prices both ways and keeps pagination stable for equal prices', async () => {
  const service = createMemoryCatalogService([
    catalogProduct({ id: 'price-low', priceKobo: 1000 }),
    catalogProduct({ id: 'price-mid-b', priceKobo: 2000 }),
    catalogProduct({ id: 'price-mid-a', priceKobo: 2000 }),
    catalogProduct({ id: 'price-high', priceKobo: 3000 }),
    catalogProduct({ id: 'draft-cheapest', status: 'draft', priceKobo: 100 }),
  ])

  const ascending = await service.listProducts({ page: 1, limit: 10, sort: 'price-asc' })
  const descending = await service.listProducts({ page: 1, limit: 10, sort: 'price-desc' })
  assert.deepEqual(ascending.items.map((product) => product.id), [
    'price-low', 'price-mid-a', 'price-mid-b', 'price-high',
  ])
  assert.deepEqual(descending.items.map((product) => product.id), [
    'price-high', 'price-mid-a', 'price-mid-b', 'price-low',
  ])

  const pageOne = await service.listProducts({ page: 1, limit: 2, sort: 'price-asc' })
  const pageOneAgain = await service.listProducts({ page: 1, limit: 2, sort: 'price-asc' })
  const pageTwo = await service.listProducts({ page: 2, limit: 2, sort: 'price-asc' })
  assert.deepEqual(pageOne.items.map((product) => product.id), ['price-low', 'price-mid-a'])
  assert.deepEqual(pageOneAgain.items.map((product) => product.id), ['price-low', 'price-mid-a'])
  assert.deepEqual(pageTwo.items.map((product) => product.id), ['price-mid-b', 'price-high'])
  assert.equal(pageOne.items.some((product) => pageTwo.items.some((next) => next.id === product.id)), false)
})

test('catalog service combines search with category filtering and keeps drafts private', async () => {
  const service = createMemoryCatalogService([
    catalogProduct({ id: 'rose-flower', name: 'Red Rose', categorySlug: 'flowers' }),
    catalogProduct({ id: 'rose-other', name: 'Rose Notebook', categorySlug: 'stationery' }),
    catalogProduct({ id: 'tulip-flower', name: 'Yellow Tulip', categorySlug: 'flowers' }),
    catalogProduct({ id: 'rose-draft', name: 'Rose Draft', status: 'draft', categorySlug: 'flowers' }),
  ])

  const result = await service.listProducts({
    page: 1, limit: 10, search: 'rose', categorySlug: 'flowers',
  })
  assert.deepEqual(result.items.map((product) => product.id), ['rose-flower'])
  assert.equal(await service.getProduct('rose-draft'), null)
})

test('catalog availability filters and public projections preserve out-of-stock safeguards', async () => {
  const service = createMemoryCatalogService([
    catalogProduct({ id: 'available', quantity: 3 }),
    catalogProduct({ id: 'unavailable', quantity: 0 }),
    catalogProduct({ id: 'untracked', trackingMode: 'untracked' }),
  ])

  const inStock = await service.listProducts({
    page: 1, limit: 10, availability: 'in-stock',
  })
  const outOfStock = await service.listProducts({
    page: 1, limit: 10, availability: 'out-of-stock',
  })
  assert.deepEqual(inStock.items.map((product) => product.id), ['available'])
  assert.deepEqual(outOfStock.items.map((product) => product.id), ['unavailable'])
  assert.equal(outOfStock.items[0].catalogAvailability.status, 'out-of-stock')
  assert.equal(Object.hasOwn(outOfStock.items[0], 'inventory'), false)
})

test('out-of-stock availability selects quantity 0 only and excludes invalid/private records', async () => {
  const legacyNegative = {
    ...catalogProduct({ id: 'legacy-negative', quantity: 0 }),
    inventory: { trackingMode: 'tracked', quantity: -1 },
    supplier: { supplierName: 'Private supplier', supplierProductId: 'secret-id' },
    importSource: 'legacy',
  }
  const service = createMemoryCatalogService([
    catalogProduct({ id: 'in-stock', quantity: 2 }),
    catalogProduct({ id: 'out-of-stock-zero', quantity: 0 }),
    legacyNegative,
    catalogProduct({ id: 'draft-oos', status: 'draft', quantity: 0 }),
    catalogProduct({ id: 'archived-oos', status: 'archived', quantity: 0 }),
  ])

  const result = await service.listProducts({
    page: 1, limit: 10, availability: 'out-of-stock',
  })
  assert.deepEqual(result.items.map((product) => product.id), ['out-of-stock-zero'])
  assert.equal(result.items[0].catalogAvailability.status, 'out-of-stock')
  assert.equal(Object.hasOwn(result.items[0], 'inventory'), false)
  assert.equal(Object.hasOwn(result.items[0], 'supplier'), false)
  assert.equal(JSON.stringify(result).includes('Private supplier'), false)
  assert.equal(JSON.stringify(result).includes('secret-id'), false)
  assert.equal(JSON.stringify(result).includes('legacy-negative'), false)
})

test('no availability filter returns both eligible stock states and never leaks a legacy unprojectable record', async () => {
  const legacyUnprojectable = {
    ...catalogProduct({ id: 'legacy-untracked', trackingMode: 'untracked' }),
    supplier: { supplierName: 'Private supplier', supplierProductId: 'secret-id' },
    importSource: 'legacy',
  }
  const service = createMemoryCatalogService([
    catalogProduct({ id: 'available', quantity: 3 }),
    catalogProduct({ id: 'unavailable', quantity: 0 }),
    catalogProduct({ id: 'draft', status: 'draft', quantity: 5 }),
    catalogProduct({ id: 'archived', status: 'archived', quantity: 5 }),
    legacyUnprojectable,
  ])

  const result = await service.listProducts({ page: 1, limit: 10 })
  assert.deepEqual(result.items.map((product) => product.id).sort(), ['available', 'unavailable'])
  assert.deepEqual(result.items.map((product) => product.catalogAvailability.status).sort(), ['in-stock', 'out-of-stock'])
  assert.equal(JSON.stringify(result).includes('Private supplier'), false)
  assert.equal(JSON.stringify(result).includes('secret-id'), false)
  assert.equal(JSON.stringify(result).includes('legacy-untracked'), false)
  assert.equal(result.pagination.total >= result.items.length, true)
})

test('published out-of-stock product details remain browseable while cart service purchase checks stay restrictive', async () => {
  const record = catalogProduct({ id: 'oos', slug: 'oos', quantity: 0 })
  const service = new CatalogService({
    async findPublishedOne(filter) {
      return filter.slug === 'oos' || filter.id === 'oos' ? record : null
    },
  }, { findAll: async () => [] })
  const detail = await service.getProduct('oos')
  assert.equal(detail.catalogAvailability.status, 'out-of-stock')
  assert.equal(Object.hasOwn(detail, 'inventory'), false)

  const { CartService, CartValidationError } = await import('../src/services/cartService.js')
  const cart = new CartService(null, {
    cartRepository: {
      findByUserId: async () => ({ userId: 'user-1', revision: 0, items: [] }),
      createIfAbsent: async () => { throw new Error('must not create cart for unavailable product') },
      saveIfRevisionMatches: async () => { throw new Error('must not mutate cart for unavailable product') },
      recoverInvalidRevision: async () => null,
    },
    productRepository: {
      findById: async (id) => id === 'oos' ? record : null,
      findAdminByIdentifier: async (id) => id === 'oos' ? record : null,
    },
  })
  assert.throws(
    () => cart._requirePurchasable(record, 1),
    (error) => error instanceof CartValidationError && (error.code === 'PRODUCT_OUT_OF_STOCK' || error.code === 'PRODUCT_UNAVAILABLE'),
  )
})

test('controller-to-service out-of-stock query path returns eligible published products only', async () => {
  const service = createMemoryCatalogService([
    catalogProduct({ id: 'available', quantity: 3 }),
    catalogProduct({ id: 'unavailable', quantity: 0 }),
    catalogProduct({ id: 'draft-oos', status: 'draft', quantity: 0 }),
    catalogProduct({ id: 'archived-oos', status: 'archived', quantity: 0 }),
  ])
  const controller = createCatalogController(service)
  const res = mockResponse()
  await controller.listProducts({ query: { availability: 'out-of-stock', page: '1', limit: '10' } }, res)
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.body.products.map((product) => product.id), ['unavailable'])
  assert.equal(res.body.products[0].catalogAvailability.status, 'out-of-stock')
  assert.equal(JSON.stringify(res.body).includes('inventory'), false)
  assert.equal(JSON.stringify(res.body).includes('supplier'), false)
  assert.equal(res.body.pagination.hasNextPage, false)
})

test('catalog public projection marks unavailable variants and hides stock internals', async () => {
  const service = createMemoryCatalogService([
    catalogProduct({
      id: 'variant-item',
      quantity: 2,
      variants: [{
        id: 'size',
        name: 'Size',
        status: 'active',
        options: [
          {
            id: 'small',
            label: 'Small',
            status: 'active',
            stockTrackingMode: 'tracked',
            stockQuantity: 0,
            sku: 'PRIVATE-SMALL',
          },
          {
            id: 'large',
            label: 'Large',
            status: 'active',
            stockTrackingMode: 'tracked',
            stockQuantity: 1,
            sku: 'PRIVATE-LARGE',
          },
        ],
      }],
    }),
  ])

  const product = await service.getProduct('variant-item')
  assert.deepEqual(product.variants[0].options.map((option) => option.available), [false, true])
  assert.equal(Object.hasOwn(product.variants[0].options[0], 'stockQuantity'), false)
  assert.equal(Object.hasOwn(product.variants[0].options[0], 'sku'), false)
})

test('product repository enforces published status for public reads', async () => {
  let receivedFilter
  const repository = new ProductRepository({
    collection() {
      return {
        find(filter) {
          receivedFilter = filter
          return { toArray: async () => [] }
        },
      }
    },
  })
  await repository.findPublished({ categorySlug: 'flowers' }, { limit: 5 })
  assert.equal(receivedFilter.status, 'published')
  assert.equal(receivedFilter.categorySlug, 'flowers')
})

test('catalog service resolves public products by slug and Firebase migration ID', async () => {
  const filters = []
  const record = {
    id: 'mongo-product',
    firebaseProductId: 'firebase-product',
    slug: 'public-product',
    name: 'Public product',
    description: 'Public description',
    category: 'Flowers',
    categorySlug: 'flowers',
    status: 'published',
    priceKobo: 10000,
    images: [{ url: '/products/flower.svg', altText: 'Flowers', order: 1, primary: true }],
    variants: [],
    inventory: { trackingMode: 'tracked', quantity: 0 },
    verificationStatus: 'verified',
  }
  const service = new CatalogService({
    async findPublishedOne(filter) {
      filters.push(filter)
      return filter.firebaseProductId === 'firebase-product' || filter.slug === 'public-product'
        ? record
        : null
    },
  }, { findAll: async () => [] })

  const bySlug = await service.getProduct('public-product')
  const byFirebaseId = await service.getProduct('firebase-product')
  assert.equal(bySlug.catalogAvailability.status, 'out-of-stock')
  assert.equal(byFirebaseId.id, 'mongo-product')
  assert.equal(filters[0].slug, 'public-product')
  assert.equal(filters.at(-1).firebaseProductId, 'firebase-product')
})

test('category service preserves valid empty categories and omits malformed category references', async () => {
  const service = new CatalogService({}, {
    findAll: async () => [
      { _id: 'category-id', name: 'Flowers', slug: 'flowers', subcategories: [] },
      { _id: 'invalid-category', name: 'Invalid category', slug: 'Bad Slug' },
    ],
  })
  const categories = await service.listCategories()
  assert.deepEqual(categories, [{
    id: 'category-id',
    name: 'Flowers',
    slug: 'flowers',
    description: '',
    subcategories: [],
  }])
})

test('Firebase catalog admin claim is the only accepted admin check', () => {
  const res = mockResponse()
  let next = false
  requireFirebaseCatalogAdmin({ firebaseIdentity: { catalogAdmin: false } }, res, () => { next = true })
  assert.equal(next, false)
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.error.code, 'CATALOG_ADMIN_REQUIRED')
})

test('Firebase catalog admin claim accepts explicit true only', () => {
  let next = false
  requireFirebaseCatalogAdmin({ firebaseIdentity: { catalogAdmin: true } }, mockResponse(), () => { next = true })
  assert.equal(next, true)
})

test('customer catalogue routes allow anonymous GET and require auth for writes', async () => {
  let authCallCount = 0
  const app = express()
  app.use('/api/catalog', createCatalogRoutes(null, {
    authenticate(req, res, next) {
      authCallCount++
      if (req.headers.authorization !== 'Bearer verified-firebase-token') {
        return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Authentication required.' } })
      }
      return next()
    },
    catalogService: {
      listProducts: async () => ({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } }),
    },
  }))
  await withServer(app, async (baseUrl) => {
    const denied = await fetch(`${baseUrl}/api/catalog/products`)
    assert.equal(denied.status, 200)
    assert.equal(authCallCount, 0)
    authCallCount = 0
    const write = await fetch(`${baseUrl}/api/catalog/products`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'published' }),
    })
    assert.equal(write.status, 404)
  })
})

test('customer catalogue routes allow anonymous GET for published products and categories', async () => {
  let authCallCount = 0
  const app = express()
  app.use('/api/catalog', createCatalogRoutes(null, {
    authenticate(req, res, next) {
      authCallCount++
      if (req.headers.authorization !== 'Bearer verified-firebase-token') {
        return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Authentication required.' } })
      }
      return next()
    },
    catalogService: {
      listProducts: async () => ({ items: [{ id: 'prod-1', slug: 'prod-1' }], pagination: { page: 1, limit: 20, total: 1, totalPages: 1 } }),
      getProduct: async (id) => id === 'prod-1' ? { id: 'prod-1', slug: 'prod-1', name: 'Product 1' } : null,
      listCategories: async () => [{ id: 'cat-1', name: 'Flowers', slug: 'flowers', subcategories: [] }],
      getCategoryProducts: async () => ({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } }),
    },
  }))
  await withServer(app, async (baseUrl) => {
    const list = await fetch(`${baseUrl}/api/catalog/products`)
    assert.equal(list.status, 200)
    assert.equal((await list.json()).data.length, 1)
    assert.equal(authCallCount, 0)

    const single = await fetch(`${baseUrl}/api/catalog/products/prod-1`)
    assert.equal(single.status, 200)
    assert.equal((await single.json()).data.id, 'prod-1')

    const categories = await fetch(`${baseUrl}/api/catalog/categories`)
    assert.equal(categories.status, 200)
    assert.equal((await categories.json()).data.length, 1)

    const categoryProducts = await fetch(`${baseUrl}/api/catalog/categories/flowers/products`)
    assert.equal(categoryProducts.status, 200)

    authCallCount = 0
    const post = await fetch(`${baseUrl}/api/catalog/products`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'published' }),
    })
    assert.equal(post.status, 404)
  })
})

test('anonymous catalogue requests reject draft and archived products', async () => {
  const app = express()
  app.use('/api/catalog', createCatalogRoutes(null, {
    authenticate(req, res, next) {
      if (req.headers.authorization !== 'Bearer verified-firebase-token') {
        return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED', message: 'Authentication required.' } })
      }
      return next()
    },
    catalogService: {
      listProducts: async () => ({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 1 } }),
      getProduct: async (id) => {
        if (id === 'draft-product') return null
        if (id === 'archived-product') return null
        return { id: 'prod-1', slug: 'prod-1', name: 'Product 1' }
      },
    },
  }))
  await withServer(app, async (baseUrl) => {
    const draft = await fetch(`${baseUrl}/api/catalog/products/draft-product`)
    assert.equal(draft.status, 404)
    const archived = await fetch(`${baseUrl}/api/catalog/products/archived-product`)
    assert.equal(archived.status, 404)
  })
})

test('admin catalogue operations remain protected and reject anonymous access', async () => {
  const app = express()
  app.use('/api/admin/catalog', createAdminCatalogRoutes(null, {
    authenticate(req, res, next) {
      if (!req.headers.authorization) return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED' } })
      req.firebaseIdentity = { uid: 'user-1', catalogAdmin: req.headers.authorization === 'Bearer admin' }
      return next()
    },
    productRepository: {
      findAll: async () => [],
      collection: { countDocuments: async () => 0 },
    },
  }))
  await withServer(app, async (baseUrl) => {
    const denied = await fetch(`${baseUrl}/api/admin/catalog/products`)
    assert.equal(denied.status, 401)
    const forbidden = await fetch(`${baseUrl}/api/admin/catalog/products`, {
      headers: { authorization: 'Bearer customer' },
    })
    assert.equal(forbidden.status, 403)
  })
})

test('admin catalogue routes reject customers and accept only server-established admin identity', async () => {
  const app = express()
  app.use('/api/admin/catalog', createAdminCatalogRoutes(null, {
    authenticate(req, res, next) {
      if (!req.headers.authorization) return res.status(401).json({ error: { code: 'AUTHENTICATION_REQUIRED' } })
      req.firebaseIdentity = { uid: 'user-1', catalogAdmin: req.headers.authorization === 'Bearer admin' }
      return next()
    },
    productRepository: {
      findAll: async () => [],
      collection: { countDocuments: async () => 0 },
    },
  }))
  await withServer(app, async (baseUrl) => {
    const denied = await fetch(`${baseUrl}/api/admin/catalog/products`, {
      headers: { authorization: 'Bearer customer' },
    })

    test('admin draft controller limits writes to validated basic draft fields', async () => {
      const created = []
      const updated = []
      const repository = {
        async create(document) { created.push(document); return document },
        async findAdminByIdentifier() { return { _id: 'mongo-object-id', id: 'flower-1', status: 'draft' } },
        async updateById(id, changes) { updated.push({ id, changes }); return changes },
      }
      const controller = createAdminCatalogController(repository)
      const identity = { uid: 'catalog-admin-1', catalogAdmin: true }
      const unsafeResponse = mockResponse()
      await controller.createDraft({
        body: { id: 'flower-1', name: 'Flowers', slug: 'flowers', supplier: { supplierName: 'Private' } },
        firebaseIdentity: identity,
      }, unsafeResponse)
      assert.equal(unsafeResponse.statusCode, 400)
      assert.equal(created.length, 0)

      const createResponse = mockResponse()
      await controller.createDraft({
        body: { id: 'flower-1', name: 'Flowers', slug: 'flowers' },
        firebaseIdentity: identity,
      }, createResponse)
      assert.equal(createResponse.statusCode, 201)
      assert.equal(created[0].status, 'draft')
      assert.equal(created[0].createdBy, identity.uid)

      const updateResponse = mockResponse()
      await controller.updateDraft({
        params: { id: 'flower-1' },
        body: { name: 'Updated Flowers', status: 'published' },
        firebaseIdentity: identity,
      }, updateResponse)
      assert.equal(updateResponse.statusCode, 400)
      assert.equal(updated.length, 0)
    })
    assert.equal(denied.status, 403)
    const allowed = await fetch(`${baseUrl}/api/admin/catalog/products`, {
      headers: { authorization: 'Bearer admin' },
    })
    assert.equal(allowed.status, 200)
    assert.deepEqual((await allowed.json()).data, [])
  })
})
