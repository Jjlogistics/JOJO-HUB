import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectTestDb, assertTestDatabase } from './authHarness.js'
import {
  connectDatabase,
  getDatabase,
  startSession,
  endSession,
  isSessionEnded,
  isDatabaseConnected,
  withTransaction,
  closeDatabase,
} from '../src/config/db.js'

const TEST_COLLECTION = '__txn_session_verify__'

async function cleanupCollection(runId) {
  const db = getDatabase()
  await db.collection(TEST_COLLECTION).deleteMany({ runId })
}

async function setupConnected() {
  // Load env + safety checks from authHarness, then close its client
  const { client } = await connectTestDb()
  await client.close()
  // Connect the shared db.js client
  await connectDatabase(process.env)
  return getDatabase()
}

test('A. database session creation', async () => {
  const db = await setupConnected()
  assertTestDatabase(db.databaseName)
  try {
    const session = startSession()
    assert.ok(session, 'session should be created')
    assert.ok(typeof session.withTransaction === 'function', 'session should support withTransaction')
    assert.ok(typeof session.endSession === 'function', 'session should support endSession')
    assert.equal(isSessionEnded(session), false, 'session should not be ended initially')
    endSession(session)
    assert.equal(isSessionEnded(session), true, 'session should be ended after endSession()')
  } finally {
    await closeDatabase()
  }
})

test('B. transaction commit', async () => {
  const db = await setupConnected()
  assertTestDatabase(db.databaseName)
  const runId = `commit-${Date.now()}`
  try {
    const session = startSession()
    try {
      await session.withTransaction(async (s) => {
        await db.collection(TEST_COLLECTION).insertOne(
          { runId, op: 'insert-a', val: 1 },
          { session: s }
        )
        await db.collection(TEST_COLLECTION).insertOne(
          { runId, op: 'insert-b', val: 2 },
          { session: s }
        )
      })
    } finally {
      endSession(session)
    }

    const count = await db.collection(TEST_COLLECTION).countDocuments({ runId })
    assert.equal(count, 2, 'both committed documents should be present')
  } finally {
    await cleanupCollection(runId)
    await closeDatabase()
  }
})

test('C. transaction rollback', async () => {
  const db = await setupConnected()
  assertTestDatabase(db.databaseName)
  const runId = `rollback-${Date.now()}`
  try {
    const session = startSession()
    let threw = false
    try {
      await session.withTransaction(async (s) => {
        await db.collection(TEST_COLLECTION).insertOne(
          { runId, op: 'insert-rollback', val: 1 },
          { session: s }
        )
        throw new Error('forced-abort')
      })
    } catch (err) {
      threw = true
      assert.equal(err.message, 'forced-abort', 'callback error should propagate')
    } finally {
      endSession(session)
    }
    assert.ok(threw, 'withTransaction should throw when callback throws')

    const count = await db.collection(TEST_COLLECTION).countDocuments({ runId })
    assert.equal(count, 0, 'no rolled-back documents should be present')
  } finally {
    await cleanupCollection(runId)
    await closeDatabase()
  }
})

test('D. two repositories sharing the same session', async () => {
  const db = await setupConnected()
  assertTestDatabase(db.databaseName)
  const runId = `shared-${Date.now()}`
  try {
    const { UserRepository } = await import('../src/repositories/userRepository.js')
    const { ProductRepository } = await import('../src/repositories/productRepository.js')
    const userRepo = new UserRepository(db)
    const productRepo = new ProductRepository(db)

    const userEmail = `shared-${runId}@example.com`
    const productName = `Product ${runId}`

    await withTransaction(async (session) => {
      await userRepo.create({ email: userEmail, role: 'customer' }, session)
      await productRepo.create({
        name: productName,
        slug: `product-${runId}`,
        description: 'Transaction test product.',
        categoryId: 'transaction-test',
        category: 'Transaction Test',
        baseCurrency: 'NGN',
        priceKobo: 10000,
        priceVerification: {
          status: 'verified',
          sourceRef: 'https://example.test/transaction-test',
          verificationMethod: 'admin-attestation-v1',
          verifiedBy: 'transaction-test',
          verifiedAt: new Date(),
        },
        status: 'draft',
      }, session)
    })

    const foundUser = await userRepo.findAll({ email: userEmail })
    assert.equal(foundUser.length, 1, 'user should be committed')
    assert.equal(foundUser[0].email, userEmail)

    const foundProduct = await productRepo.findAll({ name: productName })
    assert.equal(foundProduct.length, 1, 'product should be committed')
    assert.equal(foundProduct[0].name, productName)
  } finally {
    await db.collection('users').deleteMany({ email: `shared-${runId}@example.com` })
    await db.collection('products').deleteMany({ name: `Product ${runId}` })
    await closeDatabase()
  }
})

test('E. normal repository operations without sessions', async () => {
  const db = await setupConnected()
  assertTestDatabase(db.databaseName)
  const runId = `no-session-${Date.now()}`
  try {
    const { UserRepository } = await import('../src/repositories/userRepository.js')
    const userRepo = new UserRepository(db)
    const email = `no-session-${runId}@example.com`

    const created = await userRepo.create({ email, role: 'customer' })
    assert.ok(created._id, 'create without session should work')

    const found = await userRepo.findById(created._id.toString())
    assert.equal(found.email, email)

    const all = await userRepo.findAll({ email })
    assert.equal(all.length, 1, 'findAll without session should work')

    const updated = await userRepo.updateById(created._id.toString(), { name: 'Updated' })
    assert.equal(updated.name, 'Updated', 'updateById without session should work')

    const del = await userRepo.deleteById(created._id.toString())
    assert.equal(del.deletedCount, 1, 'deleteById without session should work')

    const missing = await userRepo.findById(created._id.toString())
    assert.equal(missing, null, 'deleted document should not be found')
  } finally {
    await db.collection('users').deleteMany({ email: { $regex: `^no-session-${runId}@example\.com$` } })
    await closeDatabase()
  }
})

test('F. session cleanup after success', async () => {
  const db = await setupConnected()
  assertTestDatabase(db.databaseName)
  const runId = `cleanup-success-${Date.now()}`
  try {
    let sessionRef = null
    await withTransaction(async (session) => {
      sessionRef = session
      await db.collection(TEST_COLLECTION).insertOne(
        { runId, op: 'success-cleanup', val: 1 },
        { session }
      )
    })
    assert.equal(isSessionEnded(sessionRef), true, 'session should be ended after successful transaction')
  } finally {
    await cleanupCollection(runId)
    await closeDatabase()
  }
})

test('G. session cleanup after failure', async () => {
  const db = await setupConnected()
  assertTestDatabase(db.databaseName)
  const runId = `cleanup-failure-${Date.now()}`
  try {
    let sessionRef = null
    let threw = false
    try {
      await withTransaction(async (session) => {
        sessionRef = session
        await db.collection(TEST_COLLECTION).insertOne(
          { runId, op: 'failure-cleanup', val: 1 },
          { session }
        )
        throw new Error('transaction-failure')
      })
    } catch (err) {
      threw = true
    }
    assert.ok(threw, 'withTransaction should throw on callback error')
    assert.equal(isSessionEnded(sessionRef), true, 'session should be ended after failed transaction')
  } finally {
    await cleanupCollection(runId)
    await closeDatabase()
  }
})

test('H. transaction callback errors propagate correctly', async () => {
  const db = await setupConnected()
  assertTestDatabase(db.databaseName)
  const runId = `propagate-${Date.now()}`
  try {
    let threw = false
    try {
      await withTransaction(async (session) => {
        await db.collection(TEST_COLLECTION).insertOne(
          { runId, op: 'propagate-error', val: 1 },
          { session }
        )
        throw new Error('callback-boom')
      })
    } catch (err) {
      threw = true
      assert.equal(err.message, 'callback-boom', 'error message should match')
    }
    assert.ok(threw, 'callback error should propagate to caller')

    const count = await db.collection(TEST_COLLECTION).countDocuments({ runId })
    assert.equal(count, 0, 'documents should be rolled back when callback throws')
  } finally {
    await cleanupCollection(runId)
    await closeDatabase()
  }
})

test('I. withTransaction requires connected database', async () => {
  assert.equal(isDatabaseConnected(), false, 'db.js client should not be connected initially')
  assert.throws(() => startSession(), /Database not connected/, 'startSession should throw when not connected')
  await assert.rejects(withTransaction(async () => {}), /Database not connected/, 'withTransaction should throw when not connected')
})
