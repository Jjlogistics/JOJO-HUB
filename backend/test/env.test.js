import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadEnv } from '../src/config/env.js'

const secretKeys = ['MONGODB_URI', 'JWT_SECRET', 'JWT_REFRESH_SECRET', 'MONGODB_DATABASE', 'NODE_ENV']

function restoreEnvironment(snapshot) {
  for (const key of secretKeys) {
    if (snapshot[key] === undefined) delete process.env[key]
    else process.env[key] = snapshot[key]
  }
}

test('environment configuration rejects missing JWT secrets', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    delete process.env.JWT_SECRET
    delete process.env.JWT_REFRESH_SECRET
    assert.throws(() => loadEnv(), /JWT_SECRET/)
  } finally {
    restoreEnvironment(snapshot)
  }
})

test('environment configuration rejects short JWT secrets', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    process.env.JWT_SECRET = 'too-short'
    process.env.JWT_REFRESH_SECRET = 'also-too-short'
    assert.throws(() => loadEnv(), /at least 32 characters/)
  } finally {
    restoreEnvironment(snapshot)
  }
})

test('environment configuration rejects identical JWT secrets', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    const value = '0123456789abcdef0123456789abcdef'
    process.env.JWT_SECRET = value
    process.env.JWT_REFRESH_SECRET = value
    assert.throws(() => loadEnv(), /must be different/)
  } finally {
    restoreEnvironment(snapshot)
  }
})

test('environment configuration accepts distinct secure-length JWT secrets', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    process.env.JWT_SECRET = 'access-test-secret-0123456789abcdef'
    process.env.JWT_REFRESH_SECRET = 'refresh-test-secret-fedcba9876543210'
    const env = loadEnv()
    assert.equal(env.JWT_SECRET, process.env.JWT_SECRET)
    assert.equal(env.JWT_REFRESH_SECRET, process.env.JWT_REFRESH_SECRET)
  } finally {
    restoreEnvironment(snapshot)
  }
})
