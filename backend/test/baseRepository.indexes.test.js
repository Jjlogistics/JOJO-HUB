import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BaseRepository,
  IndexDefinitionError,
  IndexInitializationError,
  indexDefinitionsCompatible,
} from '../src/repositories/baseRepository.js'

function makeDb({ existing = null, createIndex = async () => 'index', listIndexesError = null } = {}) {
  const calls = { createIndex: [], listIndexes: 0 }
  const collection = {
    async createIndex(key, options) {
      calls.createIndex.push({ key, options })
      return createIndex(key, options)
    },
  }
  if (listIndexesError !== null) {
    collection.listIndexes = () => ({
      async toArray() {
        calls.listIndexes += 1
        throw listIndexesError
      },
    })
  } else if (existing !== null) {
    collection.listIndexes = () => ({
      async toArray() {
        calls.listIndexes += 1
        return existing
      },
    })
  }
  return { calls, collection, db: { collection: () => collection } }
}

test('undefined and null index options are omitted', async () => {
  const mock = makeDb()
  await new BaseRepository(mock.db, 'users').ensureIndexes([
    { key: { email: 1 }, unique: true, sparse: undefined },
    { key: { legacy: 1 }, unique: null, sparse: null },
  ])

  assert.deepEqual(mock.calls.createIndex, [
    { key: { email: 1 }, options: { unique: true } },
    { key: { legacy: 1 }, options: {} },
  ])
})

test('explicit unique and sparse options are preserved', async () => {
  const mock = makeDb()
  await new BaseRepository(mock.db, 'users').ensureIndexes([
    { key: { emailNormalized: 1 }, unique: true, sparse: true },
  ])
  assert.deepEqual(mock.calls.createIndex[0].options, { unique: true, sparse: true })
})

test('invalid index definitions fail before any createIndex call', async () => {
  const mock = makeDb()
  await assert.rejects(
    () => new BaseRepository(mock.db, 'users').ensureIndexes([
      { key: { email: 1 }, sparse: 'true' },
    ]),
    (error) => error instanceof IndexDefinitionError && error.code === 'INDEX_DEFINITION_INVALID',
  )
  assert.equal(mock.calls.createIndex.length, 0)
})

test('compatible existing indexes are retained without recreation', async () => {
  const mock = makeDb({ existing: [
    { name: 'emailNormalized_1', key: { emailNormalized: 1 }, unique: true, sparse: true },
  ] })
  await new BaseRepository(mock.db, 'users').ensureIndexes([
    { key: { emailNormalized: 1 }, unique: true, sparse: true },
  ])
  assert.equal(mock.calls.listIndexes, 1)
  assert.equal(mock.calls.createIndex.length, 0)
})

test('incompatible existing indexes fail without dropping or rebuilding', async () => {
  const mock = makeDb({ existing: [
    { name: 'emailNormalized_1', key: { emailNormalized: 1 }, unique: true, sparse: false },
  ] })
  await assert.rejects(
    () => new BaseRepository(mock.db, 'users').ensureIndexes([
      { key: { emailNormalized: 1 }, unique: true, sparse: true },
    ]),
    (error) => error instanceof IndexInitializationError && error.code === 'INDEX_CONFLICT',
  )
  assert.equal(mock.calls.createIndex.length, 0)
})

test('index creation failures are wrapped with a safe code', async () => {
  const mock = makeDb({ createIndex: async () => {
    const error = new Error('driver failure')
    error.code = 26
    throw error
  } })
  await assert.rejects(
    () => new BaseRepository(mock.db, 'users').ensureIndexes([{ key: { email: 1 }, unique: true }]),
    (error) => error instanceof IndexInitializationError &&
      error.code === 'INDEX_INITIALIZATION_FAILED' && error.collectionName === 'users',
  )
})

test('missing collection NamespaceNotFound (code 26) is treated as no existing indexes and creation proceeds', async () => {
  const error = new Error('ns does not exist: jojohub_test.admins')
  error.code = 26
  error.codeName = 'NamespaceNotFound'
  const mock = makeDb({ listIndexesError: error })
  await new BaseRepository(mock.db, 'admins').ensureIndexes([{ key: { email: 1 }, unique: true }])
  assert.equal(mock.calls.listIndexes, 1)
  assert.deepEqual(mock.calls.createIndex, [{ key: { email: 1 }, options: { unique: true } }])
})

test('missing collection NamespaceNotFound by codeName only is treated as empty', async () => {
  const error = new Error('ns does not exist')
  error.codeName = 'NamespaceNotFound'
  const mock = makeDb({ listIndexesError: error })
  await new BaseRepository(mock.db, 'carts').ensureIndexes([{ key: { userId: 1 }, unique: true }])
  assert.deepEqual(mock.calls.createIndex, [{ key: { userId: 1 }, options: { unique: true } }])
})

test('non-NamespaceNotFound listIndexes errors still fail safely', async () => {
  const error = new Error('not authorized')
  error.code = 13
  error.codeName = 'Unauthorized'
  const mock = makeDb({ listIndexesError: error })
  await assert.rejects(
    () => new BaseRepository(mock.db, 'admins').ensureIndexes([{ key: { email: 1 }, unique: true }]),
    (error) => error instanceof IndexInitializationError &&
      error.code === 'INDEX_INITIALIZATION_FAILED' &&
      error.message === 'Unable to inspect existing indexes before initialization.' &&
      error.originalCode === 13,
  )
  assert.equal(mock.calls.createIndex.length, 0)
})

test('MongoDB text index metadata is recognized as compatible with model {name:"text"} and not recreated', async () => {
  const existingText = {
    name: 'name_text',
    key: { _fts: 'text', _ftsx: 1 },
    weights: { name: 1 },
    default_language: 'english',
    language_override: 'language',
    textIndexVersion: 3,
    unique: false,
    sparse: false,
  }
  const mock = makeDb({ existing: [existingText] })
  await new BaseRepository(mock.db, 'products').ensureIndexes([{ key: { name: 'text' } }])
  assert.equal(mock.calls.listIndexes, 1)
  assert.equal(mock.calls.createIndex.length, 0)
})

test('incompatible text index (different text field weights) is treated as a different index target and fails safely', async () => {
  const existingText = {
    name: 'title_text',
    key: { _fts: 'text', _ftsx: 1 },
    weights: { title: 1 },
  }
  const mock = makeDb({
    existing: [existingText],
    createIndex: async () => {
      // MongoDB allows only one text index per collection; a mismatched target cannot be auto-reconciled.
      const error = new Error('only one text index allowed')
      error.code = 85
      error.codeName = 'IndexOptionsConflict'
      throw error
    },
  })
  mock.collection.dropIndex = async () => { throw new Error('must not drop') }
  await assert.rejects(
    () => new BaseRepository(mock.db, 'products').ensureIndexes([{ key: { name: 'text' } }]),
    (error) => error instanceof IndexInitializationError &&
      error.code === 'INDEX_INITIALIZATION_FAILED' &&
      error.collectionName === 'products',
  )
  assert.equal(mock.calls.createIndex.length, 1)
})

test('ordinary index compatibility checks remain unchanged (key equality)', async () => {
  assert.equal(indexDefinitionsCompatible(
    { key: { userId: 1 }, unique: true, sparse: false },
    { key: { userId: 1 }, options: { unique: true } },
  ), true)
  assert.equal(indexDefinitionsCompatible(
    { key: { userId: 1, createdAt: -1 }, unique: false, sparse: false },
    { key: { userId: 1, createdAt: -1 }, options: {} },
  ), true)
  assert.equal(indexDefinitionsCompatible(
    { key: { userId: 1 }, unique: false, sparse: false },
    { key: { userId: -1 }, options: {} },
  ), false)
  const mock = makeDb({ existing: [{ name: 'userId_1', key: { userId: 1 }, unique: true, sparse: false }] })
  await new BaseRepository(mock.db, 'carts').ensureIndexes([{ key: { userId: 1 }, unique: true }])
  assert.equal(mock.calls.createIndex.length, 0)
})

test('IndexInitializationError preserves safe diagnostic fields and does not enumerate cause', async () => {
  const cause = new Error('driver failure')
  cause.code = 13
  cause.codeName = 'Unauthorized'
  const mock = makeDb({ listIndexesError: cause })
  await assert.rejects(
    () => new BaseRepository(mock.db, 'admins').ensureIndexes([{ key: { email: 1 } }]),
    (error) => {
      assert.ok(error instanceof IndexInitializationError)
      assert.equal(error.code, 'INDEX_INITIALIZATION_FAILED')
      assert.equal(error.collectionName, 'admins')
      assert.equal(error.originalCode, 13)
      // cause is non-enumerable to avoid leaking secrets if an error object is serialized/logged.
      assert.equal(Object.keys(error).includes('cause'), false)
      assert.equal(Object.prototype.propertyIsEnumerable.call(error, 'cause'), false)
      assert.equal(error.cause, cause)
      return true
    },
  )
})
