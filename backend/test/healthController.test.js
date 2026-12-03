import test from 'node:test'
import assert from 'node:assert/strict'
import { createHealthController } from '../src/controllers/healthController.js'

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

test('liveness returns 200 without touching the database', async () => {
  let probeCalled = false
  const controller = createHealthController({
    isDatabaseConnected: () => {
      throw new Error('liveness must not check the database flag')
    },
    checkDatabaseAccess: async () => {
      probeCalled = true
    },
    now: () => new Date('2026-11-21T00:00:00.000Z'),
  })
  const response = mockResponse()
  await controller.livenessCheck({}, response)
  assert.equal(response.statusCode, 200)
  assert.equal(response.body.status, 'ok')
  assert.equal(probeCalled, false)
})

test('readiness reports 503 disconnected when the database was never connected', async () => {
  let probeCalled = false
  const controller = createHealthController({
    isDatabaseConnected: () => false,
    checkDatabaseAccess: async () => {
      probeCalled = true
    },
  })
  const response = mockResponse()
  await controller.healthCheck({}, response)
  assert.equal(response.statusCode, 503)
  assert.equal(response.body.status, 'degraded')
  assert.equal(response.body.database, 'disconnected')
  assert.equal(probeCalled, false)
})

test('readiness returns 200 connected when database access checks succeed', async () => {
  const controller = createHealthController({
    isDatabaseConnected: () => true,
    checkDatabaseAccess: async () => true,
  })
  const response = mockResponse()
  await controller.healthCheck({}, response)
  assert.equal(response.statusCode, 200)
  assert.equal(response.body.status, 'ok')
  assert.equal(response.body.database, 'connected')
})

test('readiness reports 503 unavailable when database access checks fail after startup', async () => {
  const controller = createHealthController({
    isDatabaseConnected: () => true,
    checkDatabaseAccess: async () => {
      throw Object.assign(new Error('read permission denied'), { code: 8000 })
    },
  })
  const response = mockResponse()
  await controller.healthCheck({}, response)
  assert.equal(response.statusCode, 503)
  assert.equal(response.body.status, 'degraded')
  assert.equal(response.body.database, 'unavailable')
})

test('readiness reports 503 unavailable when an access check hangs past the probe timeout', async () => {
  const controller = createHealthController({
    isDatabaseConnected: () => true,
    checkDatabaseAccess: () => new Promise(() => {}),
    probeTimeoutMs: 10,
  })
  const response = mockResponse()
  await controller.healthCheck({}, response)
  assert.equal(response.statusCode, 503)
  assert.equal(response.body.database, 'unavailable')
})