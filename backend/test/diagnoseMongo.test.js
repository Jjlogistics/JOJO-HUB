import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runMongoDiagnostic } from '../scripts/diagnose-mongo.js'

test('Mongo diagnostic refuses invalid configuration before constructing a client', async () => {
  let constructed = false
  const messages = []
  class MockMongoClient {
    constructor() { constructed = true }
  }
  const status = await runMongoDiagnostic({
    env: {},
    MongoClientClass: MockMongoClient,
    logger: {
      error: (message) => messages.push(message),
      info: (message) => messages.push(message),
    },
  })

  assert.equal(status, 1)
  assert.equal(constructed, false)
  assert.deepEqual(messages, ['Mongo diagnostic refused: test database configuration is invalid.'])
})
