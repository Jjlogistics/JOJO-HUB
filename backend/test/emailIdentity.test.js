import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalizeEmail } from '../src/utils/emailIdentity.js'

test('normalizes a valid lowercase email', () => {
  assert.deepEqual(normalizeEmail('user@example.com'), {
    valid: true,
    email: 'user@example.com',
    emailNormalized: 'user@example.com',
  })
})

test('normalizes a valid uppercase email', () => {
  assert.deepEqual(normalizeEmail('USER@EXAMPLE.COM'), {
    valid: true,
    email: 'USER@EXAMPLE.COM',
    emailNormalized: 'user@example.com',
  })
})

test('normalizes a mixed-case email', () => {
  assert.equal(normalizeEmail('User.Name@Example.COM').emailNormalized, 'user.name@example.com')
})

test('trims leading and trailing whitespace and preserves the display email', () => {
  assert.deepEqual(normalizeEmail('  User@Example.COM  '), {
    valid: true,
    email: 'User@Example.COM',
    emailNormalized: 'user@example.com',
  })
})

test('rejects an empty string', () => {
  assert.equal(normalizeEmail('').error.code, 'EMAIL_REQUIRED')
})

test('rejects a whitespace-only string', () => {
  assert.equal(normalizeEmail('   ').error.code, 'EMAIL_REQUIRED')
})

test('rejects missing values', () => {
  assert.equal(normalizeEmail(undefined).error.code, 'EMAIL_REQUIRED')
})

test('rejects null', () => {
  assert.equal(normalizeEmail(null).error.code, 'EMAIL_REQUIRED')
})

test('rejects numbers', () => {
  assert.equal(normalizeEmail(123).error.code, 'EMAIL_TYPE')
})

test('rejects booleans', () => {
  assert.equal(normalizeEmail(true).error.code, 'EMAIL_TYPE')
})

test('rejects arrays', () => {
  assert.equal(normalizeEmail(['user@example.com']).error.code, 'EMAIL_TYPE')
})

test('rejects objects', () => {
  assert.equal(normalizeEmail({ email: 'user@example.com' }).error.code, 'EMAIL_TYPE')
})

test('rejects a missing local part', () => {
  assert.equal(normalizeEmail('@example.com').error.code, 'EMAIL_INVALID')
})

test('rejects a missing domain', () => {
  assert.equal(normalizeEmail('user@').error.code, 'EMAIL_INVALID')
})

test('rejects a missing domain separator', () => {
  assert.equal(normalizeEmail('userexample.com').error.code, 'EMAIL_INVALID')
})

test('rejects whitespace inside the address', () => {
  assert.equal(normalizeEmail('user name@example.com').error.code, 'EMAIL_INVALID')
})

test('rejects malformed domains', () => {
  assert.equal(normalizeEmail('user@-example.com').error.code, 'EMAIL_INVALID')
  assert.equal(normalizeEmail('user@example..com').error.code, 'EMAIL_INVALID')
  assert.equal(normalizeEmail('user@example-.com').error.code, 'EMAIL_INVALID')
})

test('supports an internationalized local part', () => {
  assert.equal(normalizeEmail('用户@example.com').valid, true)
})

test('supports an internationalized domain', () => {
  assert.equal(normalizeEmail('user@例え.テスト').valid, true)
})
