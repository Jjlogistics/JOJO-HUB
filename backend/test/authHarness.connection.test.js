import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

test('connectTestDb passes the validated URI and exact database to MongoClient', () => {
  const script = `
    import assert from 'node:assert/strict'
    const { connectTestDb, TEST_DB_NAME } = await import('./test/authHarness.js')
    let receivedUri
    let receivedDatabase
    let closed = false
    class MockMongoClient {
      constructor(uri) { receivedUri = uri }
      async connect() {}
      db(name) {
        receivedDatabase = name
        return {
          databaseName: name,
          async command(command) { assert.deepEqual(command, { ping: 1 }) },
        }
      }
      async close() { closed = true }
    }
    const result = await connectTestDb({ MongoClientClass: MockMongoClient })
    assert.equal(receivedUri, process.env.MONGODB_URI_TEST)
    assert.equal(receivedDatabase, 'jojohub_test')
    assert.equal(result.db.databaseName, TEST_DB_NAME)
    await result.client.close()
    assert.equal(closed, true)
  `
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: new URL('..', import.meta.url),
    encoding: 'utf8',
    env: {
      ...process.env,
      MONGODB_URI: 'mongodb+srv://app-user:app-password@app.example.invalid/app',
      MONGODB_DATABASE: 'app',
      MONGODB_URI_TEST: 'mongodb+srv://test-user:test-password@test.example.invalid/jojohub_test',
      MONGODB_DATABASE_TEST: 'jojohub_test',
      MONGODB_TEST_EXPECTED_HOST: 'test.example.invalid',
      JWT_SECRET: 'test-access-secret-0123456789abcdef',
      JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789abcdef',
      NODE_ENV: 'test',
    },
  })

  assert.equal(result.status, 0, result.stderr || result.stdout)
})
