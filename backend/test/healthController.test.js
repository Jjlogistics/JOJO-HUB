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
  let pingCalled = false
  const controller = createHealthController({
    isDatabaseConnected: () => {
      throw new Error('liveness must not check the database flag')
    },
    pingDatabase: async () => {
      pingCalled = true
    },
    now: () => new Date('2026-11-21T00:00:00.000Z'),
  })
  const response = mockResponse()
  await controller.livenessCheck({}, response)
  assert.equal(response.statusCode, 200)
  assert.equal(response.body.status, 'ok')
  assert.equal(pingCalled, false)
})

test('readiness reports 503 disconnected when the database was never connected', async () => {
  let pingCalled = false
  const controller = createHealthController({
    isDatabaseConnected: () => false,
    pingDatabase: async () => {
      pingCalled = true
    },
  })
  const response = mockResponse()
  await controller.healthCheck({}, response)
  assert.equal(response.statusCode, 503)
  assert.equal(response.body.status, 'degraded')
  assert.equal(response.body.database, 'disconnected')
  assert.equal(pingCalled, false)
})

test('readiness returns 200 connected when an active ping succeeds', async () => {
  const controller = createHealthController({
    isDatabaseConnected: () => true,
    pingDatabase: async () => true,
  })
  const response = mockResponse()
  await controller.healthCheck({}, response)
  assert.equal(response.statusCode, 200)
  assert.equal(response.body.status, 'ok')
  assert.equal(response.body.database, 'connected')
})

test('readiness reports 503 unreachable when an active ping rejects after startup', async () => {
  const controller = createHealthController({
    isDatabaseConnected: () => true,
    pingDatabase: async () => {
      throw new Error('connection lost')
    },
  })
  const response = mockResponse()
  await controller.healthCheck({}, response)
  assert.equal(response.statusCode, 503)
  assert.equal(response.body.status, 'degraded')
  assert.equal(response.body.database, 'unreachable')
})

test('readiness reports 503 unreachable when an active ping hangs past the probe timeout', async () => {
  const controller = createHealthController({
    isDatabaseConnected: () => true,
    pingDatabase: () => new Promise(() => {}),
    probeTimeoutMs: 10,
  })
  const response = mockResponse()
  await controller.healthCheck({}, response)
  assert.equal(response.statusCode, 503)
  assert.equal(response.body.database, 'unreachable')
})