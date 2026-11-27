import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as userModel from '../src/models/userModel.js'
import * as productModel from '../src/models/productModel.js'
import * as orderModel from '../src/models/orderModel.js'
import * as cartModel from '../src/models/cartModel.js'
import { ProductRepository } from '../src/repositories/productRepository.js'

test('user model rejects invalid email', () => {
  const result = userModel.validate({ email: 'bad' })
  assert.equal(result.valid, false)
})

test('user model enforces normalized email consistency and identity indexes', () => {
  assert.equal(userModel.validate({
    email: 'User@Example.com',
    emailNormalized: 'other@example.com',
  }).valid, false)

  assert.deepEqual(userModel.indexes, [
    { key: { email: 1 }, unique: true },
    { key: { emailNormalized: 1 }, unique: true, sparse: true },
    { key: { firebaseUid: 1 }, unique: true, sparse: true },
  ])
})

const now = new Date('2026-11-06T00:00:00.000Z')

test('cart model keeps legacy carts valid and validates bounded operation receipts', () => {
  assert.equal(cartModel.validate({ userId: 'legacy-user', items: [] }).valid, true)
  const valid = cartModel.validate({
    userId: 'user-1',
    recentOperations: [{
      operationId: 'op-1',
      operationType: 'cart_merge',
      fingerprintHash: 'a'.repeat(64),
      resultRevision: 2,
      resultSnapshot: { data: { revision: 2 } },
      completedAt: now,
      expiresAt: new Date(now.getTime() + 86_400_000),
    }],
  })
  assert.equal(valid.valid, true)
  assert.equal(cartModel.validate({
    userId: 'user-1',
    recentOperations: [{ operationId: 'bad', operationType: 'other' }],
  }).valid, false)
  assert.equal(cartModel.validate({
    userId: 'user-1',
    recentOperations: Array.from({ length: 17 }, () => ({ operationId: 'op', operationType: 'cart_merge' })),
  }).valid, false)
})

function draftProduct(overrides = {}) {
  return {
    name: 'Rose Bouquet',
    slug: 'rose-bouquet',
    description: 'A bouquet of red roses.',
    categoryId: 'flower',
    category: 'Flower',
    status: 'draft',
    baseCurrency: 'NGN',
    priceKobo: 250000,
    priceVerification: {
      status: 'verified',
      sourceRef: 'https://supplier.example/price',
      verificationMethod: 'admin-attestation-v1',
      verifiedBy: 'catalog-admin',
      verifiedAt: now,
    },
    ...overrides,
  }
}

function publishedProduct(overrides = {}) {
  return draftProduct({
    status: 'published',
    verificationStatus: 'verified',
    images: [{
      url: '/products/rose-bouquet.jpg',
      altText: 'Red rose bouquet',
      order: 0,
      primary: true,
    }],
    inventory: { trackingMode: 'tracked', quantity: 8 },
    availability: {
      status: 'verified',
      sourceRef: 'https://supplier.example/inventory',
      verificationMethod: 'admin-attestation-v1',
      verifiedBy: 'catalog-admin',
      verifiedAt: now,
    },
    createdBy: 'catalog-admin',
    updatedBy: 'catalog-admin',
    revision: 1,
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
    ...overrides,
  })
}

test('product model accepts a valid draft document', () => {
  const result = productModel.validate(draftProduct({
    firebaseProductId: 'rose-01',
    sku: 'ROSE-01',
    subcategoryId: 'fresh-bouquets',
    subcategory: 'fresh-bouquets',
    tags: ['flowers', 'gift'],
    variants: [],
    images: [],
  }))
  assert.equal(result.valid, true)
  assert.equal(result.value.baseCurrency, 'NGN')
  assert.equal(result.value.status, 'draft')
})

test('product model accepts a valid published document', () => {
  const result = productModel.validate(publishedProduct())
  assert.equal(result.valid, true)
})

test('product model rejects missing name or slug', () => {
  for (const product of [
    { ...draftProduct(), name: '' },
    { ...draftProduct(), slug: '' },
    { ...draftProduct(), slug: 'Upper Case' },
  ]) {
    assert.equal(productModel.validate(product).valid, false)
  }
})

test('product model rejects invalid prices and floating-point kobo', () => {
  for (const priceKobo of [-1, 0, 12.5, Number.MAX_SAFE_INTEGER + 1, '250000']) {
    assert.equal(productModel.validate(draftProduct({ priceKobo })).valid, false)
  }
})

test('product model rejects non-NGN and invalid status', () => {
  assert.equal(productModel.validate(draftProduct({ baseCurrency: 'USD' })).valid, false)
  assert.equal(productModel.validate(draftProduct({ status: 'foo' })).valid, false)
})

test('published product requires price, description, category, image, inventory and audit data', () => {
  const result = productModel.validate(publishedProduct({
    description: '',
    categoryId: null,
    category: '',
    priceKobo: null,
    priceVerification: { status: 'unverified', sourceRef: null, verificationMethod: null, verifiedBy: null, verifiedAt: null },
    images: [],
    inventory: { trackingMode: 'untracked', quantity: null },
    createdBy: null,
    updatedBy: null,
    revision: 0,
  }))
  assert.equal(result.valid, false)
})

test('product model rejects invalid image data', () => {
  for (const images of [
    [{ url: 'http://unsafe.example/product.jpg', altText: 'Rose', order: 0, primary: true }],
    [{ url: '/products/rose.jpg', altText: '', order: 0, primary: true }],
    [{ url: '/products/rose.jpg', altText: 'Rose', order: 0, primary: false }],
    [
      { url: '/products/rose.jpg', altText: 'Rose', order: 0, primary: true },
      { url: '/products/rose-side.jpg', altText: 'Side view', order: 0, primary: true },
    ],
  ]) {
    assert.equal(productModel.validate(draftProduct({ images })).valid, false)
  }
})

test('product model rejects invalid variants and options', () => {
  const validOption = {
    id: 'small',
    label: 'Small',
    sku: 'ROSE-S',
    status: 'active',
    stockTrackingMode: 'tracked',
    stockQuantity: 2,
    priceOverrideKobo: null,
  }
  for (const variants of [
    [{ id: 'bad id', name: 'Size', required: true, status: 'active', options: [validOption] }],
    [{ id: 'size', name: 'Size', required: true, status: 'active', options: [
      validOption,
      { ...validOption, id: 'small', label: 'small' },
    ] }],
    [{ id: 'size', name: 'Size', required: true, status: 'active', options: [
      { ...validOption, stockQuantity: -1 },
    ] }],
    [{ id: 'size', name: 'Size', required: true, status: 'active', options: [
      { ...validOption, priceOverrideKobo: 12.5 },
    ] }],
    [{ id: 'size', name: 'Size', required: true, status: 'active', options: [
      { ...validOption, stockTrackingMode: 'other' },
    ] }],
  ]) {
    assert.equal(productModel.validate(draftProduct({ variants })).valid, false)
  }
})

test('product model rejects invalid inventory quantities and special delivery values', () => {
  assert.equal(productModel.validate(draftProduct({
    inventory: { trackingMode: 'tracked', quantity: -1 },
  })).valid, false)
  assert.equal(productModel.validate(draftProduct({
    inventory: { trackingMode: 'untracked', quantity: 3 },
  })).valid, false)
  assert.equal(productModel.validate(draftProduct({
    variants: [{
      id: 'size',
      name: 'Size',
      required: true,
      status: 'active',
      options: [{
        id: 'small',
        label: 'Small',
        status: 'active',
        stockTrackingMode: 'untracked',
        stockQuantity: 2,
      }],
    }],
  })).valid, false)
  assert.equal(productModel.validate(draftProduct({
    specialDeliveryType: 'unknown',
  })).valid, false)
})

test('product model rejects unknown top-level fields and private supplier credentials', () => {
  assert.equal(productModel.validate(draftProduct({
    unsupportedField: 'must-not-pass',
  })).valid, false)
  assert.equal(productModel.validate(draftProduct({
    supplier: {
      supplierProductId: 'supplier-private-id',
      supplierCredentials: 'must-not-be-stored',
    },
  })).valid, false)
})

test('public projection has published status and only frontend-supported public fields', () => {
  const result = productModel.validate(publishedProduct({
    id: 'rose-01',
    categorySlug: 'flower',
  }))
  assert.equal(result.valid, true)

  const projection = productModel.toPublicProductProjection(result.value)
  const supportedFields = [
    'id', 'slug', 'name', 'description', 'category', 'subcategory', 'status',
    'categorySlug', 'images', 'image', 'variants', 'baseCurrency',
    'catalogPriceKobo', 'catalogProjectionVersion', 'catalogAvailability',
    'specialDeliveryType', 'deliveryClassification',
  ]
  assert.equal(projection.status, 'published')
  assert.equal(projection.id, 'rose-01')
  assert.deepEqual(Object.keys(projection).sort(), supportedFields.sort())
})

test('public projection uses category-compatible subcategory slugs', () => {
  const result = productModel.validate(publishedProduct({
    categorySlug: 'flower',
    subcategory: 'Fresh bouquets',
    subcategorySlug: 'fresh-bouquets',
  }))
  assert.equal(result.valid, true)
  assert.equal(productModel.toPublicProductProjection(result.value).subcategory, 'fresh-bouquets')
})

test('supplier and verification fields are excluded from public product projection', () => {
  const product = publishedProduct({
    supplier: {
      supplierProductId: 'supplier-private-id',
      supplierProductName: 'Private supplier name',
    },
    priceVerification: {
      status: 'verified',
      sourceRef: 'https://supplier.example/private-price-source',
      verificationMethod: 'admin-attestation-v1',
      verifiedBy: 'catalog-admin',
      verifiedAt: now,
    },
    inventory: { trackingMode: 'tracked', quantity: 0 },
    variants: [{
      id: 'size',
      name: 'Size',
      required: true,
      status: 'active',
      options: [{
        id: 'small',
        label: 'Small',
        sku: 'ROSE-S',
        status: 'active',
        stockTrackingMode: 'tracked',
        stockQuantity: 0,
        priceOverrideKobo: null,
      }],
    }],
  })

  const result = productModel.validate(product)
  assert.equal(result.valid, true)
  const projection = productModel.toPublicProductProjection(result.value)
  assert.equal(projection.catalogAvailability.status, 'out-of-stock')
  assert.equal(JSON.stringify(projection).includes('supplierCredentials'), false)
  assert.equal(JSON.stringify(projection).includes('private-price-source'), false)
  assert.equal(JSON.stringify(projection).includes('catalog-admin'), false)
  assert.equal(JSON.stringify(projection).includes('"quantity"'), false)
  assert.equal(JSON.stringify(projection).includes('ROSE-S'), false)
})

test('product model safely rejects null, undefined, arrays and primitive inputs', () => {
  for (const input of [null, undefined, [], ['rose'], 42, 'rose', true]) {
    const result = productModel.validate(input)
    assert.equal(result.valid, false)
    assert.ok(Array.isArray(result.errors))
    assert.ok(result.errors.length > 0)
  }
})

test('product model accepts JavaScript and Firebase-compatible timestamps', () => {
  const timestampFormats = [
    new Date('2026-11-06T00:00:00.000Z'),
    '2026-11-06T00:00:00.000Z',
    { seconds: 1791331200, nanoseconds: 123000000 },
    { _seconds: 1791331200, _nanoseconds: 123000000 },
    { toDate: () => new Date('2026-11-06T00:00:00.000Z') },
    { toMillis: () => 1791331200123 },
  ]

  for (const timestamp of timestampFormats) {
    const result = productModel.validate(draftProduct({
      createdAt: timestamp,
      updatedAt: timestamp,
      priceVerification: {
        status: 'verified',
        sourceRef: 'supplier/rose/price-001',
        verificationMethod: 'admin-attestation-v1',
        verifiedBy: 'catalog-admin',
        verifiedAt: timestamp,
      },
    }))
    assert.equal(result.valid, true)
  }
})

test('product model rejects invalid timestamps', () => {
  const invalidTimestamps = [
    'not-a-date',
    new Date('invalid'),
    { seconds: '1791331200', nanoseconds: 0 },
    { seconds: 1791331200, nanoseconds: 1000000000 },
    { seconds: 1791331200, nanoseconds: -1 },
    { toDate: () => { throw new Error('invalid timestamp') } },
    { toMillis: () => NaN },
  ]

  for (const timestamp of invalidTimestamps) {
    assert.equal(productModel.validate(draftProduct({
      createdAt: timestamp,
      updatedAt: timestamp,
    })).valid, false)
  }
  assert.equal(productModel.validate(publishedProduct({
    publishedAt: 'not-a-date',
  })).valid, false)
})

test('product model uses Firebase-compatible evidence references', () => {
  for (const sourceRef of [
    'supplier/rose/price-001',
    'https://supplier.example/price?id=123',
    'catalog:evidence#2026',
  ]) {
    assert.equal(productModel.validate(draftProduct({
      priceVerification: {
        status: 'verified',
        sourceRef,
        verificationMethod: 'admin-attestation-v1',
        verifiedBy: 'catalog-admin',
        verifiedAt: now,
      },
    })).valid, true)
  }
  for (const sourceRef of [
    '#invalid-source',
    'contains spaces',
    `https://supplier.example/${'x'.repeat(500)}`,
    'ab',
  ]) {
    assert.equal(productModel.validate(draftProduct({
      priceVerification: {
        status: 'verified',
        sourceRef,
        verificationMethod: 'admin-attestation-v1',
        verifiedBy: 'catalog-admin',
        verifiedAt: now,
      },
      availability: {
        status: 'verified',
        sourceRef,
        verificationMethod: 'admin-attestation-v1',
        verifiedBy: 'catalog-admin',
        verifiedAt: now,
      },
    })).valid, false)
  }
})

test('product model deeply validates legitimate nested supplier migration data', () => {
  const result = productModel.validate(draftProduct({
    supplier: {
      supplierProductId: 'supplier-product-001',
      supplierName: 'Rose supplier',
      supplierDescription: 'Private supplier description',
      supplierCurrency: 'USD',
      supplierPrice: 12.5,
      supplierStock: 25,
      supplierStockStatus: 'active',
      supplierShippingInfo: '7 days',
      supplierLastCheckedAt: { seconds: 1791331200, nanoseconds: 0 },
      supplierImages: [{
        url: 'https://supplier.example/rose.jpg',
        altText: 'Supplier rose image',
      }],
      supplierVariants: [{
        supplierVariantId: 'supplier-variant-001',
        supplierSku: 'SUP-ROSE-S',
        supplierPrice: 12.5,
        supplierCurrency: 'USD',
        supplierStock: 10,
        supplierStatus: 'active',
      }],
      supplierCategory: 'flowers',
      supplierBrand: 'Rose Brand',
      supplierSourceUrl: 'https://supplier.example/products/001',
      importStatus: 'draft',
      importSource: 'aliexpress',
    },
  }))
  assert.equal(result.valid, true)
})

test('product model rejects unsupported and credential-like nested supplier data', () => {
  const credentialVariants = [
    { supplierProductId: 'supplier-001', supplierCredentials: { apiKey: 'private-value' } },
    { supplierProductId: 'supplier-001', supplierVariants: [{ supplierVariantId: 'v1', accessToken: 'private-value' }] },
    { supplierProductId: 'supplier-001', supplierImages: [{ url: 'https://supplier.example/a.jpg', altText: 'A', password: 'private-value' }] },
    { supplierProductId: 'supplier-001', unsupportedNested: { value: true } },
  ]
  for (const supplier of credentialVariants) {
    assert.equal(productModel.validate(draftProduct({ supplier })).valid, false)
  }
})

test('order model rejects invalid payment status', () => {
  const result = orderModel.validate({ customerId: 'u1', paymentStatus: 'foo' })
  assert.equal(result.valid, false)
})

test('order model rejects negative total', () => {
  const result = orderModel.validate({ customerId: 'u1', totalAmount: -5 })
  assert.equal(result.valid, false)
})

test('product model accepts legacy Firebase image records and derives deterministic metadata', () => {
  const result = productModel.validate(publishedProduct({
    images: [
      { url: '/products/rose-bouquet.jpg', altText: 'Red rose bouquet' },
      { url: 'https://cdn.example.com/rose-side.jpg', altText: 'Rose side view' },
    ],
  }))
  assert.equal(result.valid, true)
  assert.deepEqual(result.value.images.map((image) => image.order), [0, 1])
  assert.equal(result.value.images[0].primary, true)
  assert.equal(result.value.images[1].primary, false)
})

test('product model preserves enriched image metadata and rejects unsupported image fields', () => {
  const result = productModel.validate(draftProduct({
    images: [
      { url: '/products/rose-bouquet.jpg', altText: 'Red rose bouquet', order: 1, primary: true },
      { url: '/products/rose-side.jpg', altText: 'Rose side view', order: 0, primary: false },
    ],
  }))
  assert.equal(result.valid, true)
  assert.equal(result.value.images[0].order, 0)
  assert.equal(result.value.images[0].primary, false)

  assert.equal(productModel.validate(draftProduct({
    images: [{ url: '/products/rose.jpg', altText: 'Rose', downloadToken: 'secret' }],
  })).valid, false)
})

test('public projection marks tracked zero-stock options unavailable without exposing quantities', () => {
  const result = productModel.validate(publishedProduct({
    inventory: { trackingMode: 'tracked', quantity: 4 },
    variants: [{
      id: 'size',
      name: 'Size',
      required: true,
      status: 'active',
      options: [
        { id: 'small', label: 'Small', sku: 'ROSE-S', status: 'active', stockTrackingMode: 'tracked', stockQuantity: 0, priceOverrideKobo: null },
        { id: 'large', label: 'Large', sku: 'ROSE-L', status: 'active', stockTrackingMode: 'tracked', stockQuantity: 2, priceOverrideKobo: null },
      ],
    }],
  }))
  assert.equal(result.valid, true)
  const projection = productModel.toPublicProductProjection(result.value)
  assert.equal(projection.catalogAvailability.status, 'in-stock')
  assert.deepEqual(projection.variants[0].options.map((option) => option.available), [false, true])
  assert.equal(JSON.stringify(projection).includes('"stockQuantity"'), false)
  assert.equal(JSON.stringify(projection).includes('ROSE-S'), false)
})

test('ProductRepository rejects invalid product writes before insertion', async () => {
  let insertCount = 0
  const repository = new ProductRepository({
    collection: () => undefined,
  })
  repository.collection = {
    insertOne: async () => { insertCount += 1; return { insertedId: 'not-used' } },
  }
  await assert.rejects(
    () => repository.create({ name: '', slug: 'bad slug' }),
    /Invalid product document/,
  )
  assert.equal(insertCount, 0)
})
