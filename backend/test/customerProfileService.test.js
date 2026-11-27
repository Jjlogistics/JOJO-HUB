import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ObjectId } from 'mongodb'
import { CustomerProfileService, CustomerIdentityConflictError } from '../src/services/customerProfileService.js'

function makeRepo(initial = []) {
  const docs = initial.map((d) => ({ ...d, _id: d._id || new ObjectId() }))
  let indexCalls = 0
  return {
    docs,
    get indexCalls() { return indexCalls },
    async ensureIndexes() { indexCalls++ },
    async findByFirebaseUid(firebaseUid) {
      return docs.find((d) => d.firebaseUid === firebaseUid) || null
    },
    async findAllByEmailNormalized(emailNormalized) {
      return docs.filter((d) =>
        d.emailNormalized === emailNormalized ||
        (typeof d.email === 'string' && d.email.toLowerCase() === emailNormalized))
    },
    async findById(id) {
      return docs.find((d) => String(d._id) === String(id)) || null
    },
    async createValidated(doc) {
      if (docs.some((d) => d.firebaseUid && d.firebaseUid === doc.firebaseUid)) {
        const err = new Error('dup uid'); err.code = 'CUSTOMER_PROFILE_CONFLICT'; throw err
      }
      if (docs.some((d) => d.emailNormalized === doc.emailNormalized)) {
        const err = new Error('dup email'); err.code = 'CUSTOMER_PROFILE_CONFLICT'; throw err
      }
      const created = { ...doc, _id: new ObjectId(), createdAt: new Date(), updatedAt: new Date() }
      docs.push(created)
      return created
    },
    async updateByIdValidated(id, changes) {
      const idx = docs.findIndex((d) => String(d._id) === String(id))
      if (idx < 0) return null
      docs[idx] = { ...docs[idx], ...changes, updatedAt: new Date() }
      return docs[idx]
    },
  }
}

const identity = { uid: 'fb-uid-1', email: 'User@Example.com', emailNormalized: 'user@example.com', emailVerified: true }

test('first verified access creates a MongoDB customer profile', async () => {
  const repo = makeRepo()
  const service = new CustomerProfileService(null, { repository: repo })
  const result = await service.getOrProvision(identity, { displayName: 'Ada Lovelace', providerData: [{ providerId: 'password' }] })
  assert.equal(result.created, true)
  assert.equal(result.profile.authProvider, 'password')
  assert.equal(Object.hasOwn(result.profile, 'id'), false)
  assert.equal(Object.hasOwn(result.profile, '_id'), false)
  assert.equal(Object.hasOwn(result.profile, 'firebaseUid'), false)
  assert.equal(Object.hasOwn(result.profile, 'passwordHash'), false)
  assert.equal(repo.docs.length, 1)
  assert.equal(repo.indexCalls, 0)
})

test('subsequent verified access retrieves existing profile without duplicating', async () => {
  const repo = makeRepo()
  const service = new CustomerProfileService(null, { repository: repo })
  await service.getOrProvision(identity, { displayName: 'Ada', providerData: [{ providerId: 'password' }] })
  const second = await service.getOrProvision(identity, { displayName: 'Ada Updated', providerData: [{ providerId: 'password' }] })
  assert.equal(second.created, false)
  assert.equal(repo.docs.length, 1)
  assert.equal(repo.docs[0].firebaseUid, 'fb-uid-1')
})

test('duplicate Firebase UID is prevented by existing UID lookup', async () => {
  const repo = makeRepo([{ firebaseUid: 'fb-uid-1', email: 'user@example.com', emailNormalized: 'user@example.com', role: 'customer' }])
  const service = new CustomerProfileService(null, { repository: repo })
  const result = await service.getOrProvision(identity, { providerData: [] })
  assert.equal(result.created, false)
  assert.equal(repo.docs.length, 1)
})

test('concurrent first access for one Firebase UID creates only one profile', async () => {
  const repo = makeRepo()
  const service = new CustomerProfileService(null, { repository: repo })
  const results = await Promise.all([
    service.getOrProvision(identity, { providerData: [] }),
    service.getOrProvision(identity, { providerData: [] }),
  ])
  assert.equal(results.filter((result) => result.created).length, 1)
  assert.equal(repo.docs.length, 1)
})

test('matching email linked to a different UID is rejected (no auto-merge)', async () => {
  const repo = makeRepo([{ firebaseUid: 'other-uid', email: 'user@example.com', emailNormalized: 'user@example.com', role: 'customer' }])
  const service = new CustomerProfileService(null, { repository: repo })
  await assert.rejects(
    () => service.getOrProvision(identity, { providerData: [] }),
    (err) => err instanceof CustomerIdentityConflictError || err.code === 'CUSTOMER_IDENTITY_CONFLICT',
  )
  assert.equal(repo.docs.length, 1)
  assert.equal(repo.docs[0].firebaseUid, 'other-uid')
})

test('email case differences resolve to the same normalized identity', async () => {
  const repo = makeRepo()
  const service = new CustomerProfileService(null, { repository: repo })
  await service.getOrProvision({ ...identity, email: 'USER@EXAMPLE.COM' }, { providerData: [] })
  const second = await service.getOrProvision({ ...identity, email: 'user@example.com' }, { providerData: [] })
  assert.equal(second.created, false)
  assert.equal(repo.docs.length, 1)
  assert.equal(repo.docs[0].emailNormalized, 'user@example.com')
})

test('a verified Firebase email change updates the linked profile when the new email is unused', async () => {
  const repo = makeRepo([{
    firebaseUid: identity.uid,
    email: 'old@example.com',
    emailNormalized: 'old@example.com',
    role: 'customer',
  }])
  const service = new CustomerProfileService(null, { repository: repo })
  const result = await service.getOrProvision({
    ...identity,
    email: 'new@example.com',
    emailNormalized: 'new@example.com',
  }, { providerData: [{ providerId: 'google.com' }] })

  assert.equal(result.created, false)
  assert.equal(repo.docs.length, 1)
  assert.equal(repo.docs[0].email, 'new@example.com')
  assert.equal(repo.docs[0].emailNormalized, 'new@example.com')
  assert.equal(repo.docs[0].authProvider, 'google')
})

test('legacy email-only account conflict is rejected without automatic linking', async () => {
  const repo = makeRepo([{ email: 'user@example.com', emailNormalized: 'user@example.com', passwordHash: 'secret', role: 'customer', authProvider: 'password' }])
  const service = new CustomerProfileService(null, { repository: repo })
  await assert.rejects(
    () => service.getOrProvision(identity, { providerData: [{ providerId: 'password' }] }),
    (err) => err.code === 'CUSTOMER_IDENTITY_CONFLICT',
  )
  assert.equal(repo.docs.length, 1)
  assert.equal(repo.docs[0].firebaseUid, undefined)
  assert.equal(repo.docs[0].passwordHash, 'secret')
})

test('Google and email/password Firebase auth are both accepted', async () => {
  const repo = makeRepo()
  const service = new CustomerProfileService(null, { repository: repo })
  const google = await service.getOrProvision(
    { uid: 'g-1', email: 'g@example.com', emailNormalized: 'g@example.com', emailVerified: true },
    { providerData: [{ providerId: 'google.com' }] },
  )
  const password = await service.getOrProvision(
    { uid: 'p-1', email: 'p@example.com', emailNormalized: 'p@example.com', emailVerified: true },
    { providerData: [{ providerId: 'password' }] },
  )
  assert.equal(google.profile.authProvider, 'google')
  assert.equal(password.profile.authProvider, 'password')
})

test('conflicting UID+email pair across different records is rejected', async () => {
  const repo = makeRepo([
    { firebaseUid: 'fb-uid-1', email: 'a@example.com', emailNormalized: 'a@example.com', role: 'customer' },
    { firebaseUid: 'fb-uid-2', email: 'user@example.com', emailNormalized: 'user@example.com', role: 'customer' },
  ])
  const service = new CustomerProfileService(null, { repository: repo })
  await assert.rejects(
    () => service.getOrProvision(identity, { providerData: [] }),
    (err) => err.code === 'CUSTOMER_IDENTITY_CONFLICT',
  )
})

test('duplicate normalized email identities are rejected for manual resolution', async () => {
  const repo = makeRepo([
    { email: 'user@example.com', role: 'customer' },
    { email: 'USER@EXAMPLE.COM', role: 'customer' },
  ])
  const service = new CustomerProfileService(null, { repository: repo })
  await assert.rejects(
    () => service.getOrProvision(identity, { providerData: [] }),
    (err) => err.code === 'CUSTOMER_IDENTITY_CONFLICT',
  )
  assert.equal(repo.docs.length, 2)
})

test('profile provisioning does not call ensureIndexes during a request', async () => {
  const repo = makeRepo()
  // Trap: if the real service ever calls ensureIndexes on the request path, fail.
  repo.ensureIndexes = async () => {
    throw new Error('ensureIndexes must not be called during profile provisioning')
  }
  const service = new CustomerProfileService(null, { repository: repo })
  assert.equal(typeof service.ensureIdentityIndexes, 'undefined')
  assert.equal(Object.prototype.hasOwnProperty.call(service, 'indexesPromise'), false)
  const result = await service.getOrProvision(identity, { providerData: [] })
  assert.equal(result.created, true)
  assert.equal(repo.docs.length, 1)
})
