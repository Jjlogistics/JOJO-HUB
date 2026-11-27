import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveMongoTestConfig, TEST_DATABASE_NAME } from '../src/config/mongoTestConfig.js'

const validConfig = {
  MONGODB_URI: 'mongodb+srv://regular-user:regular-password@regular.example.invalid/app',
  MONGODB_DATABASE: 'jojohub',
  MONGODB_URI_TEST: 'mongodb+srv://test-user:test-password@test.example.invalid/jojohub_test',
  MONGODB_DATABASE_TEST: TEST_DATABASE_NAME,
  MONGODB_TEST_EXPECTED_HOST: 'test.example.invalid',
}

test('Mongo test configuration accepts a distinct test target with an explicit expected host', () => {
  const resolved = resolveMongoTestConfig(validConfig)
  assert.equal(resolved.databaseName, TEST_DATABASE_NAME)
  assert.equal(resolved.host, 'test.example.invalid')
  assert.equal(resolved.uri, validConfig.MONGODB_URI_TEST)
})

test('Mongo test configuration rejects a reused regular URI or database', () => {
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_URI: 'mongodb+srv://test-user:test-password@test.example.invalid/jojohub_test',
    MONGODB_URI_TEST: 'mongodb+srv://test-user:test-password@test.example.invalid/jojohub_test',
  }), /must not reuse/)
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_DATABASE: TEST_DATABASE_NAME,
  }), /configured separately/)
})

test('Mongo test configuration rejects an unexpected host or database name', () => {
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_TEST_EXPECTED_HOST: 'other.example.invalid',
  }), /must match/)
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_DATABASE_TEST: 'jojohub',
  }), /must be jojohub_test/)
})

test('Mongo test configuration rejects missing values and regular URI fallbacks', () => {
  assert.throws(() => resolveMongoTestConfig({}), /authenticated/)
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_URI_TEST: undefined,
  }), /authenticated/)
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_TEST_EXPECTED_HOST: '',
  }), /MONGODB_TEST_EXPECTED_HOST/)
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_URI: '',
  }), /valid regular/)
})

test('Mongo test configuration compares percent-decoded usernames', () => {
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_URI: 'mongodb+srv://same-user:regular-password@regular.example.invalid/app',
    MONGODB_URI_TEST: 'mongodb+srv://same%2Duser:test-password@test.example.invalid/jojohub_test',
  }), /dedicated database user/)
})

test('Mongo test configuration rejects malformed credential encoding and hostnames', () => {
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_URI_TEST: 'mongodb+srv://test%ZZ-user:pass@test.example.invalid/jojohub_test',
  }), /authenticated/)
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_URI_TEST: 'mongodb+srv://test-user:pass@/jojohub_test',
  }), /authenticated/)
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_URI_TEST: 'mongodb+srv://test-user:pass@host1.example.invalid,host2.example.invalid/jojohub_test',
  }), /authenticated/)
})

test('Mongo test configuration requires authenticated test credentials', () => {
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_URI_TEST: 'mongodb+srv://test.example.invalid/jojohub_test',
  }), /authenticated/)
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_URI_TEST: 'mongodb+srv://regular-user:test-password@test.example.invalid/jojohub_test',
  }), /dedicated database user/)
})

test('Mongo test configuration errors do not disclose URI credentials', () => {
  const secretUri = 'mongodb+srv://test-user:NEVER-PRINT-THIS@test.example.invalid/jojohub_test'
  assert.throws(() => resolveMongoTestConfig({
    ...validConfig,
    MONGODB_URI_TEST: secretUri,
    MONGODB_TEST_EXPECTED_HOST: 'wrong.example.invalid',
  }), (error) => !error.message.includes('NEVER-PRINT-THIS') && !error.message.includes(secretUri))
})
