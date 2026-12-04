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

test('registration does not report success until email delivery completes', async () => {
  let releaseDelivery
  let signalSendStarted
  const deliveryStarted = new Promise((resolve) => { signalSendStarted = resolve })
  const delivery = new Promise((resolve) => { releaseDelivery = resolve })
  const controller = createAuthController({
    async register() {
      return { id: 'customer-id', email: 'person@example.com', emailVerified: false }
    },
    async createEmailVerificationToken() {
      return 'a'.repeat(64)
    },
  }, {
    emailService: {
      isConfigured: () => true,
      async sendVerificationEmail() {
        signalSendStarted()
        return delivery
      },
    },
  })

  const registration = controller.register({
    body: { email: 'person@example.com', password: 'valid-test-password', name: 'Person' },
  }, response())
  await deliveryStarted
  let registrationCompleted = false
  registration.then(() => { registrationCompleted = true })
  await Promise.resolve()
  assert.equal(registrationCompleted, false)

  releaseDelivery()
  await registration
  assert.equal(registrationCompleted, true)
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

test('registration reports a safe delivery failure after account creation', async () => {
  const originalError = console.error
  let logEntry
  console.error = (...args) => { logEntry = args }
  const controller = createAuthController({
    async register() {
      return { id: 'customer-id', email: 'person@example.com', emailVerified: false }
    },
    async createEmailVerificationToken() {
      return 'a'.repeat(64)
    },
  }, {
    emailService: {
      isConfigured: () => true,
      async sendVerificationEmail() {
        const cause = Object.assign(new Error('private SMTP response and password data'), {
          code: 'EAUTH',
          responseCode: 535,
          command: 'AUTH PLAIN',
        })
        const error = new Error('private SMTP details', { cause })
        error.code = 'EMAIL_DELIVERY_FAILED'
        throw error
      },
    },
  })
  const res = response()
  try {
    await controller.register({
      body: { email: 'person@example.com', password: 'valid-test-password', name: 'Person' },
    }, res)
  } finally {
    console.error = originalError
  }
  assert.equal(res.statusCode, 503)
  assert.deepEqual(res.body, {
    error: {
      code: 'VERIFICATION_EMAIL_SEND_FAILED',
      message: 'Your account was created, but the verification email could not be sent. Please request another email.',
    },
  })
  assert.equal(logEntry[0], 'Verification email delivery failed after account creation')
  assert.equal(logEntry[1].causeCode, 'EAUTH')
  assert.equal(logEntry[1].smtpResponseCode, 535)
  assert.equal(logEntry[1].smtpCommand, 'AUTH PLAIN')
  assert.equal(JSON.stringify(logEntry).includes('private'), false)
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
    message: 'If an unverified account exists, we will attempt to send a verification link. If it does not arrive, try again later or contact support.',
  })
})

test('verification resend does not claim delivery when SMTP rejects the message', async () => {
  const originalError = console.error
  console.error = () => {}
  try {
    const controller = createAuthController({
      async createEmailVerificationForEmail() {
        return { email: 'person@example.com', token: 'a'.repeat(64) }
      },
    }, {
      emailService: {
        isConfigured: () => true,
        async sendVerificationEmail() {
          const error = new Error('private SMTP details')
          error.code = 'EMAIL_DELIVERY_FAILED'
          throw error
        },
      },
    })
    const res = response()
    await controller.resendVerification({ body: { email: 'person@example.com' } }, res)
    assert.equal(res.statusCode, 202)
    assert.deepEqual(res.body, {
      message: 'If an unverified account exists, we will attempt to send a verification link. If it does not arrive, try again later or contact support.',
    })
  } finally {
    console.error = originalError
  }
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

