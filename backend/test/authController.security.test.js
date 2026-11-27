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
  })
  const res = response()
  await controller.register({ body: {} }, res)
  assert.equal(res.statusCode, 400)
  assert.deepEqual(res.body, { error: { code: 'INVALID_AUTH_REQUEST', message: 'unsupported field' } })
})

