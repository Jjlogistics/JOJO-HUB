import { test } from 'node:test'
import assert from 'node:assert/strict'
import { UserRepository } from '../src/repositories/userRepository.js'

function makeDb(documents = []) {
  const calls = { indexes: [], filters: [] }
  const collection = {
    find(filter, options) {
      calls.filters.push({ filter, options })
      return {
        limit(count) {
          assert.equal(count, 2)
          return {
            async toArray() {
              return documents.slice(0, count)
            },
          }
        },
      }
    },
    async createIndex(key, options) {
      calls.indexes.push({ key, options })
      return 'index'
    },
  }
  return {
    calls,
    collection: () => collection,
  }
}

test('email lookup matches normalized addresses case-insensitively and escapes regex input', async () => {
  const db = makeDb([{ email: 'User.Name+tag@Example.com' }])
  const repository = new UserRepository(db)
  const found = await repository.findByEmailNormalized('user.name+tag@example.com')

  assert.equal(found.email, 'User.Name+tag@Example.com')
  const emailExpression = db.calls.filters[0].filter.$or[1].email
  assert.equal(emailExpression.ignoreCase, true)
  assert.equal(emailExpression.test('USER.NAME+TAG@EXAMPLE.COM'), true)
  assert.equal(emailExpression.test('userXname+tag@example.com'), false)
})

test('ambiguous legacy email matches are rejected instead of selecting an arbitrary account', async () => {
  const db = makeDb([
    { email: 'user@example.com' },
    { email: 'USER@EXAMPLE.COM' },
  ])
  const repository = new UserRepository(db)
  await assert.rejects(
    () => repository.findByEmailNormalized('user@example.com'),
    (error) => error.code === 'EMAIL_IDENTITY_CONFLICT',
  )
})

test('user indexes enforce unique email, normalized email and Firebase UID identities', async () => {
  const db = makeDb()
  const repository = new UserRepository(db)
  await repository.ensureIndexes()

  assert.deepEqual(db.calls.indexes, [
    { key: { email: 1 }, options: { unique: true } },
    { key: { emailNormalized: 1 }, options: { unique: true, sparse: true } },
    { key: { firebaseUid: 1 }, options: { unique: true, sparse: true } },
  ])
  assert.equal(Object.hasOwn(db.calls.indexes[0].options, 'sparse'), false)
})
