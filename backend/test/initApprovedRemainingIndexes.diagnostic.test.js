import { test } from 'node:test'
import assert from 'node:assert/strict'
import { safeDiagnostic, safeErrorMessage } from '../scripts/initApprovedRemainingIndexes.js'

test('safe diagnostic output redacts URIs, credentials, tokens, and env-like secrets', () => {
  const cause = new Error('connect failed mongodb+srv://user:S3CR3T-PASS@host/db?retryWrites=true password=hunter2 token=abc123 authorization=BearerXYZ')
  cause.code = 13
  cause.codeName = 'Unauthorized'
  const error = new Error('Index initialization failed.')
  error.code = 'INDEX_INITIALIZATION_FAILED'
  error.originalCode = 26
  error.collectionName = 'admins'
  error.indexKey = { email: 1 }
  error.cause = cause
  error.message = 'wrap mongodb://u:pw@h/admins token=leak'

  const diag = safeDiagnostic(error)
  assert.deepEqual(Object.keys(diag).sort(), ['code', 'codeName', 'collectionName', 'indexKey', 'message', 'originalCode'].sort())
  assert.equal(diag.code, 'INDEX_INITIALIZATION_FAILED')
  assert.equal(diag.originalCode, 26)
  assert.equal(diag.codeName, 'Unauthorized')
  assert.equal(diag.collectionName, 'admins')
  assert.deepEqual(diag.indexKey, { email: 1 })

  const serialized = JSON.stringify(diag)
  for (const forbidden of ['S3CR3T-PASS', 'hunter2', 'abc123', 'BearerXYZ', 'mongodb+srv://', 'mongodb://', 'u:pw@h', 'token=abc123', 'password=hunter2']) {
    assert.equal(serialized.includes(forbidden), false, `diagnostic leaked: ${forbidden}`)
  }
  assert.ok(serialized.includes('[REDACTED_URI]') || serialized.includes('[REDACTED]'))

  const msg = safeErrorMessage(new Error('mongodb://x:y@z token=t secret=s MONGODB_URI=mongodb://a:b@c'))
  assert.equal(msg.includes('x:y@z'), false)
  assert.equal(msg.includes('token=t'), false)
  assert.equal(msg.includes('secret=s'), false)
})

test('safe diagnostic preserves structured fields for NamespaceNotFound context', () => {
  const error = new Error('Unable to inspect existing indexes before initialization.')
  error.code = 'INDEX_INITIALIZATION_FAILED'
  error.originalCode = 26
  error.collectionName = 'admins'
  error.indexKey = { email: 1 }
  error.cause = { code: 26, codeName: 'NamespaceNotFound', message: 'ns does not exist: jojohub_test.admins' }
  const diag = safeDiagnostic(error)
  assert.equal(diag.collectionName, 'admins')
  assert.equal(diag.originalCode, 26)
  assert.equal(diag.codeName, 'NamespaceNotFound')
  assert.deepEqual(diag.indexKey, { email: 1 })
})
