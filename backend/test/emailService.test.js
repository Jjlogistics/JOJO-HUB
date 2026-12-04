import test from 'node:test'
import assert from 'node:assert/strict'
import {
  EmailDeliveryFailedError,
  EmailDeliveryUnavailableError,
  EmailService,
} from '../src/services/emailService.js'

function configuredEnv(overrides = {}) {
  return {
    NODE_ENV: 'test',
    EMAIL_HOST: 'smtp.example.test',
    EMAIL_PORT: 587,
    EMAIL_USER: 'noreply@example.test',
    EMAIL_PASS: 'test-password',
    FRONTEND_BASE_URL: 'https://store.example.test',
    ...overrides,
  }
}

test('verification email uses backend SMTP settings and a frontend verification link', async () => {
  let transportOptions
  let sentMessage
  const service = new EmailService(configuredEnv(), {
    createTransport(options) {
      transportOptions = options
      return {
        async sendMail(message) {
          sentMessage = message
          return { accepted: ['person@example.test'], rejected: [] }
        },
      }
    },
  })

  assert.equal(service.isConfigured(), true)
  await service.sendVerificationEmail('person@example.test', 'a'.repeat(64))
  assert.deepEqual(transportOptions, {
    host: 'smtp.example.test',
    port: 587,
    secure: false,
    requireTLS: true,
    auth: { user: 'noreply@example.test', pass: 'test-password' },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  })
  assert.equal(sentMessage.to, 'person@example.test')
  assert.equal(sentMessage.from, 'noreply@example.test')
  assert.match(sentMessage.text, /https:\/\/store\.example\.test\/verify-email\?token=a{64}/)
  assert.match(sentMessage.html, /Verify email address/)
})

test('verification email service fails closed when SMTP is not configured', async () => {
  const service = new EmailService(configuredEnv({ EMAIL_HOST: '', EMAIL_USER: '', EMAIL_PASS: '' }))
  assert.equal(service.isConfigured(), false)
  await assert.rejects(
    () => service.sendVerificationEmail('person@example.test', 'a'.repeat(64)),
    EmailDeliveryUnavailableError,
  )
})

test('SMTP delivery failures use a safe service error', async () => {
  const service = new EmailService(configuredEnv(), {
    createTransport: () => ({
      async sendMail() {
        throw new Error('private SMTP details')
      },
    }),
  })
  await assert.rejects(
    () => service.sendVerificationEmail('person@example.test', 'a'.repeat(64)),
    (error) => error instanceof EmailDeliveryFailedError &&
      error.message === 'Email verification could not be sent.' &&
      !error.message.includes('private SMTP details'),
  )
})

test('verification service uses CLIENT_URL and implicit TLS on port 465', async () => {
  let transportOptions
  let sentMessage
  const service = new EmailService(configuredEnv({
    EMAIL_PORT: 465,
    CLIENT_URL: 'https://client.example.test',
    FRONTEND_BASE_URL: undefined,
  }), {
    createTransport(options) {
      transportOptions = options
      return {
        async sendMail(message) {
          sentMessage = message
          return { accepted: ['person@example.test'], rejected: [] }
        },
      }
    },
  })

  await service.sendVerificationEmail('person@example.test', 'b'.repeat(64))
  assert.equal(transportOptions.secure, true)
  assert.equal(transportOptions.requireTLS, false)
  assert.match(sentMessage.text, /https:\/\/client\.example\.test\/verify-email\?token=b{64}/)
})

test('alternate SMTP submission ports require STARTTLS', async () => {
  let transportOptions
  const service = new EmailService(configuredEnv({ EMAIL_PORT: 2525 }), {
    createTransport(options) {
      transportOptions = options
      return {
        async sendMail() {
          return { accepted: ['person@example.test'], rejected: [] }
        },
      }
    },
  })

  await service.sendVerificationEmail('person@example.test', 'e'.repeat(64))
  assert.equal(transportOptions.secure, false)
  assert.equal(transportOptions.requireTLS, true)
})

test('verification email fails when SMTP does not accept the requested recipient', async () => {
  const service = new EmailService(configuredEnv(), {
    createTransport: () => ({
      async sendMail() {
        return { accepted: [], rejected: ['person@example.test'] }
      },
    }),
  })

  await assert.rejects(
    () => service.sendVerificationEmail('person@example.test', 'c'.repeat(64)),
    (error) => error instanceof EmailDeliveryFailedError &&
      error.cause?.code === 'SMTP_RECIPIENT_REJECTED',
  )
})

test('verification email fails closed if transport omits recipient acceptance details', async () => {
  const service = new EmailService(configuredEnv(), {
    createTransport: () => ({
      async sendMail() {
        return { messageId: '<message@example.test>' }
      },
    }),
  })

  await assert.rejects(
    () => service.sendVerificationEmail('person@example.test', 'd'.repeat(64)),
    (error) => error instanceof EmailDeliveryFailedError &&
      error.cause?.code === 'SMTP_RECIPIENT_REJECTED',
  )
})
