import test from 'node:test'
import assert from 'node:assert/strict'
import { getMongoConnectionErrorDetails } from '../src/config/db.js'

test('Mongo connection diagnostics include safe topology and network codes only', () => {
  const networkError = Object.assign(
    new Error('connection details that must not be logged'),
    { name: 'MongoNetworkTimeoutError', code: 'ETIMEDOUT' },
  )
  const selectionError = Object.assign(
    new Error('mongodb://username:password@private-host'),
    {
      name: 'MongoServerSelectionError',
      reason: {
        type: 'ReplicaSetNoPrimary',
        servers: new Map([
          ['private-host:27017', { error: networkError }],
        ]),
      },
    },
  )

  const details = getMongoConnectionErrorDetails(selectionError)
  assert.deepEqual(details, {
    name: 'MongoServerSelectionError',
    code: 'DATABASE_CONNECTION_FAILED',
    topologyType: 'ReplicaSetNoPrimary',
    serverCount: 1,
    serverErrors: [{ name: 'MongoNetworkTimeoutError', code: 'ETIMEDOUT' }],
  })
  assert.equal(JSON.stringify(details).includes('private-host'), false)
  assert.equal(JSON.stringify(details).includes('password'), false)
})
