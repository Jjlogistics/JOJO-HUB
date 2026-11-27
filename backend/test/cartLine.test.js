import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CartLineValidationError,
  calculateVariantPrice,
  createCartLineId,
  normalizeCartConfiguration,
  normalizePersonalization,
  fingerprintCartOperation,
  stableSerialize,
} from '../src/utils/cartLine.js'
import { CartService } from '../src/services/cartService.js'

function product() {
  const now = new Date().toISOString()
  return {
    id: 'mug-1',
    slug: 'personalized-mug',
    name: 'Personalized Mug',
    description: 'Mug',
    category: 'Mugs',
    categorySlug: 'mugs',
    status: 'published',
    verificationStatus: 'verified',
    images: [{ url: '/products/mug.svg', altText: 'Mug', order: 0, primary: true }],
    baseCurrency: 'NGN',
    priceKobo: 100000,
    priceVerification: { status: 'verified', verificationMethod: 'admin-attestation-v1', sourceRef: 'catalog', verifiedBy: 'admin', verifiedAt: now },
    availability: { status: 'verified', verificationMethod: 'admin-attestation-v1', sourceRef: 'catalog', verifiedBy: 'admin', verifiedAt: now },
    inventory: { trackingMode: 'tracked', quantity: 10 },
    variants: [{
      id: 'size', name: 'Size', required: true, status: 'active',
      options: [
        { id: 'small', label: 'Small', status: 'active', stockTrackingMode: 'tracked', stockQuantity: 10 },
        { id: 'large', label: 'Large', status: 'active', stockTrackingMode: 'tracked', stockQuantity: 10, priceOverrideKobo: 120000, priceVerification: { status: 'verified' } },
      ],
    }],
    createdAt: now,
    updatedAt: now,
    createdBy: 'admin',
    updatedBy: 'admin',
    revision: 1,
  }
}

test('cart-line identity is stable across object key order', () => {
  const first = createCartLineId('mug-1', { Size: 'small' }, { message: 'Hello', name: 'Ada' })
  const second = createCartLineId('mug-1', { Size: 'small' }, { name: 'Ada', message: 'Hello' })
  assert.equal(first, second)
  assert.notEqual(first, createCartLineId('mug-1', { Size: 'large' }, { message: 'Hello', name: 'Ada' }))
  assert.notEqual(first, createCartLineId('mug-1', { Size: 'small' }, { message: 'Goodbye', name: 'Ada' }))
  assert.equal(stableSerialize({ b: 1, a: 2 }), '{"a":2,"b":1}')
})

test('merge fingerprints normalize key order, product IDs, variants, personalization and quantities', () => {
  const first = fingerprintCartOperation('cart_merge', {
    items: [{ productId: ' mug-1 ', quantity: 2, selectedVariants: { Size: 'small' }, personalization: { note: ' Gift ' } }],
  })
  const equivalent = fingerprintCartOperation('cart_merge', {
    items: [{ personalization: { note: 'Gift' }, selectedVariants: { size: 'small' }, quantity: 2, productId: 'mug-1' }],
  })
  const different = fingerprintCartOperation('cart_merge', {
    items: [{ productId: 'mug-1', quantity: 3, selectedVariants: { Size: 'small' }, personalization: { note: 'Gift' } }],
  })
  assert.equal(first, equivalent)
  assert.notEqual(first, different)
})

test('variant configuration is normalized to canonical option IDs and prices', () => {
  const normalized = normalizeCartConfiguration(
    { variants: [{ name: 'Size', required: true, status: 'active', options: [
      { id: 'small', label: 'Small', status: 'active', available: true },
    ] }] },
    { Size: 'Small' },
    {},
  )
  assert.deepEqual(normalized.selectedVariants, { Size: 'small' })
  assert.equal(calculateVariantPrice({ variants: [{ name: 'Size', options: [{ id: 'large', priceOverrideKobo: 120000, priceVerified: true }] }] }, { Size: 'large' }, 100000), 120000)
  assert.throws(() => normalizeCartConfiguration({ variants: [{ name: 'Size', required: true, status: 'active', options: [] }] }, {}, {}), (error) => error.code === 'VARIANT_REQUIRED')
})

test('personalization accepts bounded text and safe file metadata only', () => {
  assert.deepEqual(normalizePersonalization({ recipientName: ' Ada ', giftNote: 'Hello', photo: { fileName: 'photo.png', fieldType: 'image' } }), {
    recipientName: 'Ada', giftNote: 'Hello', photo: { fileName: 'photo.png', fieldType: 'image' },
  })
  assert.throws(() => normalizePersonalization({ photo: { fileName: '..\\secret.png', fieldType: 'image' } }), CartLineValidationError)
  assert.throws(() => normalizePersonalization({ value: { arbitrary: true } }), CartLineValidationError)
})

function repositories() {
  const carts = []
  const catalogProduct = product()
  return {
    carts,
    cartRepository: {
      async findByUserId(userId) { return carts.find((cart) => cart.userId === userId) || null },
      async createIfAbsent(userId, cartDoc) {
        if (carts.some((cart) => cart.userId === userId)) return { created: false, cart: null }
        const cart = { userId, items: cartDoc.items, revision: 1 }
        carts.push(cart)
        return { created: true, cart }
      },
      async saveIfRevisionMatches(userId, revision, cartDoc) {
        const cart = carts.find((entry) => entry.userId === userId)
        if (!cart || cart.revision !== revision) return { ok: false, cart: null }
        cart.items = cartDoc.items
        cart.revision += 1
        return { ok: true, cart }
      },
    },
    productRepository: {
      async findById(id) { return id === 'mug-1' ? catalogProduct : null },
      async findAdminByIdentifier(id) { return id === 'personalized-mug' ? catalogProduct : null },
    },
  }
}

test('service keeps different configurations separate and merges identical configurations', async () => {
  const repos = repositories()
  const service = new CartService(null, repos)
  const identity = { uid: 'firebase-user-1' }
  const common = { productId: 'mug-1', selectedVariants: { Size: 'Small' }, personalization: { recipientName: 'Ada' } }
  const first = await service.addItem(identity, { ...common, quantity: 1 })
  const second = await service.addItem(identity, { ...common, quantity: 2 })
  const different = await service.addItem(identity, { ...common, quantity: 1, personalization: { recipientName: 'Bea' } })
  assert.equal(first.data.items.length, 1)
  assert.equal(second.data.items.length, 1)
  assert.equal(second.data.items[0].quantity, 3)
  assert.equal(second.data.items[0].unitPriceKobo, 100000)
  assert.equal(different.data.items.length, 2)
  assert.notEqual(different.data.items[0].lineId, different.data.items[1].lineId)
  assert.equal(different.data.items[0].personalization.recipientName, 'Ada')
})

