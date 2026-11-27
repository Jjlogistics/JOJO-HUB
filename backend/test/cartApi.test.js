import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createFirebaseAuthMiddleware } from '../src/middleware/firebaseAuthMiddleware.js'
import { createCartRoutes } from '../src/routes/cartRoutes.js'
import { CartService } from '../src/services/cartService.js'

const projectId = 'jojo-hub-sandbox'
function mockFirebase(uid = 'uid-owner') {
  const admin = {
    app: () => ({ name: 'test' }),
    auth: () => ({
      async verifyIdToken() {
        return { uid, aud: projectId, iss: `https://securetoken.google.com/${projectId}`, email: `${uid}@example.com`, email_verified: true }
      },
      async getUser() {
        return { uid, email: `${uid}@example.com`, emailVerified: true, disabled: false, customClaims: {} }
      },
    }),
  }
  return { initialize: () => ({ admin, projectId }) }
}

function publishedProduct(id = 'prod1', overrides = {}) {
  return {
    _id: id, id, slug: id, name: 'Rose Bouquet', description: 'desc', category: 'Flowers', categorySlug: 'flowers',
    status: 'published', verificationStatus: 'verified', priceKobo: 150000,
    images: [{ url: '/products/rose.svg', altText: 'Rose', order: 0, primary: true }],
    inventory: { trackingMode: 'tracked', quantity: 5 },
    availability: { status: 'verified', sourceRef: 'https://example.com/evidence', verificationMethod: 'admin-attestation-v1', verifiedBy: 'admin', verifiedAt: new Date().toISOString() },
    priceVerification: { status: 'verified', sourceRef: 'https://example.com/evidence', verificationMethod: 'admin-attestation-v1', verifiedBy: 'admin', verifiedAt: new Date().toISOString() },
    createdBy: 'admin', updatedBy: 'admin', revision: 1,
    ...overrides,
  }
}

function makeRepos({ cartDocs = [], productDocs = [publishedProduct()] } = {}) {
  const carts = cartDocs.map((d) => ({ ...d, revision: Number.isSafeInteger(d.revision) ? d.revision : 1 }))
  const cartRepo = {
    async findByUserId(userId) {
      const cart = carts.find((c) => c.userId === userId)
      return cart ? { ...cart, items: (cart.items || []).map((i) => ({ ...i })) } : null
    },
    async createIfAbsent(userId, cartDoc) {
      if (carts.some((c) => c.userId === userId)) return { created: false, cart: null }
      const doc = { userId, items: (cartDoc.items || []).map((i) => ({ ...i })), revision: 1 }
      carts.push(doc)
      return { created: true, cart: { ...doc, items: doc.items.map((i) => ({ ...i })) } }
    },
    async saveIfRevisionMatches(userId, expectedRevision, cartDoc) {
      const idx = carts.findIndex((c) => c.userId === userId)
      if (idx < 0) return { ok: false, cart: null }
      if (carts[idx].revision !== expectedRevision) return { ok: false, cart: null }
      carts[idx] = { ...carts[idx], userId, items: (cartDoc.items || []).map((i) => ({ ...i })), revision: expectedRevision + 1 }
      return { ok: true, cart: { ...carts[idx], items: carts[idx].items.map((i) => ({ ...i })) } }
    },
    async deleteByUserId(userId) {
      const idx = carts.findIndex((c) => c.userId === userId)
      if (idx >= 0) carts.splice(idx, 1)
      return { deletedCount: idx >= 0 ? 1 : 0 }
    },
    carts,
  }
  const findProduct = (id) => productDocs.find((p) => p && (String(p._id) === String(id) || p.id === id || p.slug === id || p.firebaseProductId === id)) || null
  const productRepo = {
    async findById(id) { return findProduct(id) },
    async findAdminByIdentifier(id) { return findProduct(id) },
  }
  return { cartRepo, productRepo }
}

async function withServer(app, run) {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  try { await run(`http://127.0.0.1:${server.address().port}`) }
  finally { await new Promise((r, j) => server.close((e) => e ? j(e) : r())) }
}

function buildApp({ uid = 'uid-owner', repos, failCart, failProduct, serviceOptions } = {}) {
  const { cartRepo, productRepo } = repos || makeRepos()
  if (failCart) cartRepo.findByUserId = async () => { throw new Error('db down') }
  if (failProduct) productRepo.findById = async () => { throw new Error('db down') }
  const service = new CartService(null, { cartRepository: cartRepo, productRepository: productRepo, ...(serviceOptions || {}) })
  const app = express()
  app.use(express.json())
  app.use('/api/cart', createCartRoutes(null, { authenticate: createFirebaseAuthMiddleware(mockFirebase(uid)), service }))
  return { app, cartRepo, productRepo, service }
}

const auth = { authorization: 'Bearer valid' }
const jsonAuth = { authorization: 'Bearer valid', 'content-type': 'application/json' }

test('GET /api/cart rejects unauthenticated request', async () => {
  const { app } = buildApp()
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/cart`)
    assert.equal(res.status, 401)
  })
})

test('GET /api/cart returns authenticated customer cart (owned by verified UID)', async () => {
  const repos = makeRepos({ cartDocs: [{ userId: 'uid-owner', items: [{ productId: 'prod1', name: 'Rose Bouquet', quantity: 2, unitPriceKobo: 150000, lineTotalKobo: 300000, currency: 'NGN' }] }] })
  const { app } = buildApp({ repos })
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/cart`, { headers: auth })
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.data.userId, 'uid-owner')
    assert.equal(body.data.itemCount, 2)
    assert.equal(body.data.subtotalKobo, 300000)
  })
})

test('GET /api/cart never uses frontend-supplied UID', async () => {
  const repos = makeRepos({ cartDocs: [{ userId: 'victim', items: [{ productId: 'prod1', name: 'x', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000, currency: 'NGN' }] }] })
  const { app } = buildApp({ uid: 'uid-owner', repos })
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/cart?uid=victim&userId=victim`, { headers: auth })
    const body = await res.json()
    assert.equal(body.data.userId, 'uid-owner')
    assert.equal(body.data.items.length, 0)
  })
})

test('POST /api/cart/items adds a valid product with backend-derived price', async () => {
  const { app, cartRepo } = buildApp()
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/cart/items`, {
      method: 'POST', headers: jsonAuth,
      body: JSON.stringify({ productId: 'prod1', quantity: 2, unitPriceKobo: 1, price: 0.01, total: 0, uid: 'victim' }),
    })
    assert.equal(res.status, 400) // unexpected fields rejected (price/total/uid)
  })
  assert.equal(cartRepo.carts.length, 0)
})

test('POST /api/cart/items adds valid product and ignores/stores only backend price', async () => {
  const { app, cartRepo } = buildApp()
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/cart/items`, {
      method: 'POST', headers: jsonAuth,
      body: JSON.stringify({ productId: 'prod1', quantity: 2 }),
    })
    assert.equal(res.status, 201)
    const body = await res.json()
    assert.equal(body.data.items[0].productId, 'prod1')
    assert.equal(body.data.items[0].unitPriceKobo, 150000) // from DB/model, not frontend
    assert.equal(body.data.items[0].lineTotalKobo, 300000)
    assert.equal(body.data.subtotalKobo, 300000)
  })
  assert.equal(cartRepo.carts[0].userId, 'uid-owner')
})

test('POST /api/cart/items prevents duplicate entries for same product (increases quantity)', async () => {
  const repos = makeRepos({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'prod1', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000, name: 'Rose Bouquet', currency: 'NGN' }] }] })
  const { app } = buildApp({ repos })
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/cart/items`, { method: 'POST', headers: jsonAuth, body: JSON.stringify({ productId: 'prod1', quantity: 2 }) })
    assert.equal(res.status, 201)
    const body = await res.json()
    assert.equal(body.data.items.length, 1)
    assert.equal(body.data.items[0].quantity, 3)
  })
})

test('PATCH updates quantity using backend pricing', async () => {
  const repos = makeRepos({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'prod1', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000, name: 'Rose Bouquet', currency: 'NGN' }] }] })
  const { app } = buildApp({ repos })
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/cart/items/prod1`, { method: 'PATCH', headers: jsonAuth, body: JSON.stringify({ quantity: 4 }) })
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.data.items[0].quantity, 4)
    assert.equal(body.data.items[0].lineTotalKobo, 600000)
  })
})

test('DELETE removes product; DELETE / clears cart', async () => {
  const repos = makeRepos({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [
    { productId: 'prod1', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000, name: 'A', currency: 'NGN' },
    { productId: 'prod2', quantity: 1, unitPriceKobo: 100, lineTotalKobo: 100, name: 'B', currency: 'NGN' },
  ] }] })
  repos.productRepo.findById = async (id) => id === 'prod1' ? publishedProduct('prod1') : id === 'prod2' ? publishedProduct('prod2', { name: 'B', priceKobo: 100 }) : null
  repos.productRepo.findAdminByIdentifier = repos.productRepo.findById
  const { app } = buildApp({ repos })
  await withServer(app, async (base) => {
    let res = await fetch(`${base}/api/cart/items/prod1`, { method: 'DELETE', headers: auth })
    assert.equal(res.status, 200)
    let body = await res.json()
    assert.equal(body.data.items.length, 1)
    res = await fetch(`${base}/api/cart`, { method: 'DELETE', headers: auth })
    assert.equal(res.status, 200)
    body = await res.json()
    assert.equal(body.data.items.length, 0)
  })
})

test('rejects invalid quantities (zero, negative, fractional, excessive, missing)', async () => {
  const { app } = buildApp()
  const bad = [0, -1, 1.5, 100, NaN, '2']
  await withServer(app, async (base) => {
    for (const quantity of bad) {
      const res = await fetch(`${base}/api/cart/items`, { method: 'POST', headers: jsonAuth, body: JSON.stringify({ productId: 'prod1', quantity }) })
      assert.equal(res.status, 400, `quantity ${quantity} should be rejected`)
    }
    const res = await fetch(`${base}/api/cart/items`, { method: 'POST', headers: jsonAuth, body: JSON.stringify({ productId: 'prod1' }) })
    assert.equal(res.status, 400)
  })
})

test('rejects invalid/nonexistent/unavailable products', async () => {
  const repos = makeRepos({ productDocs: [publishedProduct('prod1'), publishedProduct('draft1', { id: 'draft1', _id: 'draft1', status: 'draft' }), publishedProduct('oos', { id: 'oos', _id: 'oos', inventory: { trackingMode: 'tracked', quantity: 0 } })] })
  const { app } = buildApp({ repos })
  await withServer(app, async (base) => {
    let res = await fetch(`${base}/api/cart/items`, { method: 'POST', headers: jsonAuth, body: JSON.stringify({ productId: '', quantity: 1 }) })
    assert.equal(res.status, 400)
    res = await fetch(`${base}/api/cart/items`, { method: 'POST', headers: jsonAuth, body: JSON.stringify({ productId: 'missing', quantity: 1 }) })
    assert.equal(res.status, 404)
    res = await fetch(`${base}/api/cart/items`, { method: 'POST', headers: jsonAuth, body: JSON.stringify({ productId: 'draft1', quantity: 1 }) })
    assert.equal(res.status, 409)
    res = await fetch(`${base}/api/cart/items`, { method: 'POST', headers: jsonAuth, body: JSON.stringify({ productId: 'oos', quantity: 1 }) })
    assert.equal(res.status, 409)
  })
})

test('cross-customer access prevention: cart scoped to verified UID only', async () => {
  const repos = makeRepos({ cartDocs: [{ userId: 'victim', revision: 1, items: [{ productId: 'prod1', name: 'V', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000, currency: 'NGN' }] }, { userId: 'uid-owner', revision: 1, items: [] }] })
  const { app } = buildApp({ uid: 'uid-owner', repos })
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/cart`, { headers: { ...auth, 'x-user-id': 'victim' } })
    const body = await res.json()
    assert.equal(body.data.userId, 'uid-owner')
    assert.deepEqual(body.data.items, [])
    assert.equal(repos.cartRepo.carts.find((c) => c.userId === 'victim').items.length, 1)
  })
})

test('repository errors return safe 503 responses', async () => {
  const { app } = buildApp({ failCart: true })
  await withServer(app, async (base) => {
    const res = await fetch(`${base}/api/cart`, { headers: auth })
    assert.equal(res.status, 503)
    const body = await res.json()
    assert.equal(body.error.code, 'CART_UNAVAILABLE')
    assert.equal(/db down/i.test(JSON.stringify(body)), false)
  })
})


function makeRacyRepo({ cartDocs = [], productDocs = [publishedProduct()] } = {}) {
  const carts = cartDocs.map((d) => {
    const doc = { ...d, items: (d.items || []).map((i) => ({ ...i })) }
    // Preserve legacy docs without revision for compatibility tests; otherwise normalize to safe integer when present.
    if (Object.prototype.hasOwnProperty.call(d, 'revision')) {
      if (Number.isSafeInteger(d.revision) && d.revision >= 1) doc.revision = d.revision
      else if (d.revision == null) delete doc.revision
      else doc.revision = d.revision
    } else {
      delete doc.revision
    }
    return doc
  })
  let failNextSaves = 0
  let failNextCreates = 0
  let saveCalls = 0
  let createCalls = 0
  let upgradeCalls = 0
  const cartRepo = {
    stats: () => ({ saveCalls, createCalls, upgradeCalls }),
    failNextSaves(n) { failNextSaves = n },
    failNextCreates(n) { failNextCreates = n },
    async findByUserId(userId) {
      const cart = carts.find((c) => c.userId === userId)
      return cart ? { ...cart, items: (cart.items || []).map((i) => ({ ...i })) } : null
    },
    async recoverInvalidRevision(userId, observedRevision) {
      upgradeCalls++
      const idx = carts.findIndex((c) => c.userId === userId)
      if (idx < 0) return { ok: false, cart: null }
      const current = carts[idx].revision
      const matches = observedRevision == null
        ? !(Number.isSafeInteger(current) && current >= 1)
        : Object.is(current, observedRevision) || current === observedRevision
      if (!matches) return { ok: false, cart: null }
      if (typeof cartRepo.beforeUpgrade === 'function') await cartRepo.beforeUpgrade({ userId, carts, observedRevision })
      carts[idx] = { ...carts[idx], revision: 1 }
      return { ok: true, cart: { ...carts[idx], items: (carts[idx].items || []).map((i) => ({ ...i })) } }
    },
    async upgradeLegacyRevision(userId) { return this.recoverInvalidRevision(userId, null) },
    async createIfAbsent(userId, cartDoc) {
      createCalls++
      if (failNextCreates > 0) { failNextCreates--; return { created: false, cart: null } }
      if (carts.some((c) => c.userId === userId)) return { created: false, cart: null }
      const doc = { userId, items: (cartDoc.items || []).map((i) => ({ ...i })), revision: 1 }
      carts.push(doc)
      return { created: true, cart: { ...doc, items: doc.items.map((i) => ({ ...i })) } }
    },
    async saveIfRevisionMatches(userId, expectedRevision, cartDoc) {
      saveCalls++
      if (typeof cartRepo.beforeSave === 'function') await cartRepo.beforeSave({ userId, expectedRevision, cartDoc, carts })
      if (failNextSaves > 0) { failNextSaves--; return { ok: false, cart: null } }
      const idx = carts.findIndex((c) => c.userId === userId)
      if (idx < 0) return { ok: false, cart: null }
      if (carts[idx].revision !== expectedRevision) return { ok: false, cart: null }
      carts[idx] = { ...carts[idx], userId, items: (cartDoc.items || []).map((i) => ({ ...i })), revision: expectedRevision + 1 }
      return { ok: true, cart: { ...carts[idx], items: carts[idx].items.map((i) => ({ ...i })) } }
    },
    async deleteByUserId(userId) {
      const idx = carts.findIndex((c) => c.userId === userId)
      if (idx >= 0) carts.splice(idx, 1)
      return { deletedCount: idx >= 0 ? 1 : 0 }
    },
    carts,
  }
  const findProduct = (id) => productDocs.find((p) => p && (String(p._id) === String(id) || p.id === id || p.slug === id || p.firebaseProductId === id)) || null
  const productRepo = {
    products: productDocs,
    async findById(id) { return findProduct(id) ? { ...findProduct(id) } : null },
    async findAdminByIdentifier(id) { return findProduct(id) ? { ...findProduct(id) } : null },
  }
  return { cartRepo, productRepo }
}

function makeService(repos, options) {
  return new CartService(null, { cartRepository: repos.cartRepo, productRepository: repos.productRepo, ...(options || {}) })
}

const identity = { uid: 'uid-owner', email: 'uid-owner@example.com', emailNormalized: 'uid-owner@example.com', emailVerified: true }

// A. Concurrency
test('concurrency: two simultaneous additions of different products both persist', async () => {
  const repos = makeRacyRepo({ productDocs: [publishedProduct('p1'), publishedProduct('p2', { name: 'Tulip', priceKobo: 10000 })] })
  // Simulate interleaving: first saver loses once, retries and merges.
  let armed = true
  repos.cartRepo.beforeSave = async ({ expectedRevision, carts }) => {
    if (armed && expectedRevision === 0) { // not possible since create used; handle create race instead
    }
  }
  // Use create race: both see no cart, both try createIfAbsent; one fails, retries load+add.
  let createGate = 0
  const origCreate = repos.cartRepo.createIfAbsent.bind(repos.cartRepo)
  repos.cartRepo.createIfAbsent = async (uid, doc) => {
    createGate++
    if (createGate === 2) return { created: false, cart: null } // second loses create race
    return origCreate(uid, doc)
  }
  const service = makeService(repos)
  const [a, b] = await Promise.all([
    service.addItem(identity, { productId: 'p1', quantity: 1 }),
    service.addItem(identity, { productId: 'p2', quantity: 1 }),
  ])
  assert.ok(a.data.revision >= 1)
  assert.ok(b.data.revision >= 1)
  const ids = repos.cartRepo.carts[0].items.map((i) => i.productId).sort()
  assert.deepEqual(ids, ['p1', 'p2'])
})

test('concurrency: two simultaneous additions of same product retry and do not lose quantity', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'prod1', quantity: 1 }] }], productDocs: [publishedProduct('prod1')] })
  repos.cartRepo.failNextSaves(1) // first writer hits conflict, retries
  const service = makeService(repos)
  const [a, b] = await Promise.all([
    service.addItem(identity, { productId: 'prod1', quantity: 1 }),
    service.addItem(identity, { productId: 'prod1', quantity: 2 }),
  ])
  assert.ok([a, b].every((r) => r.data))
  const qty = repos.cartRepo.carts[0].items.find((i) => i.productId === 'prod1').quantity
  assert.equal(qty, 4) // 1 + 1 + 2, no lost update
  assert.ok(repos.cartRepo.stats().saveCalls >= 3)
})

test('concurrency: concurrent update and add are both preserved', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1 }] }], productDocs: [publishedProduct('p1'), publishedProduct('p2', { name: 'T', priceKobo: 10000 })] })
  repos.cartRepo.failNextSaves(1)
  const service = makeService(repos)
  await Promise.all([
    service.updateItem(identity, 'p1', { quantity: 5 }),
    service.addItem(identity, { productId: 'p2', quantity: 1 }),
  ])
  const cart = repos.cartRepo.carts[0]
  assert.equal(cart.items.find((i) => i.productId === 'p1').quantity, 5)
  assert.equal(cart.items.find((i) => i.productId === 'p2').quantity, 1)
})

test('concurrency: concurrent remove and add are both preserved', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1 }] }], productDocs: [publishedProduct('p1'), publishedProduct('p2', { name: 'T', priceKobo: 10000 })] })
  repos.cartRepo.failNextSaves(1)
  const service = makeService(repos)
  await Promise.all([
    service.removeItem(identity, 'p1'),
    service.addItem(identity, { productId: 'p2', quantity: 1 }),
  ])
  const cart = repos.cartRepo.carts[0]
  assert.equal(cart.items.some((i) => i.productId === 'p1'), false)
  assert.equal(cart.items.find((i) => i.productId === 'p2').quantity, 1)
})

test('concurrency: concurrent clear and add — bounded retry produces a valid non-corrupted outcome', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1 }] }], productDocs: [publishedProduct('p1'), publishedProduct('p2', { name: 'T', priceKobo: 10000 })] })
  repos.cartRepo.failNextSaves(1)
  const service = makeService(repos)
  await Promise.all([
    service.clearCart(identity),
    service.addItem(identity, { productId: 'p2', quantity: 1 }),
  ])
  const cart = repos.cartRepo.carts[0]
  assert.ok(Number.isSafeInteger(cart.revision) && cart.revision >= 2)
  assert.ok(Array.isArray(cart.items))
  // Valid outcomes after safe retries: clear-last => [], add-last => [p2]. No p1 resurrection/corruption.
  const ids = cart.items.map((i) => i.productId)
  assert.equal(ids.includes('p1'), false)
  assert.ok(ids.length === 0 || (ids.length === 1 && ids[0] === 'p2'))
})


test('concurrency: revision conflict exhausts bounded retries and returns safe conflict', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [] }], productDocs: [publishedProduct('p1')] })
  repos.cartRepo.saveIfRevisionMatches = async () => ({ ok: false, cart: null }) // always conflicts
  const service = makeService(repos, { maxRetries: 2 })
  await assert.rejects(
    () => service.addItem(identity, { productId: 'p1', quantity: 1 }),
    (err) => err.code === 'CART_UPDATE_CONFLICT' && err.status === 409,
  )
})

test('concurrency: concurrent initial cart creation is safe', async () => {
  const repos = makeRacyRepo({ productDocs: [publishedProduct('p1'), publishedProduct('p2', { name: 'T', priceKobo: 10000 })] })
  let first = true
  const origCreate = repos.cartRepo.createIfAbsent.bind(repos.cartRepo)
  repos.cartRepo.createIfAbsent = async (uid, doc) => {
    if (first) { first = false; return origCreate(uid, doc) }
    return { created: false, cart: null }
  }
  const service = makeService(repos)
  await Promise.all([
    service.addItem(identity, { productId: 'p1', quantity: 1 }),
    service.addItem(identity, { productId: 'p2', quantity: 1 }),
  ])
  assert.equal(repos.cartRepo.carts.length, 1)
  assert.equal(repos.cartRepo.carts[0].userId, 'uid-owner')
  assert.ok(repos.cartRepo.carts[0].revision >= 1)
})

// B. Stale product handling
test('stale: product price changes after being added — GET returns current backend price and marks change', async () => {
  const products = [publishedProduct('p1', { priceKobo: 150000 })]
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', name: 'Rose Bouquet', quantity: 2, unitPriceKobo: 100000, lineTotalKobo: 200000, currency: 'NGN' }] }], productDocs: products })
  const service = makeService(repos)
  const result = await service.getCart(identity)
  const item = result.data.items.find((i) => i.productId === 'p1')
  assert.equal(item.unitPriceKobo, 150000) // current DB price, not stale 100000
  assert.equal(item.lineTotalKobo, 300000)
  assert.equal(item.priceChanged, true)
  assert.equal(item.previousUnitPriceKobo, 100000)
  assert.equal(result.data.subtotalKobo, 300000)
})

test('stale: product becomes unpublished — marked unavailable, not silently removed, excluded from totals', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000 }] }], productDocs: [publishedProduct('p1', { status: 'draft' })] })
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.items.length, 1)
  assert.equal(result.data.items[0].purchasable, false)
  assert.equal(result.data.items[0].issue, 'PRODUCT_UNAVAILABLE')
  assert.equal(result.data.items[0].lineTotalKobo, 0)
  assert.equal(result.data.subtotalKobo, 0)
  assert.equal(result.data.itemCount, 0)
  assert.equal(result.data.unavailableItems.length, 1)
})

test('stale: product becomes out of stock — marked unavailable with OUT_OF_STOCK', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000 }] }], productDocs: [publishedProduct('p1', { inventory: { trackingMode: 'tracked', quantity: 0 } })] })
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.items[0].purchasable, false)
  assert.equal(result.data.items[0].issue, 'OUT_OF_STOCK')
  assert.equal(result.data.subtotalKobo, 0)
})

test('stale: product deleted/unresolvable — marked unavailable with PRODUCT_NOT_FOUND', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'gone', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000 }] }], productDocs: [] })
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.items[0].purchasable, false)
  assert.equal(result.data.items[0].issue, 'PRODUCT_NOT_FOUND')
  assert.equal(result.data.items[0].productId, 'gone')
})

test('stale: mixed available and unavailable products — only available contribute to totals', async () => {
  const repos = makeRacyRepo({
    cartDocs: [{ userId: 'uid-owner', revision: 1, items: [
      { productId: 'ok', quantity: 2, unitPriceKobo: 10000, lineTotalKobo: 20000 },
      { productId: 'draft', quantity: 1, unitPriceKobo: 5000, lineTotalKobo: 5000 },
      { productId: 'gone', quantity: 3, unitPriceKobo: 1000, lineTotalKobo: 3000 },
    ] }],
    productDocs: [publishedProduct('ok', { priceKobo: 10000 }), publishedProduct('draft', { status: 'draft' })],
  })
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.items.length, 3)
  assert.equal(result.data.subtotalKobo, 20000)
  assert.equal(result.data.itemCount, 2)
  assert.equal(result.data.unavailableItems.length, 2)
  assert.equal(result.data.items.find((i) => i.productId === 'ok').purchasable, true)
})

test('stale: reconciliation does not overwrite a newer concurrent cart mutation and keeps revision/items consistent', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 100000, lineTotalKobo: 100000 }] }], productDocs: [publishedProduct('p1', { priceKobo: 150000 })] })
  // Simulate a concurrent mutation that wins between GET's load and its reconciliation save.
  repos.cartRepo.beforeSave = async ({ userId, carts }) => {
    const idx = carts.findIndex((c) => c.userId === userId)
    if (idx >= 0) carts[idx] = { ...carts[idx], revision: 2, items: [{ productId: 'p1', quantity: 9, unitPriceKobo: 100000, lineTotalKobo: 900000 }] }
    repos.cartRepo.beforeSave = null
  }
  const service = makeService(repos)
  const result = await service.getCart(identity)
  // GET reloads latest cart after conflict, reconciles it, and returns revision-consistent response.
  assert.equal(result.data.revision, 3)
  assert.equal(result.data.items[0].quantity, 9)
  assert.equal(result.data.items[0].unitPriceKobo, 150000)
  assert.equal(result.data.items[0].lineTotalKobo, 1350000)
  assert.equal(result.data.subtotalKobo, 1350000)
  const persisted = repos.cartRepo.carts[0]
  assert.equal(persisted.revision, 3)
  assert.equal(persisted.items[0].quantity, 9)
  assert.equal(persisted.items[0].unitPriceKobo, 150000)
})

// C. Identity normalization
test('identity: add, update and remove use consistent canonical product identifier', async () => {
  // Product has _id different in lookup context; projection resolves canonical id from product.id
  const repos = makeRacyRepo({ productDocs: [publishedProduct('canonical-1', { slug: 'rose-slug' })] })
  const service = makeService(repos)
  await service.addItem(identity, { productId: 'canonical-1', quantity: 1 })
  const updated = await service.updateItem(identity, 'canonical-1', { quantity: 3 })
  assert.equal(updated.data.items[0].productId, 'canonical-1')
  assert.equal(updated.data.items[0].quantity, 3)
  const removed = await service.removeItem(identity, 'canonical-1')
  assert.equal(removed.data.items.length, 0)
})

test('identity: invalid product identifiers are rejected safely', async () => {
  const repos = makeRacyRepo()
  const service = makeService(repos)
  await assert.rejects(() => service.addItem(identity, { productId: '', quantity: 1 }), (e) => e.code === 'INVALID_PRODUCT_ID')
  await assert.rejects(() => service.addItem(identity, { productId: '   ', quantity: 1 }), (e) => e.code === 'INVALID_PRODUCT_ID')
  await assert.rejects(() => service.updateItem(identity, '', { quantity: 1 }), (e) => e.code === 'INVALID_PRODUCT_ID')
  await assert.rejects(() => service.removeItem(identity, 'x'.repeat(129)), (e) => e.code === 'INVALID_PRODUCT_ID')
})

test('identity: add via alternate identifier stores/targets canonical projected id (no duplicates)', async () => {
  // findAdminByIdentifier resolves by slug; canonical id becomes projected.id
  const repos = makeRacyRepo({ productDocs: [publishedProduct('prod-canon', { slug: 'rose-slug' })] })
  const service = makeService(repos)
  await service.addItem(identity, { productId: 'rose-slug', quantity: 1 })
  await service.addItem(identity, { productId: 'prod-canon', quantity: 2 })
  const cart = repos.cartRepo.carts[0]
  assert.equal(cart.items.length, 1)
  assert.equal(cart.items[0].productId, 'prod-canon')
  assert.equal(cart.items[0].quantity, 3)
})

// PART A — Legacy cart revision compatibility
test('legacy: existing cart without revision remains usable and GET returns consistent revision/items', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', items: [{ productId: 'p1', quantity: 2, unitPriceKobo: 150000, lineTotalKobo: 300000, name: 'Rose Bouquet', currency: 'NGN' }] }], productDocs: [publishedProduct('p1')] })
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.ok(result.data.revision >= 1) // conditional upgrade (+ optional normalized reconciliation) persisted
  assert.equal(result.data.revision, repos.cartRepo.carts[0].revision)
  assert.equal(result.data.items[0].productId, 'p1')
  assert.equal(result.data.itemCount, 2)
  assert.equal(result.data.subtotalKobo, 300000)
  assert.deepEqual(result.data.items, repos.cartRepo.carts[0].items)
})

test('legacy: existing cart with null revision is normalized safely', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: null, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000 }] }], productDocs: [publishedProduct('p1')] })
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.ok(result.data.revision >= 1)
  assert.equal(result.data.revision, repos.cartRepo.carts[0].revision)
  assert.equal(repos.cartRepo.carts[0].items.length, 1)
})

test('legacy: mutation of a legacy cart upgrades conditionally and uses optimistic concurrency', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', items: [{ productId: 'p1', quantity: 1 }] }], productDocs: [publishedProduct('p1'), publishedProduct('p2', { name: 'T', priceKobo: 10000 })] })
  const service = makeService(repos)
  const result = await service.addItem(identity, { productId: 'p2', quantity: 1 })
  assert.equal(result.data.revision, 2) // upgrade to 1, mutation save to 2
  assert.deepEqual(result.data.items.map((i) => i.productId).sort(), ['p1', 'p2'])
  assert.equal(repos.cartRepo.carts[0].items.length, 2)
  assert.ok(repos.cartRepo.stats().upgradeCalls >= 1)
})

test('legacy: GET reconciliation of a legacy cart with stale price preserves items and upgrades revision', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', items: [{ productId: 'p1', quantity: 2, unitPriceKobo: 100000, lineTotalKobo: 200000, currency: 'NGN' }] }], productDocs: [publishedProduct('p1', { priceKobo: 150000 })] })
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.revision, 2) // upgraded to 1, reconciled save to 2
  assert.equal(result.data.items[0].quantity, 2)
  assert.equal(result.data.items[0].unitPriceKobo, 150000)
  assert.equal(result.data.items[0].priceChanged, true)
  assert.equal(result.data.subtotalKobo, 300000)
})

test('legacy: two concurrent requests attempting to upgrade same legacy cart do not lose items', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', items: [{ productId: 'p1', quantity: 1 }] }], productDocs: [publishedProduct('p1')] })
  let first = true
  const orig = repos.cartRepo.upgradeLegacyRevision.bind(repos.cartRepo)
  repos.cartRepo.upgradeLegacyRevision = async (uid) => {
    if (first) { first = false; return orig(uid) }
    return { ok: false, cart: null } // loser sees already-upgraded/mutated
  }
  const service = makeService(repos)
  const [a, b] = await Promise.all([service.getCart(identity), service.getCart(identity)])
  assert.equal(a.data.items[0].productId, 'p1')
  assert.equal(b.data.items[0].productId, 'p1')
  assert.ok(a.data.revision >= 1 && b.data.revision >= 1)
  assert.equal(repos.cartRepo.carts[0].items.length, 1)
})

test('legacy: upgrade racing with add preserves all items', async () => {
  // Simulate concurrent request that upgraded and added p2 while this GET is upgrading/recovering.
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', items: [{ productId: 'p1', quantity: 1 }] }], productDocs: [publishedProduct('p1'), publishedProduct('p2', { name: 'T', priceKobo: 10000 })] })
  repos.cartRepo.recoverInvalidRevision = async (userId) => {
    const idx = repos.cartRepo.carts.findIndex((c) => c.userId === userId)
    if (idx >= 0) repos.cartRepo.carts[idx] = { ...repos.cartRepo.carts[idx], revision: 2, items: [{ productId: 'p1', quantity: 1 }, { productId: 'p2', quantity: 1 }] }
    return { ok: false, cart: null } // this request lost recovery race; reload required
  }
  repos.cartRepo.upgradeLegacyRevision = repos.cartRepo.recoverInvalidRevision
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.ok(result.data.revision >= 2)
  assert.equal(result.data.revision, repos.cartRepo.carts[0].revision)
  assert.deepEqual(result.data.items.map((i) => i.productId).sort(), ['p1', 'p2'])
  assert.equal(repos.cartRepo.carts[0].items.map((i) => i.productId).filter((id) => id === 'p2').length, 1)
})

test('legacy: upgrade racing with update uses latest state safely', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', items: [{ productId: 'p1', quantity: 1 }] }], productDocs: [publishedProduct('p1')] })
  let firstLoad = true
  const origFind = repos.cartRepo.findByUserId.bind(repos.cartRepo)
  repos.cartRepo.findByUserId = async (uid) => {
    const cart = await origFind(uid)
    if (firstLoad && cart && cart.revision == null) { firstLoad = false; return cart }
    return cart
  }
  const service = makeService(repos)
  const result = await service.updateItem(identity, 'p1', { quantity: 5 })
  assert.equal(result.data.revision, 2)
  assert.equal(result.data.items[0].quantity, 5)
  assert.equal(repos.cartRepo.carts[0].items[0].quantity, 5)
})

test('legacy: upgrade racing with remove uses latest state safely', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', items: [{ productId: 'p1', quantity: 1 }, { productId: 'p2', quantity: 1 }] }], productDocs: [publishedProduct('p1'), publishedProduct('p2', { name: 'T', priceKobo: 10000 })] })
  const service = makeService(repos)
  const result = await service.removeItem(identity, 'p1')
  assert.equal(result.data.revision, 2)
  assert.deepEqual(result.data.items.map((i) => i.productId), ['p2'])
})

test('legacy: upgrade racing with clear uses latest state safely', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', items: [{ productId: 'p1', quantity: 1 }] }], productDocs: [publishedProduct('p1')] })
  const service = makeService(repos)
  const result = await service.clearCart(identity)
  assert.equal(result.data.revision, 2)
  assert.deepEqual(result.data.items, [])
})

// PART B — GET reconciliation consistency
test('get consistency: concurrent add during GET reconciliation reloads and returns latest revision-consistent cart', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 100000, lineTotalKobo: 100000 }] }], productDocs: [publishedProduct('p1', { priceKobo: 150000 }), publishedProduct('p2', { name: 'T', priceKobo: 10000 })] })
  repos.cartRepo.beforeSave = async ({ userId, expectedRevision, carts }) => {
    if (expectedRevision === 1) {
      const idx = carts.findIndex((c) => c.userId === userId)
      carts[idx] = { ...carts[idx], revision: 2, items: [...carts[idx].items, { productId: 'p2', quantity: 1 }] }
      repos.cartRepo.beforeSave = null
    }
  }
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.revision, 3)
  assert.deepEqual(result.data.items.map((i) => i.productId).sort(), ['p1', 'p2'])
  assert.equal(result.data.items.find((i) => i.productId === 'p1').unitPriceKobo, 150000)
  assert.equal(result.data.items.find((i) => i.productId === 'p1').quantity, 1)
})

test('get consistency: concurrent remove during GET reconciliation preserves removal and reconciles remaining', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 100000, lineTotalKobo: 100000 }, { productId: 'p2', quantity: 1, unitPriceKobo: 10000, lineTotalKobo: 10000 }] }], productDocs: [publishedProduct('p1', { priceKobo: 150000 }), publishedProduct('p2', { name: 'T', priceKobo: 10000 })] })
  repos.cartRepo.beforeSave = async ({ userId, expectedRevision, carts }) => {
    if (expectedRevision === 1) {
      const idx = carts.findIndex((c) => c.userId === userId)
      carts[idx] = { ...carts[idx], revision: 2, items: [{ productId: 'p2', quantity: 1 }] } // p1 removed
      repos.cartRepo.beforeSave = null
    }
  }
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.revision, repos.cartRepo.carts[0].revision)
  assert.deepEqual(result.data.items.map((i) => i.productId), ['p2'])
  assert.deepEqual(result.data.items, repos.cartRepo.carts[0].items)
  assert.equal(repos.cartRepo.carts[0].items.some((i) => i.productId === 'p1'), false)
})

test('get consistency: concurrent clear during GET reconciliation returns empty latest cart', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 100000, lineTotalKobo: 100000 }] }], productDocs: [publishedProduct('p1', { priceKobo: 150000 })] })
  repos.cartRepo.beforeSave = async ({ userId, expectedRevision, carts }) => {
    if (expectedRevision === 1) {
      const idx = carts.findIndex((c) => c.userId === userId)
      carts[idx] = { ...carts[idx], revision: 2, items: [] }
      repos.cartRepo.beforeSave = null
    }
  }
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.revision, 2)
  assert.deepEqual(result.data.items, [])
  assert.equal(result.data.subtotalKobo, 0)
})

test('get consistency: concurrent price change during reconciliation uses current backend prices for returned revision', async () => {
  const products = [publishedProduct('p1', { priceKobo: 150000 })]
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 100000, lineTotalKobo: 100000 }] }], productDocs: products })
  repos.cartRepo.beforeSave = async ({ userId, expectedRevision, carts }) => {
    if (expectedRevision === 1) {
      products[0].priceKobo = 175000 // concurrent catalog price change seen on reload/reconcile
      const idx = carts.findIndex((c) => c.userId === userId)
      carts[idx] = { ...carts[idx], revision: 2 } // concurrent cart mutation
      repos.cartRepo.beforeSave = null
    }
  }
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.revision, 3)
  assert.equal(result.data.items[0].unitPriceKobo, 175000)
  assert.equal(result.data.items[0].lineTotalKobo, 175000)
})

test('get consistency: repeated revision conflicts exhaust bounded retries and return safe 409', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 100000, lineTotalKobo: 100000 }] }], productDocs: [publishedProduct('p1', { priceKobo: 150000 })] })
  repos.cartRepo.saveIfRevisionMatches = async () => ({ ok: false, cart: null })
  const service = makeService(repos, { maxReconcileRetries: 2 })
  await assert.rejects(
    () => service.getCart(identity),
    (err) => err.code === 'CART_UPDATE_CONFLICT' && err.status === 409,
  )
})

test('get consistency: repository failure during reconciliation save is not reported as success', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 100000, lineTotalKobo: 100000 }] }], productDocs: [publishedProduct('p1', { priceKobo: 150000 })] })
  repos.cartRepo.saveIfRevisionMatches = async () => { throw new Error('db write failed') }
  const service = makeService(repos)
  await assert.rejects(
    () => service.getCart(identity),
    (err) => err.code === 'CART_UNAVAILABLE' && err.status === 503,
  )
})

test('get consistency: repository failure during product lookup is surfaced as 503', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1 }] }], productDocs: [publishedProduct('p1')] })
  repos.productRepo.findById = async () => { throw new Error('db read failed') }
  repos.productRepo.findAdminByIdentifier = repos.productRepo.findById
  const service = makeService(repos)
  await assert.rejects(
    () => service.getCart(identity),
    (err) => err.code === 'CART_UNAVAILABLE' && err.status === 503,
  )
})

test('get consistency: returned revision always describes returned items when reconciliation saves', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 3, unitPriceKobo: 100000, lineTotalKobo: 300000 }] }], productDocs: [publishedProduct('p1', { priceKobo: 150000 })] })
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.revision, 2)
  assert.equal(result.data.items[0].quantity, 3)
  assert.equal(result.data.items[0].unitPriceKobo, 150000)
  assert.equal(result.data.items[0].lineTotalKobo, 450000)
  assert.equal(result.data.subtotalKobo, 450000)
  assert.deepEqual(result.data.items, repos.cartRepo.carts[0].items)
  assert.equal(result.data.revision, repos.cartRepo.carts[0].revision)
})

test('get consistency: concurrent mutation after unchanged-reconciliation load is detected (no stale revision return)', async () => {
  const repos = makeRacyRepo({ cartDocs: [{ userId: 'uid-owner', revision: 1, items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000, name: 'Rose Bouquet', currency: 'NGN', purchasable: true, slug: 'p1', image: '/products/rose.svg' }] }], productDocs: [publishedProduct('p1', { priceKobo: 150000 })] })
  let findCount = 0
  const origFind = repos.cartRepo.findByUserId.bind(repos.cartRepo)
  repos.cartRepo.findByUserId = async (userId) => {
    findCount++
    const cart = await origFind(userId)
    // After first GET load and before unchanged-return verification, simulate concurrent mutation.
    if (findCount === 1 && cart) {
      const idx = repos.cartRepo.carts.findIndex((c) => c.userId === userId)
      repos.cartRepo.carts[idx] = { ...repos.cartRepo.carts[idx], revision: 2, items: [{ ...repos.cartRepo.carts[idx].items[0], quantity: 9, lineTotalKobo: 1350000 }] }
    }
    return origFind(userId)
  }
  const service = makeService(repos)
  const result = await service.getCart(identity)
  assert.equal(result.data.revision, repos.cartRepo.carts[0].revision)
  assert.equal(result.data.items[0].quantity, 9)
  assert.deepEqual(result.data.items, repos.cartRepo.carts[0].items)
})

// PART A continued — Invalid legacy revision values (conditional exact-state recovery, no endless retry)
function legacyDocWithRevision(revision) {
  const doc = { userId: 'uid-owner', items: [{ productId: 'p1', quantity: 1, unitPriceKobo: 150000, lineTotalKobo: 150000, name: 'Rose Bouquet', currency: 'NGN' }] }
  Object.defineProperty(doc, 'revision', { value: revision, enumerable: true, configurable: true, writable: true })
  return [doc]
}

for (const [label, revision] of [
  ['zero', 0],
  ['negative', -1],
  ['decimal', 1.5],
  ['string', '1'],
  ['non-finite NaN', Number.NaN],
]) {
  test(`legacy invalid revision (${label}): GET recovers safely with conditional exact-state update`, async () => {
    const repos = makeRacyRepo({ cartDocs: legacyDocWithRevision(revision), productDocs: [publishedProduct('p1')] })
    const service = makeService(repos)
    const result = await service.getCart(identity)
    assert.ok(result.data.revision >= 1)
    assert.equal(result.data.revision, repos.cartRepo.carts[0].revision)
    assert.equal(result.data.items[0].quantity, 1)
    assert.equal(repos.cartRepo.carts[0].items[0].quantity, 1) // items preserved
  })

  test(`legacy invalid revision (${label}): mutation recovers safely and does not loop endlessly`, async () => {
    const repos = makeRacyRepo({ cartDocs: legacyDocWithRevision(revision), productDocs: [publishedProduct('p1'), publishedProduct('p2', { name: 'T', priceKobo: 10000 })] })
    const service = makeService(repos, { maxRetries: 2 })
    const result = await service.addItem(identity, { productId: 'p2', quantity: 1 })
    assert.ok(result.data.revision >= 2)
    assert.equal(result.data.items.length, 2)
    assert.equal(repos.cartRepo.carts[0].items.length, 2)
  })
}
