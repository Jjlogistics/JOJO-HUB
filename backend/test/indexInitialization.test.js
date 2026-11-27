import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  INDEX_PLANS,
  ENABLED_INDEX_COLLECTIONS,
  DISABLED_INDEX_COLLECTIONS,
  IndexPlanError,
  resolveIndexPlans,
  initializeIndexes,
  clearIndexInitializationState,
} from '../src/config/indexInitialization.js'

function makeDb({ failFirst = false } = {}) {
  const calls = []
  let shouldFail = failFirst
  const collections = new Map()
  const db = {
    collection(name) {
      if (!collections.has(name)) {
        collections.set(name, {
          collectionName: name,
          find() {
            return { async toArray() { return [] } }
          },
          listIndexes() {
            return { async toArray() { return [] } }
          },
          async createIndex(key, options) {
            calls.push({ name, key, options })
            if (shouldFail) {
              shouldFail = false
              throw new Error('temporary index failure')
            }
            return `${name}_index`
          },
        })
      }
      return collections.get(name)
    },
  }
  return { db, calls }
}

test('default index plan includes only approved collections and excludes disabled ones', () => {
  const collections = INDEX_PLANS.map((plan) => plan.collection)
  for (const approved of ENABLED_INDEX_COLLECTIONS) {
    assert.ok(collections.includes(approved), `expected approved collection ${approved}`)
  }
  for (const disabled of DISABLED_INDEX_COLLECTIONS) {
    assert.equal(collections.includes(disabled), false, `expected disabled collection ${disabled} excluded`)
  }
  assert.equal(collections.includes('orders'), false)
  assert.equal(collections.includes('payments'), false)
  assert.deepEqual([...collections].sort(), [...ENABLED_INDEX_COLLECTIONS].sort())
})

test('custom plans containing orders or payments are rejected before DB access', async () => {
  const mock = makeDb()
  await assert.rejects(
    () => initializeIndexes(mock.db, {
      plans: [{ collection: 'orders', indexes: [{ key: { idempotencyKey: 1 }, unique: true, sparse: true }] }],
    }),
    (error) => error instanceof IndexPlanError && error.code === 'INDEX_PLAN_REJECTED' && error.collectionName === 'orders',
  )
  await assert.rejects(
    () => initializeIndexes(mock.db, {
      plans: [{ collection: 'payments', indexes: [{ key: { reference: 1 }, unique: true, sparse: true }] }],
    }),
    (error) => error instanceof IndexPlanError && error.code === 'INDEX_PLAN_REJECTED' && error.collectionName === 'payments',
  )
  assert.equal(mock.calls.length, 0)
  assert.throws(
    () => resolveIndexPlans([{ collection: 'orders', indexes: [] }, { collection: 'users', indexes: [] }]),
    (error) => error instanceof IndexPlanError && error.collectionName === 'orders',
  )
  clearIndexInitializationState(mock.db)
})

test('approved custom plans still work and unknown collections are rejected', async () => {
  const mock = makeDb()
  await initializeIndexes(mock.db, {
    plans: [{ collection: 'categories', indexes: [{ key: { slug: 1 }, unique: true, sparse: true }] }],
    runPreflight: false,
  })
  assert.deepEqual(mock.calls.map((c) => c.name), ['categories'])
  clearIndexInitializationState(mock.db)
  assert.throws(
    () => resolveIndexPlans([{ collection: 'supplier_orders', indexes: [] }]),
    (error) => error instanceof IndexPlanError && error.collectionName === 'supplier_orders',
  )
})

test('successful initialization is shared and does not repeat creates', async () => {
  const mock = makeDb()
  const plans = [{ collection: 'users', indexes: [{ key: { email: 1 }, unique: true }] }]
  const first = initializeIndexes(mock.db, { plans })
  const second = initializeIndexes(mock.db, { plans })
  assert.strictEqual(first, second)
  await first
  assert.equal(mock.calls.length, 1)
  clearIndexInitializationState(mock.db)
})

test('failed initialization is recoverable and not permanently cached', async () => {
  const mock = makeDb({ failFirst: true })
  const plans = [{ collection: 'users', indexes: [{ key: { email: 1 }, unique: true }] }]
  await assert.rejects(
    () => initializeIndexes(mock.db, { plans }),
    (error) => error.code === 'APPLICATION_INDEX_INITIALIZATION_FAILED',
  )
  await initializeIndexes(mock.db, { plans })
  assert.equal(mock.calls.length, 2)
  clearIndexInitializationState(mock.db)
})

test('user preflight runs before the first index create', async () => {
  const mock = makeDb()
  const plans = [{ collection: 'users', indexes: [{ key: { email: 1 }, unique: true }] }]
  const users = mock.db.collection('users')
  users.find = () => ({
    async toArray() {
      return [{ _id: 'conflict', email: 'same@example.com' }, { _id: 'other', email: 'SAME@example.com' }]
    },
  })

  await assert.rejects(
    () => initializeIndexes(mock.db, { plans }),
    (error) => error.code === 'USER_IDENTITY_PREFLIGHT_FAILED',
  )
  assert.equal(mock.calls.length, 0)
  clearIndexInitializationState(mock.db)
})

test('invalid index definitions fail before database index operations', async () => {
  const mock = makeDb()
  await assert.rejects(
    () => initializeIndexes(mock.db, {
      plans: [{ collection: 'users', indexes: [{ key: { email: 1 }, sparse: 'true' }] }],
      runPreflight: false,
    }),
    (error) => error.code === 'APPLICATION_INDEX_INITIALIZATION_FAILED' && error.causeCode === 'INDEX_DEFINITION_INVALID',
  )
  assert.equal(mock.calls.length, 0)
  clearIndexInitializationState(mock.db)
})

test('existing index conflicts stop safely and never drop or rebuild', async () => {
  const mock = makeDb()
  const users = mock.db.collection('users')
  users.listIndexes = () => ({
    async toArray() {
      return [{ name: 'emailNormalized_1', key: { emailNormalized: 1 }, unique: true, sparse: false }]
    },
  })
  users.dropIndex = async () => { throw new Error('must not drop') }

  await assert.rejects(
    () => initializeIndexes(mock.db, {
      plans: [{ collection: 'users', indexes: [{ key: { emailNormalized: 1 }, unique: true, sparse: true }] }],
      runPreflight: false,
    }),
    (error) => error.code === 'APPLICATION_INDEX_INITIALIZATION_FAILED' && error.causeCode === 'INDEX_CONFLICT',
  )
  assert.equal(mock.calls.length, 0)
  clearIndexInitializationState(mock.db)
})
