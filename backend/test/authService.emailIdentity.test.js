import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AuthService } from '../src/services/authService.js'

test('standalone auth normalizes email before case-insensitive repository lookup', async () => {
  const db = { collection: () => ({}) }
  const service = new AuthService(db, 'a'.repeat(32), 'b'.repeat(32))
  let queriedEmail
  service.users = {
    async findByEmailNormalized(email) {
      queriedEmail = email
      return null
    },
  }

  await assert.rejects(
    () => service.login({ email: ' User@Example.COM ', password: 'not-used' }),
    /Invalid credentials/,
  )
  assert.equal(queriedEmail, 'user@example.com')
})

test('registration checks normalized identity before creating a customer', async () => {
  const service = new AuthService({ collection: () => ({}) }, 'a'.repeat(32), 'b'.repeat(32))
  const calls = []
  service.users = {
    async findByEmailNormalized(email) {
      calls.push(email)
      return null
    },
    async create(document) {
      calls.push(document.emailNormalized)
      return { _id: 'mongo-id', ...document }
    },
  }

  const result = await service.register({
    email: ' New.User@Example.COM ',
    password: 'valid-test-password',
    name: 'New User',
  })

  assert.deepEqual(calls, ['new.user@example.com', 'new.user@example.com'])
  assert.equal(Object.hasOwn(result, '_id'), false)
})

test('registration does not call ensureIndexes during a request', async () => {
  const service = new AuthService({ collection: () => ({}) }, 'a'.repeat(32), 'b'.repeat(32))
  service.users = {
    async findByEmailNormalized(email) {
      assert.equal(email, 'new.user@example.com')
      return null
    },
    async ensureIndexes() {
      throw new Error('ensureIndexes must not be called during registration')
    },
    async create(document) {
      return { _id: 'mongo-id', ...document }
    },
  }

  const result = await service.register({
    email: ' New.User@Example.COM ',
    password: 'valid-test-password',
    name: 'New User',
  })

  assert.equal(Object.hasOwn(result, '_id'), false)
})

test('registration maps create-time duplicate-key conflicts to an actionable auth error', async () => {
  const service = new AuthService({ collection: () => ({}) }, 'a'.repeat(32), 'b'.repeat(32))
  service.users = {
    async findByEmailNormalized() {
      return null
    },
    async create() {
      const error = new Error('A record with this value already exists.')
      error.code = 'duplicate-key'
      throw error
    },
  }

  await assert.rejects(
    () => service.register({
      email: 'dup@example.com',
      password: 'valid-test-password',
      name: 'Dup User',
    }),
    (error) => error?.code === 'EMAIL_ALREADY_EXISTS',
  )
})

test('public auth user data omits storage and token internals', () => {
  const service = new AuthService({ collection: () => ({}) }, 'a'.repeat(32), 'b'.repeat(32))
  const publicUser = service.sanitize({
    _id: 'mongo-object-id',
    firebaseUid: 'firebase-internal-uid',
    email: 'person@example.com',
    passwordHash: 'secret-hash',
    refreshTokens: ['secret-refresh-token-hash'],
    resetTokenHash: 'secret-reset-token-hash',
    verificationTokenHash: 'secret-verification-token-hash',
    role: 'customer',
  })

  assert.deepEqual(publicUser, {
    id: 'mongo-object-id',
    uid: 'mongo-object-id',
    email: 'person@example.com',
    role: 'customer',
    displayName: '',
  })
})
