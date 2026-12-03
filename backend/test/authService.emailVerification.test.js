import test from 'node:test'
import assert from 'node:assert/strict'
import { AuthService } from '../src/services/authService.js'
import { hashPassword, hashToken, signRefreshToken } from '../src/utils/authTokens.js'

const ACCESS_SECRET = 'a'.repeat(32)
const REFRESH_SECRET = 'b'.repeat(32)

function makeService(users) {
  const service = new AuthService({ collection: () => ({}) }, ACCESS_SECRET, REFRESH_SECRET)
  service.users = users
  return service
}

test('login refuses a correct password until email is verified', async () => {
  const password = 'CorrectPass123!A'
  const user = {
    _id: 'customer-id',
    email: 'person@example.com',
    emailNormalized: 'person@example.com',
    passwordHash: await hashPassword(password),
    emailVerified: false,
    role: 'customer',
  }
  const service = makeService({
    async findByEmailNormalized() { return user },
    collection: { async updateOne() { throw new Error('Unverified login must not update tokens') } },
  })

  await assert.rejects(
    () => service.login({ email: user.email, password }),
    (error) => error?.code === 'EMAIL_NOT_VERIFIED',
  )
})

test('refresh refuses and revokes sessions belonging to an unverified user', async () => {
  const user = {
    _id: 'customer-id',
    email: 'person@example.com',
    emailVerified: false,
    refreshTokens: ['old-token-hash'],
  }
  let update
  const service = makeService({
    async findById() { return user },
    collection: {
      async updateOne(filter, changes) {
        update = { filter, changes }
        return { modifiedCount: 1 }
      },
    },
  })
  const token = signRefreshToken(user, REFRESH_SECRET)

  await assert.rejects(
    () => service.refresh(token),
    (error) => error?.code === 'EMAIL_NOT_VERIFIED',
  )
  assert.deepEqual(update.changes, { $set: { refreshTokens: [] } })
})

test('verification token stores only a hash and an expiry on the unverified user', async () => {
  const user = { _id: 'customer-id', emailVerified: false }
  let update
  const service = makeService({
    async findById() { return user },
    collection: {
      async updateOne(filter, changes) {
        update = { filter, changes }
        return { modifiedCount: 1 }
      },
    },
  })

  const token = await service.createEmailVerificationToken('customer-id')
  assert.match(token, /^[a-f\d]{64}$/i)
  assert.equal(update.changes.$set.verificationTokenHash, hashToken(token))
  assert.notEqual(update.changes.$set.verificationTokenHash, token)
  assert.ok(update.changes.$set.verificationTokenExpiresAt instanceof Date)
  assert.deepEqual(update.filter, { _id: user._id, emailVerified: { $ne: true } })
})

test('verification consumes an unexpired token and marks the account verified', async () => {
  const token = 'a'.repeat(64)
  let update
  const user = {
    _id: 'customer-id',
    email: 'person@example.com',
    emailVerified: true,
    verificationTokenHash: null,
    verificationTokenExpiresAt: null,
  }
  const service = makeService({
    collection: {
      async findOneAndUpdate(filter, changes, options) {
        update = { filter, changes, options }
        return user
      },
    },
  })

  const result = await service.verifyEmail(token)
  assert.equal(result.emailVerified, true)
  assert.equal(update.filter.verificationTokenHash, hashToken(token))
  assert.ok(update.filter.verificationTokenExpiresAt.$gt instanceof Date)
  assert.deepEqual(update.changes.$set, {
    emailVerified: true,
    verificationTokenHash: null,
    verificationTokenExpiresAt: null,
  })
  assert.deepEqual(update.options, { returnDocument: 'after' })
})

test('verification rejects malformed and expired tokens', async () => {
  const service = makeService({
    collection: {
      async findOneAndUpdate() { return null },
    },
  })
  await assert.rejects(
    () => service.verifyEmail('malformed'),
    (error) => error?.code === 'INVALID_OR_EXPIRED_VERIFICATION_TOKEN',
  )
  await assert.rejects(
    () => service.verifyEmail('a'.repeat(64)),
    (error) => error?.code === 'INVALID_OR_EXPIRED_VERIFICATION_TOKEN',
  )
})
