import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { CustomerProfileService, CustomerIdentityConflictError, CustomerProfileUnavailableError } from '../src/services/customerProfileService.js'

function makeRepo(initial = []) {
  const docs = initial.map((d) => ({ ...d, _id: d._id || new ObjectId() }))
  return {
    docs,
    async findById(id) {
      return docs.find((d) => String(d._id) === String(id)) || null
    },
    async createValidated(doc) {
      if (docs.some((d) => d.emailNormalized && d.emailNormalized === doc.emailNormalized)) {
        const err = new Error('dup email'); err.code = 'CUSTOMER_PROFILE_CONFLICT'; throw err
      }
      const created = { ...doc, _id: new ObjectId(), createdAt: new Date(), updatedAt: new Date() }
      docs.push(created)
      return created
    },
  }
}

test('existing authenticated user is returned without creating a duplicate', async () => {
  const existingId = new ObjectId()
  const repo = makeRepo([{ _id: existingId, email: 'user@example.com', emailNormalized: 'user@example.com', role: 'customer', emailVerified: true }])
  const service = new CustomerProfileService(null, { repository: repo })
  const result = await service.getOrProvision({ id: String(existingId), email: 'user@example.com' })
  assert.equal(result.created, false)
  assert.equal(result.profile.id, String(existingId))
  assert.equal(result.profile.email, 'user@example.com')
  assert.equal(repo.docs.length, 1)
})

test('missing user record provisions a minimal profile keyed by email', async () => {
  const repo = makeRepo()
  const service = new CustomerProfileService(null, { repository: repo })
  const result = await service.getOrProvision({ id: '507f1f77bcf86cd799439011', email: 'New@Example.com' })
  assert.equal(result.created, true)
  assert.equal(result.profile.email, 'New@Example.com')
  assert.equal(result.profile.authProvider, 'password')
  assert.equal(repo.docs.length, 1)
  assert.equal(repo.docs[0].emailNormalized, 'new@example.com')
})

test('missing identity id is rejected as unavailable', async () => {
  const repo = makeRepo()
  const service = new CustomerProfileService(null, { repository: repo })
  await assert.rejects(
    () => service.getOrProvision({ email: 'user@example.com' }),
    (err) => err instanceof CustomerProfileUnavailableError,
  )
})

test('missing user with an invalid email is rejected as unavailable', async () => {
  const repo = makeRepo()
  const service = new CustomerProfileService(null, { repository: repo })
  await assert.rejects(
    () => service.getOrProvision({ id: '507f1f77bcf86cd799439011', email: 'not-an-email' }),
    (err) => err instanceof CustomerProfileUnavailableError,
  )
  assert.equal(repo.docs.length, 0)
})

test('provisioning race that hits a duplicate email resolves to a conflict', async () => {
  const repo = makeRepo([{ email: 'taken@example.com', emailNormalized: 'taken@example.com', role: 'customer' }])
  const service = new CustomerProfileService(null, { repository: repo })
  await assert.rejects(
    () => service.getOrProvision({ id: '507f1f77bcf86cd799439011', email: 'taken@example.com' }),
    (err) => err instanceof CustomerIdentityConflictError || err.code === 'CUSTOMER_IDENTITY_CONFLICT',
  )
  assert.equal(repo.docs.length, 1)
})