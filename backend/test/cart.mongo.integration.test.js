import { test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { MongoClient } from 'mongodb'
import { resolveMongoTestConfig, TEST_DATABASE_NAME } from '../src/config/mongoTestConfig.js'
import { CartRepository } from '../src/repositories/cartRepository.js'
import { CartService, CartConflictError } from '../src/services/cartService.js'
import { fingerprintCartOperation } from '../src/utils/cartLine.js'

/**
 * Live MongoDB integration suite for cart repository/service, revision CAS, and embedded
 * idempotency receipts.
 *
 * SAFETY / EXECUTION:
 * - Importing this file MUST NOT open a MongoDB connection. (No top-level connect; no authHarness import.)
 * - Execution requires explicit opt-in: RUN_MONGO_CART_INTEGRATION=1
 * - Execution also requires existing test-db guards to pass (resolveMongoTestConfig): authenticated
 *   MONGODB_URI_TEST, MONGODB_DATABASE_TEST=jojohub_test, MONGODB_TEST_EXPECTED_HOST match,
 *   distinct regular URI/DB/user. Never targets regular/production DB.
 * - All DB writes occur only after guards pass and connected DB name is asserted as jojohub_test.
 * - No connection strings, credentials, or secrets are logged.
 *
 * Do not run without explicit approval.
 */

const OPT_IN_ENV = 'RUN_MONGO_CART_INTEGRATION'
const OPT_IN_VALUE = '1'

function optInEnabled() {
  return process.env[OPT_IN_ENV] === OPT_IN_VALUE
}

function assertTestDatabaseName(dbName) {
  assert.equal(dbName, TEST_DATABASE_NAME, `Refusing to operate on non-test database: ${dbName}`)
}

async function connectGuardedTestDb() {
  // Uses existing resolveMongoTestConfig guard (same safety contract as test infrastructure).
  const cfg = resolveMongoTestConfig(process.env)
  assert.equal(cfg.databaseName, TEST_DATABASE_NAME)
  assert.equal(process.env.MONGODB_DATABASE_TEST, TEST_DATABASE_NAME)
  assert.ok(typeof cfg.host === 'string' && cfg.host.length > 0, 'expected test host must be resolved')
  const client = new MongoClient(cfg.uri, { serverSelectionTimeoutMS: 15000, connectTimeoutMS: 15000 })
  try {
    await client.connect()
    const db = client.db(TEST_DATABASE_NAME)
    assertTestDatabaseName(db.databaseName)
    await db.command({ ping: 1 })
    return { client, db, cfg }
  } catch (error) {
    await client.close().catch(() => {})
    throw error
  }
}

function syntheticUid(label) {
  return `it-cart-${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${label}`
}
function syntheticOp(label) {
  return `it-merge-${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${label}`
}
function identity(uid) { return { uid } }

function makeProduct(id, { priceKobo = 150000, quantity = 10, status = 'published', trackingMode = 'tracked' } = {}) {
  return {
    id, _id: id, slug: id, name: `Product ${id}`, status,
    priceKobo,
    images: [{ url: '/products/item.svg', altText: 'Item', order: 0, primary: true }],
    inventory: { trackingMode, quantity },
    variants: [],
  }
}

function makeProductRepo(products = []) {
  const list = products.map((p) => structuredClone(p))
  const find = (id) => list.find((item) => item.id === id || item._id === id || item.slug === id) || null
  return { async findById(id) { return find(id) }, async findAdminByIdentifier(id) { return find(id) } }
}

function barrier(parties) {
  let arrived = 0
  let release
  const gate = new Promise((resolve) => { release = resolve })
  return async () => { arrived += 1; if (arrived >= parties) release(); await gate }
}

function wrapRepo(repo, hooks = {}) {
  return new Proxy(repo, {
    get(target, prop, receiver) {
      if (prop === '__target') return target
      const value = Reflect.get(target, prop, receiver)
      if (typeof value !== 'function') return value
      return async (...args) => {
        if (hooks.before?.[prop]) await hooks.before[prop](...args)
        const result = await value.apply(target, args)
        if (hooks.after?.[prop]) await hooks.after[prop](result, ...args)
        return result
      }
    },
  })
}

function qty(cart, productId) {
  return (cart?.items || []).filter((i) => i.productId === productId).reduce((s, i) => s + (i.quantity || 0), 0)
}

function assertMergeSuccess(result, uid) {
  assert.ok(result && typeof result === 'object')
  assert.ok(result.data && typeof result.data === 'object')
  assert.equal(result.data.userId, uid)
  assert.ok(Array.isArray(result.data.items))
}

test('cart mongo integration (opt-in, jojohub_test only, requires explicit approval)', {
  skip: !optInEnabled() && `set ${OPT_IN_ENV}=${OPT_IN_VALUE} to run with explicit approval`,
}, async (t) => {
  if (!optInEnabled()) return // defensive: never connect without explicit opt-in
  const { client, db } = await connectGuardedTestDb()
  const syntheticUserIds = new Set()
  try {
    assertTestDatabaseName(db.databaseName)
    const carts = db.collection('carts')
    const track = (uid) => { syntheticUserIds.add(uid); return uid }
    const cleanupTracked = async () => {
      assertTestDatabaseName(db.databaseName)
      const ids = [...syntheticUserIds]
      if (ids.length) await carts.deleteMany({ userId: { $in: ids } })
      for (const uid of ids) assert.equal(await carts.findOne({ userId: uid }), null)
    }

    await t.test('1. cart creation, retrieval, update and deletion', async () => {
      const uid = track(syntheticUid('crud'))
      const repo = new CartRepository(db)
      assertTestDatabaseName(db.databaseName)
      const created = await repo.createIfAbsent(uid, { items: [{ productId: 'p1', quantity: 1, selectedVariants: {}, personalization: {} }], revision: 1 })
      assert.equal(created.created, true)
      const read = await repo.findByUserId(uid)
      assert.equal(read.userId, uid)
      assert.equal(read.revision, 1)
      const saved = await repo.saveIfRevisionMatches(uid, 1, { items: [{ productId: 'p1', quantity: 2, selectedVariants: {}, personalization: {} }] })
      assert.equal(saved.ok, true)
      assert.equal(saved.cart.revision, 2)
      const afterUpdate = await repo.findByUserId(uid)
      assert.equal(afterUpdate.items[0].quantity, 2)
      await repo.deleteByUserId(uid)
      assert.equal(await repo.findByUserId(uid), null)
    })

    await t.test('2. conditional revision update and stale revision rejection', async () => {
      const uid = track(syntheticUid('cas'))
      const repo = new CartRepository(db)
      await repo.createIfAbsent(uid, { items: [] })
      const ok = await repo.saveIfRevisionMatches(uid, 1, { items: [{ productId: 'p2', quantity: 1 }] })
      assert.equal(ok.ok, true)
      const stale = await repo.saveIfRevisionMatches(uid, 1, { items: [{ productId: 'p3', quantity: 1 }] })
      assert.equal(stale.ok, false)
      const current = await repo.findByUserId(uid)
      assert.equal(current.revision, 2)
      assert.equal(current.items[0].productId, 'p2')
    })

    await t.test('3. same operation ID and same payload replay', async () => {
      const uid = track(syntheticUid('replay'))
      const productRepo = makeProductRepo([makeProduct('prod1')])
      const service = new CartService(db, { cartRepository: new CartRepository(db), productRepository: productRepo })
      await new CartRepository(db).createIfAbsent(uid, { items: [{ productId: 'prod1', quantity: 3, selectedVariants: {}, personalization: {} }] })
      const op = syntheticOp('same')
      const payload = { items: [{ productId: 'prod1', quantity: 2 }] }
      const first = await service.mergeCart(identity(uid), op, payload)
      const second = await service.mergeCart(identity(uid), op, payload)
      assert.deepEqual(second, first)
      const cart = await new CartRepository(db).findByUserId(uid)
      assert.equal(qty(cart, 'prod1'), first.data.items.find((i) => i.productId === 'prod1').quantity)
      assert.equal(cart.recentOperations.filter((r) => r.operationId === op).length, 1)
    })

    await t.test('4. same operation ID with a different payload', async () => {
      const uid = track(syntheticUid('reuse'))
      const productRepo = makeProductRepo([makeProduct('prod1')])
      const service = new CartService(db, { cartRepository: new CartRepository(db), productRepository: productRepo })
      const op = syntheticOp('diff')
      await service.mergeCart(identity(uid), op, { items: [{ productId: 'prod1', quantity: 2 }] })
      await assert.rejects(
        () => service.mergeCart(identity(uid), op, { items: [{ productId: 'prod1', quantity: 1 }] }),
        (error) => error instanceof CartConflictError && error.code === 'IDEMPOTENCY_KEY_REUSED',
      )
      const cart = await new CartRepository(db).findByUserId(uid)
      assert.equal(qty(cart, 'prod1'), 2)
    })

    await t.test('5. concurrent requests using the same operation ID', async () => {
      const uid = track(syntheticUid('sameop-concurrent'))
      const productRepo = makeProductRepo([makeProduct('prod1')])
      await new CartRepository(db).createIfAbsent(uid, { items: [{ productId: 'prod1', quantity: 3, selectedVariants: {}, personalization: {} }] })
      const hold = barrier(2)
      let reads = 0
      const repo = wrapRepo(new CartRepository(db), {
        before: { async findByUserId() { reads += 1; if (reads <= 2) await hold() } },
      })
      const service = new CartService(db, { cartRepository: repo, productRepository: productRepo })
      const op = syntheticOp('concurrent-same')
      const payload = { items: [{ productId: 'prod1', quantity: 2 }] }
      const [a, b] = await Promise.all([
        service.mergeCart(identity(uid), op, payload),
        service.mergeCart(identity(uid), op, payload),
      ])
      assert.deepEqual(a, b)
      const cart = await new CartRepository(db).findByUserId(uid)
      assert.equal(qty(cart, 'prod1'), 5)
      assert.equal((cart.recentOperations || []).filter((r) => r.operationId === op).length, 1)
    })

    await t.test('6. concurrent requests using different operation IDs', async () => {
      const uid = track(syntheticUid('diffop-concurrent'))
      const productRepo = makeProductRepo([makeProduct('prod1'), makeProduct('prod2')])
      await new CartRepository(db).createIfAbsent(uid, { items: [] })
      const base = await new CartRepository(db).findByUserId(uid)
      const baseRevision = base.revision
      const hold = barrier(2)
      let reads = 0
      const repo = wrapRepo(new CartRepository(db), {
        before: { async findByUserId() { reads += 1; if (reads <= 2) await hold() } },
      })
      const service = new CartService(db, { cartRepository: repo, productRepository: productRepo })
      const opA = syntheticOp('op-a')
      const opB = syntheticOp('op-b')
      const payloadA = { items: [{ productId: 'prod1', quantity: 1 }] }
      const payloadB = { items: [{ productId: 'prod2', quantity: 1 }] }
      const [r1, r2] = await Promise.allSettled([
        service.mergeCart(identity(uid), opA, payloadA),
        service.mergeCart(identity(uid), opB, payloadB),
      ])

      // Legitimate bounded CAS conflict: CartConflictError CART_UPDATE_CONFLICT means the mutation
      // was NOT silently lost as a successful commit; caller may retry. Any other failure is unexplained.
      for (const r of [r1, r2]) {
        if (r.status === 'rejected') {
          assert.ok(r.reason instanceof CartConflictError, `unexpected rejection type: ${r.reason?.name || typeof r.reason}`)
          assert.equal(r.reason.code, 'CART_UPDATE_CONFLICT', `unexpected rejection code: ${r.reason.code}`)
        } else {
          assertMergeSuccess(r.value, uid)
        }
      }
      const fulfilledOps = []
      if (r1.status === 'fulfilled') fulfilledOps.push(opA)
      if (r2.status === 'fulfilled') fulfilledOps.push(opB)
      assert.ok(fulfilledOps.length >= 1, 'at least one different-op merge must succeed or surface bounded conflict')

      const cart = await new CartRepository(db).findByUserId(uid)
      // Every successful operation must remain represented (no silently lost successful mutation, no duplicates).
      assert.equal(qty(cart, 'prod1'), r1.status === 'fulfilled' ? 1 : 0)
      assert.equal(qty(cart, 'prod2'), r2.status === 'fulfilled' ? 1 : 0)
      // Revision consistency: increments once per committed successful mutation from base.
      const committed = fulfilledOps.length
      assert.ok(cart.revision >= baseRevision + committed, `revision ${cart.revision} must reflect >= ${committed} commit(s) from ${baseRevision}`)
      // Receipt consistency for successful operations.
      const receipts = cart.recentOperations || []
      for (const opId of fulfilledOps) {
        assert.equal(receipts.filter((r) => r.operationId === opId).length, 1, `exactly one receipt for successful op ${opId}`)
      }
      // If a conflict occurred (op not fulfilled), it must not have left a committed receipt/quantity.
      if (r1.status === 'rejected') assert.equal(receipts.filter((r) => r.operationId === opA).length, 0)
      if (r2.status === 'rejected') assert.equal(receipts.filter((r) => r.operationId === opB).length, 0)
    })

    await t.test('7. merge racing with an ordinary cart mutation', async () => {
      const uid = track(syntheticUid('race-mutation'))
      const productRepo = makeProductRepo([makeProduct('prod1'), makeProduct('prod2')])
      await new CartRepository(db).createIfAbsent(uid, { items: [{ productId: 'prod1', quantity: 1, selectedVariants: {}, personalization: {} }] })
      const base = await new CartRepository(db).findByUserId(uid)
      const baseRevision = base.revision
      const hold = barrier(2)
      let reads = 0
      const repo = wrapRepo(new CartRepository(db), {
        before: { async findByUserId() { reads += 1; if (reads <= 2) await hold() } },
      })
      const service = new CartService(db, { cartRepository: repo, productRepository: productRepo })
      const mergeOp = syntheticOp('race-merge')
      const [mergeRes, addRes] = await Promise.allSettled([
        service.mergeCart(identity(uid), mergeOp, { items: [{ productId: 'prod1', quantity: 2 }] }), // +2 => 3
        service.addItem(identity(uid), { productId: 'prod2', quantity: 1 }),
      ])

      for (const r of [mergeRes, addRes]) {
        if (r.status === 'rejected') {
          assert.ok(r.reason instanceof CartConflictError, `unexpected rejection type: ${r.reason?.name}`)
          assert.equal(r.reason.code, 'CART_UPDATE_CONFLICT', `unexpected rejection code: ${r.reason.code}`)
        }
      }
      const mergeOk = mergeRes.status === 'fulfilled'
      const addOk = addRes.status === 'fulfilled'
      assert.ok(mergeOk || addOk, 'at least one racing mutation must succeed')

      const cart = await new CartRepository(db).findByUserId(uid)
      // Every successfully committed mutation remains represented; no duplication.
      assert.equal(qty(cart, 'prod1'), mergeOk ? 3 : 1, 'merge result must be represented exactly once when successful')
      assert.equal(qty(cart, 'prod2'), addOk ? 1 : 0, 'add result must be represented exactly once when successful')
      const committed = (mergeOk ? 1 : 0) + (addOk ? 1 : 0)
      assert.equal(cart.revision, baseRevision + committed, 'revision must match committed state')
      const receipts = cart.recentOperations || []
      assert.equal(receipts.filter((r) => r.operationId === mergeOp).length, mergeOk ? 1 : 0)
    })

    await t.test('8. receipt expiry and reuse', async () => {
      const uid = track(syntheticUid('expiry'))
      const productRepo = makeProductRepo([makeProduct('prod1')])
      const service = new CartService(db, { cartRepository: new CartRepository(db), productRepository: productRepo })
      const op = syntheticOp('expired')
      const payload = { items: [{ productId: 'prod1', quantity: 1 }] }
      const first = await service.mergeCart(identity(uid), op, payload)
      assertMergeSuccess(first, uid)
      const before = await new CartRepository(db).findByUserId(uid)
      const original = (before.recentOperations || []).find((r) => r.operationId === op)
      assert.ok(original, 'original receipt must exist')
      assert.ok(original.expiresAt instanceof Date || typeof original.expiresAt === 'string')

      // Controlled write to tracked synthetic cart only: expire receipt.
      await carts.updateOne(
        { userId: uid, 'recentOperations.operationId': op },
        { $set: { 'recentOperations.$.expiresAt': new Date(Date.now() - 1000) } },
      )
      const expiredCart = await carts.findOne({ userId: uid })
      const expiredReceipt = (expiredCart.recentOperations || []).find((r) => r.operationId === op)
      assert.ok(new Date(expiredReceipt.expiresAt).getTime() < Date.now(), 'receipt must be expired before reuse')

      // Reusing same operationId after expiry is accepted under documented rule (repository predicate ignores expired duplicates).
      const expectedFingerprint = fingerprintCartOperation('cart_merge', {
        items: [
          {
            productId: 'prod1',
            quantity: 1,
            selectedVariants: {},
            personalization: {},
          },
        ],
      })
      const reused = await service.mergeCart(identity(uid), op, payload)
      assertMergeSuccess(reused, uid)
      const afterReuse = await new CartRepository(db).findByUserId(uid)
      // New/active receipt for this op must have expected fingerprint and valid expiry; result snapshot present.
      const active = (afterReuse.recentOperations || []).find((r) => r.operationId === op && new Date(r.expiresAt).getTime() > Date.now())
      assert.ok(active, 'accepted reuse must leave an unexpired receipt for the operation')
      assert.equal(active.fingerprintHash, expectedFingerprint)
      assert.ok(active.resultSnapshot && typeof active.resultSnapshot === 'object')
      assert.deepEqual(active.resultSnapshot, reused)
      assert.ok(new Date(active.expiresAt).getTime() > new Date(active.completedAt).getTime())

      // Unexpired receipt still replays same payload (no duplicate mutation)...
      const replay = await service.mergeCart(identity(uid), op, payload)
      assert.deepEqual(replay, reused)
      // ...and cannot be reused with a different payload.
      await assert.rejects(
        () => service.mergeCart(identity(uid), op, { items: [{ productId: 'prod1', quantity: 2 }] }),
        (error) => error instanceof CartConflictError && error.code === 'IDEMPOTENCY_KEY_REUSED',
      )
    })

    await t.test('9. receipt pruning and capacity limits', async () => {
      const uid = track(syntheticUid('capacity'))
      const productRepo = makeProductRepo([makeProduct('prod1')])
      const service = new CartService(db, { cartRepository: new CartRepository(db), productRepository: productRepo })
      await new CartRepository(db).createIfAbsent(uid, { items: [] })

      // Seed exactly 16 unexpired receipts on tracked synthetic cart (documented MAX_OPERATION_RECEIPTS=16).
      const now = Date.now()
      const seedIds = Array.from({ length: 16 }, (_, i) => `it-seed-receipt-${i}-${crypto.randomBytes(3).toString('hex')}`)
      const receipts = seedIds.map((operationId, i) => ({
        operationId,
        operationType: 'cart_merge',
        fingerprintHash: fingerprintCartOperation('cart_merge', { items: [{ productId: 'prod1', quantity: 1, seed: i }] }),
        resultRevision: 1,
        resultSnapshot: { data: { userId: uid, revision: 1, items: [], unavailableItems: [], itemCount: 0, subtotalKobo: 0, currency: 'NGN' }, unmergedItems: [] },
        completedAt: new Date(now - 60_000),
        expiresAt: new Date(now + 24 * 60 * 60 * 1000),
      }))
      await carts.updateOne({ userId: uid }, { $set: { recentOperations: receipts } })
      const beforeReject = await new CartRepository(db).findByUserId(uid)
      assert.equal(beforeReject.recentOperations.length, 16)

      // Documented capacity behavior: new unexpired receipt cannot be added when 16 unexpired remain.
      await assert.rejects(
        () => service.mergeCart(identity(uid), syntheticOp('over-cap'), { items: [{ productId: 'prod1', quantity: 1 }] }),
        (error) => error instanceof CartConflictError && error.code === 'IDEMPOTENCY_RECEIPT_LIMIT',
      )
      const afterReject = await new CartRepository(db).findByUserId(uid)
      assert.equal(afterReject.recentOperations.length, 16, 'receipt count unchanged when new operation rejected')
      assert.deepEqual((afterReject.items || []), (beforeReject.items || []), 'cart contents unchanged when rejected')
      assert.equal(afterReject.revision, beforeReject.revision)

      // Expire 15 seeded receipts (leave 1 unexpired) on tracked synthetic cart; pruning removes only eligible expired receipts.
      const keepId = seedIds[0]
      await carts.updateOne(
        { userId: uid },
        { $set: { 'recentOperations.$[e].expiresAt': new Date(now - 1000) } },
        { arrayFilters: [{ 'e.operationId': { $ne: keepId } }] },
      )
      const okOp = syntheticOp('after-prune')
      const ok = await service.mergeCart(identity(uid), okOp, { items: [{ productId: 'prod1', quantity: 1 }] })
      assertMergeSuccess(ok, uid)
      const afterPrune = await new CartRepository(db).findByUserId(uid)
      const receiptIds = new Set((afterPrune.recentOperations || []).map((r) => r.operationId))
      assert.ok(receiptIds.has(okOp), 'new operation receipt present')
      assert.ok(receiptIds.has(keepId), 'unexpired seeded receipt preserved')
      for (const expiredId of seedIds.slice(1)) {
        assert.ok(!receiptIds.has(expiredId), `expired receipt ${expiredId} must be pruned`)
      }
    })

    await t.test('10. replay after a subsequent ordinary cart mutation', async () => {
      const uid = track(syntheticUid('replay-after-mutation'))
      const productRepo = makeProductRepo([makeProduct('prod1'), makeProduct('prod2', { priceKobo: 25000 })])
      const service = new CartService(db, { cartRepository: new CartRepository(db), productRepository: productRepo })
      await new CartRepository(db).createIfAbsent(uid, { items: [{ productId: 'prod1', quantity: 3, selectedVariants: {}, personalization: {} }] })
      const op = syntheticOp('replay-later')
      const first = await service.mergeCart(identity(uid), op, { items: [{ productId: 'prod1', quantity: 2 }] })
      await service.addItem(identity(uid), { productId: 'prod2', quantity: 1 })
      const replay = await service.mergeCart(identity(uid), op, { items: [{ productId: 'prod1', quantity: 2 }] })
      assert.deepEqual(replay, first)
      const cart = await new CartRepository(db).findByUserId(uid)
      assert.ok(qty(cart, 'prod2') >= 1)
      assert.equal((cart.recentOperations || []).filter((r) => r.operationId === op).length, 1)
    })

    await t.test('11. lost-response simulation followed by same-operation retry', async () => {
      const uid = track(syntheticUid('lost-response'))
      const productRepo = makeProductRepo([makeProduct('prod1')])
      const service = new CartService(db, { cartRepository: new CartRepository(db), productRepository: productRepo })
      await new CartRepository(db).createIfAbsent(uid, { items: [{ productId: 'prod1', quantity: 3, selectedVariants: {}, personalization: {} }] })
      const op = syntheticOp('lost')
      const payload = { items: [{ productId: 'prod1', quantity: 2 }] }
      const committed = await service.mergeCart(identity(uid), op, payload)
      const retried = await service.mergeCart(identity(uid), op, payload)
      assert.deepEqual(retried, committed)
      const cart = await new CartRepository(db).findByUserId(uid)
      assert.equal(qty(cart, 'prod1'), 5)
    })

    await t.test('12. partial merge and unresolved-only retry', async () => {
      const uid = track(syntheticUid('partial'))
      const productRepo = makeProductRepo([makeProduct('prod1')])
      const service = new CartService(db, { cartRepository: new CartRepository(db), productRepository: productRepo })
      await new CartRepository(db).createIfAbsent(uid, { items: [] })
      const first = await service.mergeCart(identity(uid), syntheticOp('partial-1'), {
        items: [{ productId: 'prod1', quantity: 1 }, { productId: 'prod-missing', quantity: 1 }],
      })
      assert.equal(qty({ items: first.data.items }, 'prod1'), 1)
      assert.ok((first.unmergedItems || []).some((i) => i.productId === 'prod-missing'))
      const afterFirst = await new CartRepository(db).findByUserId(uid)
      assert.equal(qty(afterFirst, 'prod1'), 1)
      const second = await service.mergeCart(identity(uid), syntheticOp('partial-2-unresolved'), {
        items: [{ productId: 'prod-missing', quantity: 1 }],
      })
      assert.ok((second.unmergedItems || []).some((i) => i.productId === 'prod-missing'))
      const afterSecond = await new CartRepository(db).findByUserId(uid)
      assert.equal(qty(afterSecond, 'prod1'), 1)
    })

    assertTestDatabaseName(db.databaseName)
    await cleanupTracked()
  } finally {
    if (db && syntheticUserIds.size) {
      try {
        assertTestDatabaseName(db.databaseName)
        await db.collection('carts').deleteMany({ userId: { $in: [...syntheticUserIds] } })
      } catch {}
      for (const uid of syntheticUserIds) {
        try { assert.equal(await db.collection('carts').findOne({ userId: uid }), null) } catch {}
      }
    }
    if (client) await client.close()
  }
})
