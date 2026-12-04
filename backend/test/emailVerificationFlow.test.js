import test from 'node:test'
import assert from 'node:assert/strict'
import { createAuthController } from '../src/controllers/authController.js'
import { EmailDeliveryFailedError, EmailService } from '../src/services/emailService.js'

function response() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) { this.statusCode = code; return this },
    json(value) { this.body = value; return this },
  }
}

function makeAuthService(overrides = {}) {
  return {
    async register(input) {
      return {
        id: 'customer-id',
        email: input.email,
        emailVerified: false,
        ...overrides.registerResult,
      }
    },
    async createEmailVerificationToken(id) {
      assert.equal(id, 'customer-id')
      return 'a'.repeat(64)
    },
    async createEmailVerificationForEmail() { return null },
    async verifyEmail() {},
    ...overrides.authService,
  }
}

test('registration sends verification email and returns 201 when SMTP works', async () => {
  const sent = []
  const controller = createAuthController(
    makeAuthService(),
    {
      emailService: {
        isConfigured: () => true,
        async sendVerificationEmail(to, token) {
          sent.push({ to, token })
        },
      },
    },
  )
  const res = response()
  await controller.register({
    body: { email: 'person@example.com', password: 'StrongPass1!', name: 'Person' },
  }, res)
  assert.equal(res.statusCode, 201)
  assert.equal(res.body.verificationRequired, true)
  assert.deepEqual(sent, [{ to: 'person@example.com', token: 'a'.repeat(64) }])
})

test('registration creates account but returns 503 when SMTP delivery fails', async () => {
  const controller = createAuthController(
    makeAuthService(),
    {
      emailService: {
        isConfigured: () => true,
        async sendVerificationEmail() {
          throw new EmailDeliveryFailedError(new Error('SMTP connection timed out'))
        },
      },
    },
  )
  const res = response()
  await controller.register({
    body: { email: 'person@example.com', password: 'StrongPass1!', name: 'Person' },
  }, res)
  assert.equal(res.statusCode, 503)
  assert.equal(res.body.error.code, 'VERIFICATION_EMAIL_SEND_FAILED')
})

test('registration returns 503 before creating account when email service not configured', async () => {
  let registerCalled = false
  const controller = createAuthController(
    {
      ...makeAuthService(),
      async register() { registerCalled = true },
    },
    { emailService: { isConfigured: () => false } },
  )
  const res = response()
  await controller.register({
    body: { email: 'person@example.com', password: 'StrongPass1!', name: 'Person' },
  }, res)
  assert.equal(res.statusCode, 503)
  assert.equal(res.body.error.code, 'EMAIL_DELIVERY_UNAVAILABLE')
  assert.equal(registerCalled, false)
})

test('EmailService dev mode sends verification email without SMTP', async () => {
  const service = new EmailService({
    NODE_ENV: 'development',
    EMAIL_HOST: '',
    EMAIL_PORT: 587,
    EMAIL_USER: '',
    EMAIL_PASS: '',
    FRONTEND_BASE_URL: 'http://localhost:5173',
  })
  assert.equal(service.isConfigured(), true)
  assert.equal(service.devMode, true)
  const result = await service.sendVerificationEmail('person@example.com', 'a'.repeat(64))
  assert.equal(result.accepted[0], 'person@example.com')
})

test('EmailService production mode is not configured without SMTP', async () => {
  const service = new EmailService({
    NODE_ENV: 'production',
    EMAIL_HOST: '',
    EMAIL_PORT: 587,
    EMAIL_USER: '',
    EMAIL_PASS: '',
    FRONTEND_BASE_URL: 'https://store.example.com',
  })
  assert.equal(service.isConfigured(), false)
  assert.equal(service.devMode, false)
})

test('SMTP ETIMEDOUT triggers retry then fails', async () => {
  let attempts = 0
  const service = new EmailService({
    NODE_ENV: 'production',
    EMAIL_HOST: 'smtp.example.com',
    EMAIL_PORT: 587,
    EMAIL_USER: 'noreply@example.com',
    EMAIL_PASS: 'password',
    FRONTEND_BASE_URL: 'https://store.example.com',
  }, {
    createTransport: () => ({
      async sendMail() {
        attempts++
        const error = new Error('Connection timed out')
        error.code = 'ETIMEDOUT'
        throw error
      },
    }),
  })
  const start = Date.now()
  await assert.rejects(
    () => service.sendVerificationEmail('person@example.com', 'a'.repeat(64)),
    (error) => error.name === 'EmailDeliveryFailedError'
  )
  const elapsed = Date.now() - start
  assert.equal(attempts, 4, `expected 4 attempts (1 + 3 retries), got ${attempts}`)
  assert.ok(elapsed >= 1400, `expected >=1400ms for backoff delays, got ${elapsed}ms`)
})

test('SMTP transient error succeeds on retry', async () => {
  let attempts = 0
  const service = new EmailService({
    NODE_ENV: 'production',
    EMAIL_HOST: 'smtp.example.com',
    EMAIL_PORT: 587,
    EMAIL_USER: 'noreply@example.com',
    EMAIL_PASS: 'password',
    FRONTEND_BASE_URL: 'https://store.example.com',
  }, {
    createTransport: () => ({
      async sendMail() {
        attempts++
        if (attempts < 3) {
          const error = new Error('Connection timed out')
          error.code = 'ETIMEDOUT'
          throw error
        }
        return { accepted: ['person@example.com'], rejected: [] }
      },
    }),
  })
  const result = await service.sendVerificationEmail('person@example.com', 'a'.repeat(64))
  assert.equal(attempts, 3)
  assert.equal(result.accepted[0], 'person@example.com')
})

test('non-transient SMTP error fails immediately without retry', async () => {
  let attempts = 0
  const service = new EmailService({
    NODE_ENV: 'production',
    EMAIL_HOST: 'smtp.example.com',
    EMAIL_PORT: 587,
    EMAIL_USER: 'noreply@example.com',
    EMAIL_PASS: 'password',
    FRONTEND_BASE_URL: 'https://store.example.com',
  }, {
    createTransport: () => ({
      async sendMail() {
        attempts++
        const error = new Error('Authentication failed')
        error.code = 'EAUTH'
        throw error
      },
    }),
  })
  await assert.rejects(
    () => service.sendVerificationEmail('person@example.com', 'a'.repeat(64)),
    (error) => error.name === 'EmailDeliveryFailedError'
  )
  assert.equal(attempts, 1, `expected 1 attempt (no retry for auth error), got ${attempts}`)
})

test('Resend is used as backup when SMTP fails after all retries', async () => {
  let smtpAttempts = 0
  let resendCalled = false
  let resendMessage
  const service = new EmailService({
    NODE_ENV: 'production',
    EMAIL_HOST: 'smtp.example.com',
    EMAIL_PORT: 587,
    EMAIL_USER: 'noreply@example.com',
    EMAIL_PASS: 'password',
    RESEND_API_KEY: 're_test_key',
    FRONTEND_BASE_URL: 'https://store.example.com',
  }, {
    createTransport: () => ({
      async sendMail() {
        smtpAttempts++
        const error = new Error('Connection timed out')
        error.code = 'ETIMEDOUT'
        throw error
      },
    }),
  })
  // Mock the Resend client
  service.resendClient = {
    emails: {
      async send(message) {
        resendCalled = true
        resendMessage = message
        return { data: { id: 'resend_email_123' }, error: null }
      },
    },
  }

  const result = await service.sendVerificationEmail('person@example.com', 'a'.repeat(64))
  assert.equal(smtpAttempts, 4, `expected 4 SMTP attempts (1 + 3 retries), got ${smtpAttempts}`)
  assert.equal(resendCalled, true, 'Resend should be called as backup')
  assert.equal(resendMessage.to, 'person@example.com')
  assert.equal(result.messageId, 'resend_email_123')
})

test('Resend sends email when SMTP is not configured but Resend is available', async () => {
  let resendCalled = false
  const service = new EmailService({
    NODE_ENV: 'production',
    EMAIL_HOST: '',
    EMAIL_PORT: 587,
    EMAIL_USER: '',
    EMAIL_PASS: '',
    RESEND_API_KEY: 're_test_key',
    FRONTEND_BASE_URL: 'https://store.example.com',
  })
  service.resendClient = {
    emails: {
      async send(message) {
        resendCalled = true
        return { data: { id: 'resend_email_456' }, error: null }
      },
    },
  }

  assert.equal(service.isConfigured(), true)
  assert.equal(service.devMode, false)
  const result = await service.sendVerificationEmail('person@example.com', 'a'.repeat(64))
  assert.equal(resendCalled, true)
  assert.equal(result.messageId, 'resend_email_456')
})

test('Resend error propagates when both SMTP and Resend fail', async () => {
  let smtpAttempts = 0
  const service = new EmailService({
    NODE_ENV: 'production',
    EMAIL_HOST: 'smtp.example.com',
    EMAIL_PORT: 587,
    EMAIL_USER: 'noreply@example.com',
    EMAIL_PASS: 'password',
    RESEND_API_KEY: 're_test_key',
    FRONTEND_BASE_URL: 'https://store.example.com',
  }, {
    createTransport: () => ({
      async sendMail() {
        smtpAttempts++
        const error = new Error('Connection timed out')
        error.code = 'ETIMEDOUT'
        throw error
      },
    }),
  })
  service.resendClient = {
    emails: {
      async send() {
        return { data: null, error: new Error('Resend API error') }
      },
    },
  }

  await assert.rejects(
    () => service.sendVerificationEmail('person@example.com', 'a'.repeat(64)),
    (error) => error.name === 'EmailDeliveryFailedError'
  )
  assert.equal(smtpAttempts, 4)
})

test('Dev mode with Resend configured uses Resend instead of console logging', async () => {
  let resendCalled = false
  const service = new EmailService({
    NODE_ENV: 'development',
    EMAIL_HOST: '',
    EMAIL_PORT: 587,
    EMAIL_USER: '',
    EMAIL_PASS: '',
    RESEND_API_KEY: 're_test_key',
    FRONTEND_BASE_URL: 'http://localhost:5173',
  })
  service.resendClient = {
    emails: {
      async send(message) {
        resendCalled = true
        return { data: { id: 'resend_email_dev' }, error: null }
      },
    },
  }

  assert.equal(service.isConfigured(), true)
  assert.equal(service.devMode, true)
  const result = await service.sendVerificationEmail('person@example.com', 'a'.repeat(64))
  assert.equal(resendCalled, true)
  assert.equal(result.messageId, 'resend_email_dev')
})

test('Resend delivery error includes message details', async () => {
  const service = new EmailService({
    NODE_ENV: 'production',
    EMAIL_HOST: '',
    EMAIL_PORT: 587,
    EMAIL_USER: '',
    EMAIL_PASS: '',
    RESEND_API_KEY: 're_test_key',
    FRONTEND_BASE_URL: 'https://store.example.com',
  })
  service.resendClient = {
    emails: {
      async send() {
        return { data: null, error: new Error('Invalid API key') }
      },
    },
  }

  await assert.rejects(
    () => service.sendVerificationEmail('person@example.com', 'a'.repeat(64)),
    (error) => error.message === 'Invalid API key'
  )
})
