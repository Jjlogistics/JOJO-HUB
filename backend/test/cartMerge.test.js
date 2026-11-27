import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createCartRoutes } from '../src/routes/cartRoutes.js'
import { CartConflictError, CartService } from '../src/services/cartService.js'
import { createCartLineId } from '../src/utils/cartLine.js'

function product(id = 'prod1', overrides = {}) {
  return {
    id,
    _id: id,
    slug: id,
    name: `Product ${id}`,
    status: 'published',
    verificationStatus: 'verified',
    priceKobo: 150000,
    images: [{ url: '/products/item.svg', altText: 'Item', order: 0, primary: true }],
    inventory: { trackingMode: 'tracked', quantity: 10 },
    variants: [],
    ...overrides,
  }
}

function clone(value) {
  return structuredClone(value)
}

function makeRepos({ cart, products = [product()], mergeConflictOnce = false, readBarrier = null } = {}) {
  const state = { cart: cart ? clone(cart) : null, products: products.map(clone) }
  let conflictPending = mergeConflictOnce
  let barrierReads = 0
  const findProduct = (id) => state.products.find((item) => item.id === id || item._id === id || item.slug === id) || null
  const repo = {
    async findByUserId(userId) {
      if (readBarrier && barrierReads < readBarrier.participants) {
        barrierReads += 1
        await readBarrier.wait()
      }
      return state.cart?.userId === userId ? clone(state.cart) : null
    },
    async findOperationReceipt(userId, operationId) {
      return state.cart?.userId === userId
        ? clone((state.cart.recentOperations || []).find((receipt) => receipt.operationId === operationId) || null)
        : null
    },
    async createIfAbsent(userId, cartDoc) {
      if (state.cart) return { created: false, cart: null }
      state.cart = { userId, items: clone(cartDoc.items || []), revision: 1, recentOperations: clone(cartDoc.recentOperations || []) }
      return { created: true, cart: clone(state.cart) }
    },
    async saveMergeIfRevisionMatches(userId, expectedRevision, items, recentOperations) {
      if (!state.cart || state.cart.userId !== userId || state.cart.revision !== expectedRevision) return { ok: false, cart: null }
      if (conflictPending) {
        conflictPending = false
        return { ok: false, cart: null }
      }
      const operationId = recentOperations.at(-1)?.operationId
      if (state.cart.recentOperations?.some((receipt) => receipt.operationId === operationId && new Date(receipt.expiresAt).getTime() > Date.now())) return { ok: false, cart: null }
      state.cart = { ...state.cart, items: clone(items), revision: expectedRevision + 1, recentOperations: clone(recentOperations) }
      return { ok: true, cart: clone(state.cart) }
    },
    async saveIfRevisionMatches(userId, expectedRevision, cartDoc) {
      if (!state.cart || state.cart.userId !== userId || state.cart.revision !== expectedRevision) return { ok: false, cart: null }
      state.cart = { ...state.cart, items: clone(cartDoc.items || []), revision: expectedRevision + 1 }
      return { ok: true, cart: clone(state.cart) }
    },
    state,
  }
  const productRepository = {
    async findById(id) { return findProduct(id) },
    async findAdminByIdentifier(id) { return findProduct(id) },
  }
  return { repo, productRepository, state }
}

function makeReadBarrier(participants = 2) {
  let arrived = 0
  let release
  const released = new Promise((resolve) => { release = resolve })
  return {
    participants,
    wait: async () => {
      arrived += 1
      if (arrived === participants) release()
      await released
    },
  }
}

function serviceFor(options = {}) {
  const repos = makeRepos(options)
  return { ...repos, service: new CartService(null, { cartRepository: repos.repo, productRepository: repos.productRepository }) }
}

const identity = { uid: 'uid-owner' }
const merge = (service, key, items = [{ productId: 'prod1', quantity: 2 }]) =>
  service.mergeCart(identity, key, { items })

test('successful merge commits server price and an embedded receipt', async () => {
  const { service, state } = serviceFor({ cart: { userId: identity.uid, revision: 1, items: [{ productId: 'prod1', quantity: 3, unitPriceKobo: 150000 }] } })
  const result = await merge(service, 'operation-123')
  assert.equal(result.data.items[0].quantity, 5)
  assert.equal(result.data.items[0].unitPriceKobo, 150000)
  assert.equal(state.cart.revision, 2)
  assert.equal(state.cart.recentOperations.length, 1)
  assert.equal(state.cart.recentOperations[0].resultRevision, 2)
})

test('same operation and payload replays the original snapshot without applying twice', async () => {
  const { service, state } = serviceFor({ cart: { userId: identity.uid, revision: 1, items: [{ productId: 'prod1', quantity: 3 }] } })
  const first = await merge(service, 'operation-123')
  const second = await merge(service, 'operation-123')
  assert.deepEqual(second, first)
  assert.equal(state.cart.items[0].quantity, 5)
  assert.equal(state.cart.revision, 2)
})

test('replays the original merge after a later ordinary mutation without duplicating quantity', async () => {
  const { service, state } = serviceFor({
    products: [product('prod1'), product('prod2', { priceKobo: 25000 })],
    cart: {
      userId: identity.uid,
      revision: 1,
      items: [{ productId: 'prod1', quantity: 3, unitPriceKobo: 150000 }],
    },
  })

  const first = await merge(service, 'operation-123')
  assert.equal(first.data.items.find((item) => item.productId === 'prod1').quantity, 5)

  const laterMutation = await service.addItem(identity, { productId: 'prod2', quantity: 1 })
  assert.equal(laterMutation.data.items.some((item) => item.productId === 'prod2'), true)

  const replay = await merge(service, 'operation-123')
  assert.deepEqual(replay, first)
  assert.equal(state.cart.items.find((item) => item.productId === 'prod1').quantity, 5)
  assert.equal(state.cart.items.find((item) => item.productId === 'prod2').quantity, 1)
  assert.equal(state.cart.recentOperations.some((receipt) => receipt.operationId === 'operation-123'), true)
})

test('same operation with a different payload is rejected without mutation', async () => {
  const { service, state } = serviceFor({ cart: { userId: identity.uid, revision: 1, items: [{ productId: 'prod1', quantity: 3 }] } })
  await merge(service, 'operation-123')
  await assert.rejects(() => merge(service, 'operation-123', [{ productId: 'prod1', quantity: 1 }]), (error) => {
    assert.ok(error instanceof CartConflictError)
    assert.equal(error.code, 'IDEMPOTENCY_KEY_REUSED')
    return true
  })
  assert.equal(state.cart.items[0].quantity, 5)
  assert.equal(state.cart.revision, 2)
})

test('lost response and a recreated service replay quantity five, not seven', async () => {
  const repos = makeRepos({ cart: { userId: identity.uid, revision: 1, items: [{ productId: 'prod1', quantity: 3 }] } })
  const firstService = new CartService(null, { cartRepository: repos.repo, productRepository: repos.productRepository })
  await merge(firstService, 'operation-123')
  const restartedService = new CartService(null, { cartRepository: repos.repo, productRepository: repos.productRepository })
  const replay = await merge(restartedService, 'operation-123')
  assert.equal(replay.data.items[0].quantity, 5)
  assert.equal(repos.state.cart.items[0].quantity, 5)
})

test('concurrent identical operations commit one mutation and replay for the other', async () => {
  const { service, state } = serviceFor({
    readBarrier: makeReadBarrier(),
    cart: { userId: identity.uid, revision: 1, items: [{ productId: 'prod1', quantity: 3 }] },
  })
  const [a, b] = await Promise.all([merge(service, 'same-op'), merge(service, 'same-op')])
  assert.deepEqual(a, b)
  assert.equal(state.cart.items[0].quantity, 5)
  assert.equal(state.cart.revision, 2)
})

test('concurrent different operations preserve both legitimate additions', async () => {
  const { service, state } = serviceFor({
    readBarrier: makeReadBarrier(),
    cart: { userId: identity.uid, revision: 1, items: [{ productId: 'prod1', quantity: 3 }] },
  })
  await Promise.all([
    merge(service, 'op-a', [{ productId: 'prod1', quantity: 2 }]),
    merge(service, 'op-b', [{ productId: 'prod1', quantity: 1 }]),
  ])
  assert.equal(state.cart.items[0].quantity, 6)
  assert.equal(state.cart.recentOperations.length, 2)
})

test('a merge revision conflict reloads and retries without losing the operation', async () => {
  const { service, state } = serviceFor({
    mergeConflictOnce: true,
    cart: { userId: identity.uid, revision: 1, items: [{ productId: 'prod1', quantity: 3 }] },
  })
  const result = await merge(service, 'retry-op')
  assert.equal(result.data.items[0].quantity, 5)
  assert.equal(state.cart.items[0].quantity, 5)
  assert.equal(state.cart.revision, 2)
})

test('merge and an ordinary add preserve both operations', async () => {
  const { service, state } = serviceFor({
    readBarrier: makeReadBarrier(),
    cart: { userId: identity.uid, revision: 1, items: [{ productId: 'prod1', quantity: 3 }] },
  })
  await Promise.all([merge(service, 'merge-op'), service.addItem(identity, { productId: 'prod1', quantity: 1 })])
  assert.equal(state.cart.items[0].quantity, 6)
  assert.equal(state.cart.recentOperations.length, 1)
})

test('first-time cart creation records the first merge and does not duplicate it', async () => {
  const { service, state } = serviceFor({ readBarrier: makeReadBarrier() })
  await Promise.all([merge(service, 'first-op'), merge(service, 'first-op')])
  assert.equal(state.cart.items[0].quantity, 2)
  assert.equal(state.cart.revision, 1)
  assert.equal(state.cart.recentOperations.length, 1)
})

test('expired receipts are pruned only when a new mutation is committed', async () => {
  const { service, state } = serviceFor({ cart: {
    userId: identity.uid,
    revision: 1,
    items: [],
    recentOperations: [{ operationId: 'expired', expiresAt: new Date(Date.now() - 1000), fingerprintHash: 'old' }],
  } })
  await merge(service, 'new-op')
  assert.deepEqual(state.cart.recentOperations.map((item) => item.operationId), ['new-op'])
})

test('an expired receipt with the same operation ID is reusable', async () => {
  const { service, state } = serviceFor({ cart: {
    userId: identity.uid,
    revision: 1,
    items: [{ productId: 'prod1', quantity: 3 }],
    recentOperations: [{
      operationId: 'reusable-op', operationType: 'cart_merge', fingerprintHash: 'old', resultRevision: 2,
      resultSnapshot: { data: {} }, completedAt: new Date(Date.now() - 86_401_000), expiresAt: new Date(Date.now() - 1000),
    }],
  } })
  const result = await merge(service, 'reusable-op')
  assert.equal(result.data.items[0].quantity, 5)
  assert.deepEqual(state.cart.recentOperations.map((receipt) => receipt.operationId), ['reusable-op'])
  assert.equal(state.cart.revision, 2)
})

test('unexpired receipt replay and fingerprint conflict remain protected explicitly', async () => {
  const { service, state } = serviceFor({ cart: { userId: identity.uid, revision: 1, items: [{ productId: 'prod1', quantity: 3 }] } })
  const first = await merge(service, 'active-op')
  const replay = await merge(service, 'active-op')
  assert.deepEqual(replay, first)
  await assert.rejects(() => merge(service, 'active-op', [{ productId: 'prod1', quantity: 1 }]), (error) => error.code === 'IDEMPOTENCY_KEY_REUSED')
  assert.equal(state.cart.items[0].quantity, 5)
  assert.equal(state.cart.revision, 2)
})

test('pruning removes expired receipts but retains unexpired receipts', async () => {
  const { service, state } = serviceFor({ cart: {
    userId: identity.uid,
    revision: 1,
    items: [],
    recentOperations: [
      { operationId: 'expired', expiresAt: new Date(Date.now() - 1000) },
      { operationId: 'active', expiresAt: new Date(Date.now() + 60_000) },
    ],
  } })
  await merge(service, 'new-op')
  assert.deepEqual(state.cart.recentOperations.map((receipt) => receipt.operationId), ['active', 'new-op'])
})

test('unexpired receipt count limit blocks mutation before persistence', async () => {
  const recentOperations = Array.from({ length: 16 }, (_, index) => ({
    operationId: `old-${index}`, fingerprintHash: 'x', expiresAt: new Date(Date.now() + 60_000),
  }))
  const { service, state } = serviceFor({ cart: { userId: identity.uid, revision: 1, items: [], recentOperations } })
  await assert.rejects(() => merge(service, 'new-op'), (error) => error.code === 'IDEMPOTENCY_RECEIPT_LIMIT')
  assert.equal(state.cart.revision, 1)
  assert.equal(state.cart.items.length, 0)
})

test('receipt byte limit blocks oversized receipt before persistence', async () => {
  const { service, state } = serviceFor({ cart: {
    userId: identity.uid, revision: 1, items: [],
    recentOperations: [{ operationId: 'large', fingerprintHash: 'x', expiresAt: new Date(Date.now() + 60_000), resultSnapshot: { padding: 'x'.repeat(65500) } }],
  } })
  await assert.rejects(() => merge(service, 'new-op'), (error) => error.code === 'IDEMPOTENCY_RECEIPT_TOO_LARGE')
  assert.equal(state.cart.revision, 1)
})

test('legacy cart without receipts remains mergeable', async () => {
  const { service, state } = serviceFor({ cart: { userId: identity.uid, revision: 1, items: [] } })
  await merge(service, 'legacy-op')
  assert.equal(state.cart.items[0].quantity, 2)
  assert.equal(state.cart.recentOperations.length, 1)
})

test('missing and malformed idempotency keys are rejected', async () => {
  const { service, state } = serviceFor()
  await assert.rejects(() => service.mergeCart(identity, undefined, { items: [] }), (error) => error.code === 'IDEMPOTENCY_KEY_REQUIRED')
  await assert.rejects(() => service.mergeCart(identity, 'bad key', { items: [] }), (error) => error.code === 'INVALID_IDEMPOTENCY_KEY')
  assert.equal(state.cart, null)
})

test('invalid, unavailable and unknown products are preserved as unmerged items', async () => {
  const { service } = serviceFor({ products: [product('oos', { inventory: { trackingMode: 'tracked', quantity: 0 } })] })
  const result = await service.mergeCart(identity, 'unresolved-op', { items: [
    { productId: 'missing', quantity: 1 },
    { productId: 'oos', quantity: 1 },
  ] })
  assert.equal(result.data.items.length, 0)
  assert.deepEqual(result.unmergedItems.map((item) => item.reasonCode), ['PRODUCT_NOT_FOUND', 'PRODUCT_UNAVAILABLE'])
})

test('invalid variants and quantity overflow are not silently applied', async () => {
  const { service, state } = serviceFor({ cart: { userId: identity.uid, revision: 1, items: [{ productId: 'prod1', quantity: 98 }] } })
  const result = await service.mergeCart(identity, 'invalid-op', { items: [
    { productId: 'prod1', quantity: 2, selectedVariants: { colour: 'red' } },
  ] })
  assert.equal(result.data.items[0].quantity, 98)
  assert.equal(result.unmergedItems[0].reasonCode, 'INVALID_VARIANTS')
  assert.equal(state.cart.items[0].quantity, 98)
  const overflow = await service.mergeCart(identity, 'overflow-op', { items: [{ productId: 'prod1', quantity: 2 }] })
  assert.equal(overflow.unmergedItems[0].reasonCode, 'QUANTITY_LIMIT')
  assert.equal(state.cart.items[0].quantity, 98)
})

test('selected variants and personalization are preserved in the deterministic merge line', async () => {
  const configuredProduct = product('configured', {
    variants: [{
      id: 'size', name: 'Size', required: true, status: 'active',
      options: [{ id: 'small', label: 'Small', status: 'active', stockTrackingMode: 'tracked', stockQuantity: 5 }],
    }],
  })
  const { service } = serviceFor({ products: [configuredProduct] })
  const result = await service.mergeCart(identity, 'configured-op', {
    items: [{ productId: 'configured', quantity: 1, selectedVariants: { Size: 'small' }, personalization: { note: 'Gift' } }],
  })
  assert.equal(result.data.items[0].selectedVariants.Size, 'small')
  assert.equal(result.data.items[0].personalization.note, 'Gift')
  assert.match(result.data.items[0].lineId, /^line_[a-f0-9]{32}$/)
})

test('equivalent canonical variant and personalization payloads replay the same operation', async () => {
  const configuredProduct = product('configured', {
    slug: 'configured-slug',
    variants: [{
      id: 'size', name: 'Size', required: true, status: 'active',
      options: [{ id: 'small', label: 'Small', status: 'active', stockTrackingMode: 'tracked', stockQuantity: 5 }],
    }],
  })
  const { service, state } = serviceFor({ products: [configuredProduct] })
  const first = await service.mergeCart(identity, 'canonical-op', {
    items: [{ productId: ' configured-slug ', quantity: 1, selectedVariants: { Size: 'Small' }, personalization: { note: ' Gift ' } }],
  })
  const replay = await service.mergeCart(identity, 'canonical-op', {
    items: [{ productId: 'configured', quantity: 1, selectedVariants: { size: 'small' }, personalization: { note: 'Gift' } }],
  })
  assert.deepEqual(replay, first)
  assert.equal(state.cart.items[0].quantity, 1)
  assert.equal(state.cart.revision, 1)
})

test('client price and ownership fields are rejected', async () => {
  const { service } = serviceFor()
  await assert.rejects(() => service.mergeCart(identity, 'unsafe-op', { userId: 'victim', items: [{ productId: 'prod1', quantity: 1, unitPriceKobo: 1 }] }), (error) => error.status === 400)
})

test('request line and quantity limits are enforced', async () => {
  const { service } = serviceFor()
  const tooMany = Array.from({ length: 101 }, () => ({ productId: 'prod1', quantity: 1 }))
  await assert.rejects(() => service.mergeCart(identity, 'too-many', { items: tooMany }), (error) => error.code === 'CART_LIMIT_REACHED')
  await assert.rejects(() => service.mergeCart(identity, 'too-large', { items: [{ productId: 'prod1', quantity: 100 }] }), (error) => error.status === 400)
})

test('merge route requires Firebase-authenticated identity and returns its response envelope', async () => {
  const { service } = serviceFor()
  const app = express()
  app.use(express.json())
  app.use('/api/cart', createCartRoutes(null, {
    authenticate: (req, _res, next) => { req.firebaseIdentity = identity; next() },
    service,
  }))
  const server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener))
  })
  try {
    const missingKey = await fetch(`http://127.0.0.1:${server.address().port}/api/cart/merge`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items: [] }),
    })
    assert.equal(missingKey.status, 400)
    const ok = await fetch(`http://127.0.0.1:${server.address().port}/api/cart/merge`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'Idempotency-Key': 'route-op' }, body: JSON.stringify({ items: [] }),
    })
    assert.equal(ok.status, 200)
    const body = await ok.json()
    assert.equal(body.data.userId, identity.uid)
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
})

test('line identity remains deterministic for merged configurations', async () => {
  const configuration = { selectedVariants: {}, personalization: {} }
  assert.equal(createCartLineId('prod1', configuration.selectedVariants, configuration.personalization), createCartLineId('prod1', {}, {}))
})
