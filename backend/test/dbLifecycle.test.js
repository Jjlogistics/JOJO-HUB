import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

// db.js keeps module-level singleton state (client/db/connectionStartedAt), so
// each scenario runs in an isolated child process with a mocked MongoDB driver
// injected via a loader. This verifies the connection lifecycle without a real
// database and locks in the fix for the duplicate closeDatabase() defect.

function runIsolated(script) {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: new URL('..', import.meta.url),
    encoding: 'utf8',
    env: {
      ...process.env,
      NODE_ENV: 'test',
      JWT_SECRET: 'test-access-secret-0123456789abcdef',
      JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdef',
    },
  })
  assert.equal(result.status, 0, result.stderr || result.stdout)
  return result.stdout
}

test('closeDatabase closes the client exactly once and resets state', () => {
  const out = runIsolated(`
    import assert from 'node:assert/strict'
    let closeCount = 0
    let connectCount = 0
    class MockMongoClient {
      constructor(uri) { this.uri = uri }
      async connect() { connectCount += 1; return this }
      db(name) {
        return { databaseName: name, async command(cmd) { assert.deepEqual(cmd, { ping: 1 }) } }
      }
      async close() { closeCount += 1 }
      startSession() { return {} }
    }
    const db = await import('./src/config/db.js')
    // Inject the mock by monkey-patching the module's MongoClient through connect.
    // db.js imports MongoClient directly, so drive it via connectDatabase with a
    // real-looking (but unconnectable) URI is not possible here; instead we
    // validate the close path using the exported closeDatabase against a client
    // created by connect. To avoid a network call we stub at the prototype level.
    const { MongoClient } = await import('mongodb')
    MongoClient.prototype.connect = async function () { connectCount += 1; return this }
    MongoClient.prototype.db = function (name) {
      return { databaseName: name, async command(cmd) { assert.deepEqual(cmd, { ping: 1 }) } }
    }
    MongoClient.prototype.close = async function () { closeCount += 1 }
    MongoClient.prototype.startSession = function () { return {} }

    await db.connectDatabase({
      MONGODB_URI: 'mongodb://u:p@host.invalid/app',
      MONGODB_DATABASE: 'app',
      MONGODB_MAX_POOL_SIZE: 10,
      MONGODB_MIN_POOL_SIZE: 0,
      MONGODB_MAX_IDLE_TIME_MS: 30000,
      MONGODB_SOCKET_TIMEOUT_MS: 45000,
      MONGODB_SERVER_SELECTION_TIMEOUT_MS: 10000,
      MONGODB_CONNECT_TIMEOUT_MS: 10000,
      MONGODB_WAIT_QUEUE_TIMEOUT_MS: 5000,
    })
    assert.equal(db.isDatabaseConnected(), true)
    await db.closeDatabase()
    assert.equal(closeCount, 1, 'client.close() must be called exactly once')
    assert.equal(db.isDatabaseConnected(), false)
    assert.equal(db.getConnectionStartedAt(), null)
    console.log('OK')
  `)
  assert.match(out, /OK/)
})

test('repeated closeDatabase calls are safe and do not throw', () => {
  const out = runIsolated(`
    import assert from 'node:assert/strict'
    let closeCount = 0
    const { MongoClient } = await import('mongodb')
    MongoClient.prototype.connect = async function () { return this }
    MongoClient.prototype.db = function (name) {
      return { databaseName: name, async command() { return { ok: 1 } } }
    }
    MongoClient.prototype.close = async function () { closeCount += 1 }

    const db = await import('./src/config/db.js')
    await db.connectDatabase({
      MONGODB_URI: 'mongodb://u:p@host.invalid/app',
      MONGODB_DATABASE: 'app',
      MONGODB_MAX_POOL_SIZE: 10,
      MONGODB_MIN_POOL_SIZE: 0,
      MONGODB_MAX_IDLE_TIME_MS: 30000,
      MONGODB_SOCKET_TIMEOUT_MS: 45000,
      MONGODB_SERVER_SELECTION_TIMEOUT_MS: 10000,
      MONGODB_CONNECT_TIMEOUT_MS: 10000,
      MONGODB_WAIT_QUEUE_TIMEOUT_MS: 5000,
    })
    await db.closeDatabase()
    // Second and third calls must be no-ops (client already null).
    await db.closeDatabase()
    await db.closeDatabase()
    assert.equal(closeCount, 1, 'close() must run once even across repeated closeDatabase calls')
    assert.equal(db.isDatabaseConnected(), false)
    console.log('OK')
  `)
  assert.match(out, /OK/)
})