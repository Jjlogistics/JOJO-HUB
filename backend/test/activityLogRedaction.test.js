import test from 'node:test'
import assert from 'node:assert/strict'
import { createActivityLogMiddleware } from '../src/middleware/activityLogMiddleware.js'

function mockResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }
}

test('activity log middleware redacts sensitive body fields', async () => {
  let capturedLog = null
  const logs = {
    log(entry) {
      capturedLog = entry
      return Promise.resolve()
    },
  }
  const middleware = createActivityLogMiddleware(logs)

  const req = {
    admin: { id: 'admin1', email: 'a@b.c' },
    method: 'PATCH',
    path: '/api/admin/orders/123',
    params: { id: '123' },
    body: {
      status: 'cancelled',
      notes: 'customer request',
      password: 'secret123',
      token: 'jwt-token-value',
      nested: { apiKey: 'sk_live_xyz', safe: 'visible' },
    },
    ip: '127.0.0.1',
    get: () => 'test-agent',
  }
  const res = mockResponse()

  middleware(req, res, () => {})
  res.json({ ok: true })
  await new Promise((r) => setTimeout(r, 10))

  assert.ok(capturedLog, 'log entry should have been captured')
  assert.equal(capturedLog.details.body.status, 'cancelled')
  assert.equal(capturedLog.details.body.notes, 'customer request')
  assert.equal(capturedLog.details.body.password, '[REDACTED]')
  assert.equal(capturedLog.details.body.token, '[REDACTED]')
  assert.equal(capturedLog.details.body.nested.apiKey, '[REDACTED]')
  assert.equal(capturedLog.details.body.nested.safe, 'visible')
})

test('activity log middleware does not log GET requests', async () => {
  let logCalled = false
  const logs = {
    log() {
      logCalled = true
      return Promise.resolve()
    },
  }
  const middleware = createActivityLogMiddleware(logs)

  const req = {
    admin: { id: 'admin1', email: 'a@b.c' },
    method: 'GET',
    path: '/api/admin/orders',
    params: {},
    body: {},
    ip: '127.0.0.1',
    get: () => 'test-agent',
  }
  const res = mockResponse()

  middleware(req, res, () => {})
  res.json({ data: [] })
  await new Promise((r) => setTimeout(r, 10))

  assert.equal(logCalled, false, 'GET requests should not be logged')
})