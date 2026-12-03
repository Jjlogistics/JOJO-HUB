import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as model from '../src/models/aliexpressTokenModel.js'

test('token model validates a complete token', () => {
  const result = model.validateAliExpressToken({
    appKey: 'test-app-key',
    encryptedAccessToken: 'encrypted-access-token',
    encryptedRefreshToken: 'encrypted-refresh-token',
    scope: 'product.read product.write',
    expiresAt: new Date(Date.now() + 86400000),
    refreshExpiresAt: new Date(Date.now() + 2592000000),
  })
  assert.equal(result.valid, true)
  assert.equal(result.value.appKey, 'test-app-key')
  assert.equal(result.value.scope, 'product.read product.write')
  assert.ok(result.value.expiresAt instanceof Date)
  assert.ok(result.value.refreshExpiresAt instanceof Date)
})

test('token model rejects missing appKey', () => {
  const result = model.validateAliExpressToken({
    encryptedAccessToken: 'encrypted-access-token',
    encryptedRefreshToken: 'encrypted-refresh-token',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('appKey')))
})

test('token model rejects missing encryptedAccessToken', () => {
  const result = model.validateAliExpressToken({
    appKey: 'test-app-key',
    encryptedRefreshToken: 'encrypted-refresh-token',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('encryptedAccessToken')))
})

test('token model rejects missing encryptedRefreshToken', () => {
  const result = model.validateAliExpressToken({
    appKey: 'test-app-key',
    encryptedAccessToken: 'encrypted-access-token',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('encryptedRefreshToken')))
})

test('token model rejects scope exceeding max length', () => {
  const result = model.validateAliExpressToken({
    appKey: 'test-app-key',
    encryptedAccessToken: 'encrypted-access-token',
    encryptedRefreshToken: 'encrypted-refresh-token',
    scope: 'a'.repeat(501),
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('scope')))
})

test('token model rejects invalid expiresAt', () => {
  const result = model.validateAliExpressToken({
    appKey: 'test-app-key',
    encryptedAccessToken: 'encrypted-access-token',
    encryptedRefreshToken: 'encrypted-refresh-token',
    expiresAt: 'invalid-date',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('expiresAt')))
})

test('token model rejects invalid refreshExpiresAt', () => {
  const result = model.validateAliExpressToken({
    appKey: 'test-app-key',
    encryptedAccessToken: 'encrypted-access-token',
    encryptedRefreshToken: 'encrypted-refresh-token',
    refreshExpiresAt: 'invalid-date',
  })
  assert.equal(result.valid, false)
  assert.ok(result.errors.some((e) => e.includes('refreshExpiresAt')))
})

test('token model sanitize removes sensitive fields', () => {
  const token = {
    _id: '000000000000000000000001',
    appKey: 'test-app-key',
    encryptedAccessToken: 'encrypted-access-token',
    encryptedRefreshToken: 'encrypted-refresh-token',
    scope: 'product.read',
    expiresAt: new Date(),
    refreshExpiresAt: new Date(),
  }
  const sanitized = model.sanitize(token)
  assert.equal(sanitized.id, '000000000000000000000001')
  assert.equal(sanitized.appKey, 'test-app-key')
  assert.equal(sanitized.scope, 'product.read')
  assert.equal(sanitized.encryptedAccessToken, undefined)
  assert.equal(sanitized.encryptedRefreshToken, undefined)
})

test('token model sanitize returns null for null input', () => {
  assert.equal(model.sanitize(null), null)
})