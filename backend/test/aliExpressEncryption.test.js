import { test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { encryptToken, decryptToken, isLegacyCiphertext, reEncryptIfLegacy, maskToken } from '../src/utils/encryption.js'

const TEST_ENV = {
  ALIEXPRESS_TOKEN_ENCRYPTION_KEY: 'test-encryption-key-that-is-at-least-32-chars-long',
}

test('encryption encrypts and decrypts a token round-trip', () => {
  const plaintext = 'access_token_12345_secret_value'
  const encrypted = encryptToken(plaintext, TEST_ENV)
  assert.notEqual(encrypted, plaintext)
  assert.notEqual(typeof encrypted, 'undefined')
  const decrypted = decryptToken(encrypted, TEST_ENV)
  assert.equal(decrypted, plaintext)
})

test('encryption produces different ciphertext for the same plaintext', () => {
  const plaintext = 'same_token_value'
  const encrypted1 = encryptToken(plaintext, TEST_ENV)
  const encrypted2 = encryptToken(plaintext, TEST_ENV)
  assert.notEqual(encrypted1, encrypted2)
})

test('encryption rejects missing encryption key', () => {
  assert.throws(() => encryptToken('token', {}), (error) => error.code === 'ALIEXPRESS_ENCRYPTION_KEY_MISSING')
  assert.throws(() => decryptToken('token', {}), (error) => error.code === 'ALIEXPRESS_ENCRYPTION_KEY_MISSING')
})

test('encryption rejects empty plaintext', () => {
  assert.throws(() => encryptToken('', TEST_ENV), (error) => error.code === 'ALIEXPRESS_ENCRYPTION_INVALID_INPUT')
  assert.throws(() => encryptToken(null, TEST_ENV), (error) => error.code === 'ALIEXPRESS_ENCRYPTION_INVALID_INPUT')
})

test('encryption rejects invalid ciphertext format', () => {
  assert.throws(() => decryptToken('not-valid-base64!!!', TEST_ENV), (error) => error.code === 'ALIEXPRESS_DECRYPTION_INVALID_FORMAT')
  assert.throws(() => decryptToken('', TEST_ENV), (error) => error.code === 'ALIEXPRESS_DECRYPTION_INVALID_INPUT')
})

test('encryption rejects tampered ciphertext', () => {
  const plaintext = 'tamper_me_token'
  const encrypted = encryptToken(plaintext, TEST_ENV)
  const corrupted = encrypted.slice(0, -1) + (encrypted.endsWith('A') ? 'B' : 'A')
  assert.throws(() => decryptToken(corrupted, TEST_ENV))
})

test('maskToken hides all but last 4 characters', () => {
  assert.equal(maskToken('abcdefghij'), '******ghij')
  assert.equal(maskToken('abcdefgh'), '********')
  assert.equal(maskToken('abcd'), '****')
  assert.equal(maskToken('abc'), '***')
  assert.equal(maskToken('', ''), '')
})

function v2PayloadParts(encrypted) {
  const data = Buffer.from(encrypted, 'base64')
  assert.equal(data[0], 2)
  return {
    salt: data.subarray(1, 1 + 16),
    iv: data.subarray(1 + 16, 1 + 16 + 16),
    tag: data.subarray(1 + 16 + 16, 1 + 16 + 16 + 16),
    ciphertext: data.subarray(1 + 16 + 16 + 16),
  }
}

test('encryption uses a different random salt for every encryption', () => {
  const plaintext = 'salt_uniqueness_token'
  const encrypted1 = encryptToken(plaintext, TEST_ENV)
  const encrypted2 = encryptToken(plaintext, TEST_ENV)
  const parts1 = v2PayloadParts(encrypted1)
  const parts2 = v2PayloadParts(encrypted2)
  assert.notEqual(parts1.salt.toString('hex'), parts2.salt.toString('hex'))
  assert.equal(decryptToken(encrypted1, TEST_ENV), plaintext)
  assert.equal(decryptToken(encrypted2, TEST_ENV), plaintext)
})

test('encryption rejects an incorrect encryption key', () => {
  const plaintext = 'wrong_key_token'
  const encrypted = encryptToken(plaintext, TEST_ENV)
  const otherEnv = { ...TEST_ENV, ALIEXPRESS_TOKEN_ENCRYPTION_KEY: 'a-completely-different-test-encryption-key-that-is-at-least-32-chars-long' }
  assert.throws(() => decryptToken(encrypted, otherEnv), (error) => error.code === 'ALIEXPRESS_DECRYPTION_FAILED')
})

test('encryption rejects an invalid payload structure', () => {
  assert.throws(() => decryptToken(Buffer.alloc(10).toString('base64'), TEST_ENV), (error) => error.code === 'ALIEXPRESS_DECRYPTION_INVALID_FORMAT')
  assert.throws(() => decryptToken(Buffer.from([2, 1, 2, 3]).toString('base64'), TEST_ENV), (error) => error.code === 'ALIEXPRESS_DECRYPTION_INVALID_FORMAT')
})

function buildLegacyCiphertext(plaintext, env) {
  const key = crypto.scryptSync(env.ALIEXPRESS_TOKEN_ENCRYPTION_KEY.trim(), Buffer.alloc(16, 0), 32, { N: 16384 })
  const iv = crypto.randomBytes(16)
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([iv, tag, encrypted]).toString('base64')
}

test('encryption decrypts legacy zero-salt ciphertext (backward compatibility)', () => {
  const plaintext = 'legacy_token_value'
  const legacy = buildLegacyCiphertext(plaintext, TEST_ENV)
  assert.equal(decryptToken(legacy, TEST_ENV), plaintext)
})

test('encryption identifies legacy ciphertext', () => {
  const legacy = buildLegacyCiphertext('legacy_token_value', TEST_ENV)
  const current = encryptToken('current_token_value', TEST_ENV)
  assert.equal(isLegacyCiphertext(legacy), true)
  assert.equal(isLegacyCiphertext(current), false)
})

test('encryption re-encrypts legacy ciphertext on migration', () => {
  const plaintext = 'legacy_migration_token'
  const legacy = buildLegacyCiphertext(plaintext, TEST_ENV)
  const result = reEncryptIfLegacy(legacy, TEST_ENV)
  assert.equal(result.migrated, true)
  assert.equal(result.plaintext, plaintext)
  assert.equal(isLegacyCiphertext(result.encrypted), false)
  assert.equal(decryptToken(result.encrypted, TEST_ENV), plaintext)
  const current = encryptToken(plaintext, TEST_ENV)
  const untouched = reEncryptIfLegacy(current, TEST_ENV)
  assert.equal(untouched.migrated, false)
  assert.equal(untouched.encrypted, current)
})

test('encryption never logs plaintext tokens', () => {
  const writes = []
  const originalWrite = process.stderr.write.bind(process.stderr)
  process.stderr.write = (...args) => { writes.push(args.join('')) }
  try {
    const plaintext = 'do_not_log_this_secret_token'
    const encrypted = encryptToken(plaintext, TEST_ENV)
    decryptToken(encrypted, TEST_ENV)
  } finally {
    process.stderr.write = originalWrite
  }
  assert.ok(writes.every((chunk) => !chunk.includes('do_not_log_this_secret_token')))
})

