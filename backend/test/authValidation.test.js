import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AuthValidationError,
  validateLoginInput,
  validatePassword,
  validatePasswordChange,
  validateProfileUpdate,
  validateRegisterInput,
} from '../src/utils/authValidation.js'

test('registration validation normalizes email and rejects unexpected fields', () => {
  const result = validateRegisterInput({
    email: ' Customer@Example.COM ',
    password: 'valid-test-password',
    name: 'Customer',
  })
  assert.equal(result.email, 'Customer@Example.COM')
  assert.equal(result.emailNormalized, 'customer@example.com')
  assert.throws(
    () => validateRegisterInput({ email: 'customer@example.com', password: 'valid-test-password', role: 'admin' }),
    (error) => error instanceof AuthValidationError && error.code === 'INVALID_AUTH_REQUEST',
  )
})

test('password validation enforces a bounded, non-control-character password', () => {
  assert.throws(() => validatePassword('short'), AuthValidationError)
  assert.throws(() => validatePassword(`valid-test-password${'x'.repeat(120)}`), AuthValidationError)
  assert.throws(() => validatePassword('valid\npassword'), AuthValidationError)
  assert.equal(validatePassword('valid-test-password'), 'valid-test-password')
})

test('login validation uses a generic invalid-credentials failure', () => {
  assert.throws(
    () => validateLoginInput({ email: 'not-an-email', password: 'anything' }),
    (error) => error instanceof AuthValidationError && error.code === 'INVALID_CREDENTIALS' && error.message === 'Invalid credentials.',
  )
})

test('profile validation rejects fields outside the profile allow-list', () => {
  assert.deepEqual(validateProfileUpdate({ name: ' Updated Name ' }), { name: 'Updated Name' })
  assert.throws(() => validateProfileUpdate({ name: 'Name', role: 'admin' }), AuthValidationError)
  assert.throws(() => validateProfileUpdate({ name: '' }), AuthValidationError)
})

test('password-change validation validates both old and new password inputs', () => {
  assert.doesNotThrow(() => validatePasswordChange('old-password', 'new-password'))
  assert.throws(() => validatePasswordChange('', 'new-password'), AuthValidationError)
  assert.throws(() => validatePasswordChange('old-password', 'short'), AuthValidationError)
})

