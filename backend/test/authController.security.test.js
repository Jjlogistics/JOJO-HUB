import test from 'node:test'
import assert from 'node:assert/strict'
import { createAuthController } from '../src/controllers/authController.js'

function response() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this },
    json(value) { this.body = value; return this },
  }
}

test('auth controller does not expose unexpected internal errors', async () => {
  const controller = createAuthController({
    async login() { throw new Error('mongodb://secret.example.invalid/?password=do-not-leak') },
  })
  const res = response()
  await controller.login({ body: {} }, res)
  assert.equal(res.statusCode, 401)
  assert.deepEqual(res.body, { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.' } })
})

test('auth controller returns validation errors without internal error details', async () => {
  const controller = createAuthController({
    async register() {
      const error = new Error('unsupported field')
      error.name = 'AuthValidationError'
      error.code = 'INVALID_AUTH_REQUEST'
      throw error
    },
  }, { emailService: { isConfigured: () => true } })
  const res = response()
  await controller.register({
    body: { email: 'person@example.com', password: 'valid-test-password', name: 'Person' },
  }, res)
  assert.equal(res.statusCode, 400)
  assert.deepEqual(res.body, { error: { code: 'INVALID_AUTH_REQUEST', message: 'unsupported field' } })
})

test('auth controller returns a conflict response for an existing registration email', async () => {
  const controller = createAuthController({
    async register() {
      const error = new Error('An account with this email already exists.')
      error.code = 'EMAIL_ALREADY_EXISTS'
      throw error
    },
  }, { emailService: { isConfigured: () => true } })
  const res = response()
  await controller.register({
    body: { email: 'person@example.com', password: 'valid-test-password', name: 'Person' },
  }, res)
  assert.equal(res.statusCode, 409)
  assert.deepEqual(res.body, {
    error: {
      code: 'EMAIL_ALREADY_EXISTS',
      message: 'An account with this email already exists.',
    },
  })
})

test('auth controller does not report an internal registration error as invalid input', async () => {
  const controller = createAuthController({
    async register() {
      throw new Error('mongodb://secret.example.invalid/?password=do-not-leak')
    },
  }, { emailService: { isConfigured: () => true } })
  const res = response()
  await controller.register({
    body: { email: 'person@example.com', password: 'valid-test-password', name: 'Person' },
  }, res)
  assert.equal(res.statusCode, 500)
  assert.deepEqual(res.body, {
    error: {
      code: 'REGISTRATION_FAILED',
      message: 'Registration could not be completed.',
    },
  })
})

test('registration sends a verification email without creating a session', async () => {
  const sent = []
  const controller = createAuthController({
    async register() {
      return { id: 'customer-id', email: 'person@example.com', emailVerified: false }
    },
    async createEmailVerificationToken(id) {
      assert.equal(id, 'customer-id')
      return 'a'.repeat(64)
    },
    async login() {
      throw new Error('registration must not log the customer in')
    },
  }, {
    emailService: {
      isConfigured: () => true,
      async sendVerificationEmail(to, token) {
        sent.push({ to, token })
      },
    },
  })
  const res = response()
  await controller.register({
    body: { email: 'person@example.com', password: 'valid-test-password', name: 'Person' },
  }, res)
  assert.equal(res.statusCode, 201)
  assert.deepEqual(res.body, {
    user: { id: 'customer-id', email: 'person@example.com', emailVerified: false },
    verificationRequired: true,
  })
  assert.deepEqual(sent, [{ to: 'person@example.com', token: 'a'.repeat(64) }])
})

test('registration fails before creating an account when SMTP is unavailable', async () => {
  const controller = createAuthController({
    async register() {
      assert.fail('registration must not create an unverified account without email delivery')
    },
  }, { emailService: { isConfigured: () => false } })
  const res = response()

  await controller.register({
    body: { email: 'person@example.com', password: 'valid-test-password', name: 'Person' },
  }, res)
  assert.equal(res.statusCode, 503)
  assert.equal(res.body.error.code, 'EMAIL_DELIVERY_UNAVAILABLE')
})

test('verification controller consumes the submitted token', async () => {
  let usedToken
  const controller = createAuthController({
    async verifyEmail(token) {
      usedToken = token
    },
  })
  const res = response()
  await controller.verifyEmail({ body: { token: 'verification-token' } }, res)
  assert.equal(usedToken, 'verification-token')
  assert.deepEqual(res.body, { verified: true })
})

test('verification resend returns the same response for unknown addresses', async () => {
  const controller = createAuthController({
    async createEmailVerificationForEmail() { return null },
  }, {
    emailService: {
      isConfigured: () => true,
      async sendVerificationEmail() {
        assert.fail('no email should be sent for an unknown account')
      },
    },
  })
  const res = response()
  await controller.resendVerification({ body: { email: 'unknown@example.com' } }, res)
  assert.equal(res.statusCode, 202)
  assert.deepEqual(res.body, {
    message: 'If an account exists and needs verification, a link has been sent.',
  })
})

test('login returns a verification-required response without issuing cookies', async () => {
  const controller = createAuthController({
    async login() {
      const error = new Error('Email is not verified.')
      error.code = 'EMAIL_NOT_VERIFIED'
      throw error
    },
  })
  const res = response()
  await controller.login({ body: {} }, res)
  assert.equal(res.statusCode, 403)
  assert.deepEqual(res.body, {
    error: {
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Verify your email address before signing in.',
    },
  })
})

