import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { MongoClient } from 'mongodb'
import { healthCheck } from '../src/controllers/healthController.js'
import healthRoutes from '../src/routes/healthRoutes.js'
import { closeDatabase, getDatabase, isDatabaseConnected } from '../src/config/db.js'
import { startSandboxApi } from '../scripts/start-catalog-emulator-api.js'

const mongoEnvKeys = [
  'MONGODB_URI',
  'MONGODB_DATABASE',
  'MONGODB_URI_TEST',
  'MONGODB_DATABASE_TEST',
  'MONGODB_TEST_EXPECTED_HOST',
]
const launcherEnvKeys = [
  ...mongoEnvKeys,
  'NODE_ENV',
  'FIREBASE_PROJECT_ID',
  'FIREBASE_EMULATOR_ENABLED',
  'FIREBASE_AUTH_EMULATOR_HOST',
  'FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS',
  'CORS_ORIGIN',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
]

function configureSandboxEnv() {
  const previous = new Map(launcherEnvKeys.map((key) => [key, process.env[key]]))
  Object.assign(process.env, {
    MONGODB_URI: 'mongodb://regular_user:regular-password@regular.example.invalid/jojohub_dev',
    MONGODB_DATABASE: 'jojohub_dev',
    MONGODB_URI_TEST: process.env.MONGODB_URI_TEST ?? 'mongodb://jojohub_test_user:test@fake.example.invalid/jojohub_test',
    MONGODB_DATABASE_TEST: 'jojohub_test',
    MONGODB_TEST_EXPECTED_HOST: process.env.MONGODB_TEST_EXPECTED_HOST ?? 'fake.example.invalid',
    NODE_ENV: 'test',
  })
  return () => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
}

function fakeAuthStatus() {
  return {
    authInfo: {
      authenticatedUsers: [{ user: 'jojohub_test_user', db: 'admin' }],
      authenticatedUserRoles: [{ role: 'readWrite', db: 'jojohub_test' }],
      authenticatedUserPrivileges: [{
        resource: { db: 'jojohub_test', collection: '' },
        actions: ['find', 'insert', 'update', 'remove'],
      }],
    },
  }
}

function makeRouteLoader(receivedDatabases) {
  return async () => [
    {
      createCatalogRoutes(db) {
        receivedDatabases.push(db)
        return express.Router()
      },
    },
    {
      createAdminCatalogRoutes(db) {
        receivedDatabases.push(db)
        return express.Router()
      },
    },
    {
      createCustomerProfileRoutes(db) {
        receivedDatabases.push(db)
        return express.Router()
      },
    },
    {
      notFoundHandler(req, res) { res.status(404).end() },
      errorHandler(error, req, res, next) { next(error) },
    },
  ]
}

test('sandbox startup shares the validated test database with health and catalogue routes', async (t) => {
  const restoreEnv = configureSandboxEnv()
  t.after(restoreEnv)

  const database = {
    databaseName: 'jojohub_test',
    async command(command) {
      if (command.connectionStatus) return fakeAuthStatus()
      return { ok: 1 }
    },
  }
  const databaseNames = []
  const connectionUris = []
  const closedClients = []
  t.mock.method(MongoClient.prototype, 'connect', async function () {
    connectionUris.push(this.s.url)
    return this
  })
  t.mock.method(MongoClient.prototype, 'db', function (name) {
    databaseNames.push(name)
    return database
  })
  t.mock.method(MongoClient.prototype, 'close', async function () {
    closedClients.push(this)
  })

  const app = express()
  app.use('/api', healthRoutes)
  const routedDatabases = []
  let observedConfig
  const waitForShutdown = async (server) => {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`)
    assert.equal(response.status, 200)
    assert.equal((await response.json()).database, 'connected')
  }

  await startSandboxApi({
    database: {
      async connectTestDatabase(config) {
        observedConfig = config
        return (await import('../src/config/db.js')).connectTestDatabase(config)
      },
      getDatabase,
      closeDatabase,
    },
    loadBackend: async () => ({ app }),
    loadCatalogRoutes: makeRouteLoader(routedDatabases),
    verifyAuthEmulator: async (projectId, host) => {
      assert.equal(projectId, 'demo-jojo-hub-catalog-rules')
      assert.equal(host, '127.0.0.1:9099')
    },
    port: 0,
    waitForShutdown,
  })

  assert.deepEqual(Object.keys(observedConfig).sort(), [
    'MONGODB_DATABASE_TEST',
    'MONGODB_URI_TEST',
  ])
  assert.equal(observedConfig.MONGODB_URI_TEST, process.env.MONGODB_URI_TEST)
  assert.equal(observedConfig.MONGODB_DATABASE_TEST, 'jojohub_test')
  assert.deepEqual(databaseNames, ['jojohub_test'])
  assert.deepEqual(connectionUris, [process.env.MONGODB_URI_TEST])
  assert.equal(routedDatabases.length, 3)
  assert.ok(routedDatabases.every((routedDb) => routedDb === database))
  assert.equal(closedClients.length, 1)
  assert.equal(isDatabaseConnected(), false)
})

test('sandbox rejects the regular MongoDB URI before connecting or listening', async (t) => {
  const restoreEnv = configureSandboxEnv()
  t.after(restoreEnv)
  process.env.MONGODB_URI_TEST = process.env.MONGODB_URI

  let connectionAttempts = 0
  let listenAttempts = 0
  await assert.rejects(startSandboxApi({
    database: {
      async connectTestDatabase() { connectionAttempts += 1 },
      getDatabase() { throw new Error('unexpected database access') },
      async closeDatabase() {},
    },
    loadBackend: async () => ({
      app: { use() {}, listen() { listenAttempts += 1 } },
    }),
    verifyAuthEmulator: async () => {},
  }), /must be jojohub_test|must not reuse/)

  assert.equal(connectionAttempts, 0)
  assert.equal(listenAttempts, 0)
})

test('sandbox initialization failure prevents listening and closes the shared client', async (t) => {
  const restoreEnv = configureSandboxEnv()
  t.after(restoreEnv)

  let clientClosed = false
  let listenAttempts = 0
  t.mock.method(MongoClient.prototype, 'connect', async function () {
    throw new Error('mocked connection failure')
  })
  t.mock.method(MongoClient.prototype, 'close', async function () {
    clientClosed = true
  })

  await assert.rejects(startSandboxApi({
    loadBackend: async () => ({
      app: { use() {}, listen() { listenAttempts += 1 } },
    }),
    verifyAuthEmulator: async () => {},
  }), /mocked connection failure/)

  assert.equal(listenAttempts, 0)
  assert.equal(clientClosed, true)
  assert.equal(isDatabaseConnected(), false)
  await closeDatabase()
})

test('sandbox privilege-check failure closes the connected shared client and remains idempotent', async (t) => {
  const restoreEnv = configureSandboxEnv()
  t.after(restoreEnv)

  let clientClosed = 0
  let listenAttempts = 0
  const database = {
    databaseName: 'jojohub_test',
    async command(command) {
      if (command.connectionStatus) {
        return {
          authInfo: {
            authenticatedUsers: [{ user: 'jojohub_test_user', db: 'admin' }],
            authenticatedUserRoles: [{ role: 'readWrite', db: 'admin' }],
            authenticatedUserPrivileges: [{
              resource: { db: 'jojohub_test', collection: '' },
              actions: ['find', 'insert', 'update', 'remove'],
            }],
          },
        }
      }
      return { ok: 1 }
    },
  }
  t.mock.method(MongoClient.prototype, 'connect', async function () {
    return this
  })
  t.mock.method(MongoClient.prototype, 'db', function () {
    return database
  })
  t.mock.method(MongoClient.prototype, 'close', async function () {
    clientClosed += 1
  })

  await assert.rejects(startSandboxApi({
    loadBackend: async () => ({
      app: { use() {}, listen() { listenAttempts += 1 } },
    }),
    verifyAuthEmulator: async () => {},
  }), /privileges are not restricted/)

  assert.equal(listenAttempts, 0)
  assert.equal(clientClosed, 1)
  assert.equal(isDatabaseConnected(), false)

  const response = {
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
  await healthCheck({}, response)
  assert.equal(response.statusCode, 503)
  assert.equal(response.body.database, 'disconnected')

  await closeDatabase()
  assert.equal(clientClosed, 1)
})
