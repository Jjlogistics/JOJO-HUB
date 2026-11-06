import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { UserRepository } from '../src/repositories/userRepository.js'
import { connectTestDb, assertTestDatabase, cleanupTestUsers, generateIdentity } from './authHarness.js'

test('repository integration', async () => {
  const { client, db } = await connectTestDb()
  assertTestDatabase(db.databaseName)
  const repo = new UserRepository(db)
  const identity = generateIdentity('repository')
  const uniqueEmail = identity.email
  let createdId = null
  try {
    const created = await repo.create({ email: uniqueEmail })
    createdId = created._id
    assert.ok(created._id)
    const found = await repo.findById(created._id.toString())
    assert.equal(found.email, uniqueEmail)
    const missing = await repo.findById('000000000000000000000000')
    assert.equal(missing, null)
  } finally {
    if (createdId) await db.collection('users').deleteOne({ _id: new ObjectId(createdId) })
    await client.close()
  }
})
