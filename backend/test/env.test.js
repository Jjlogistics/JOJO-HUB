import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadEnv } from '../src/config/env.js'

const secretKeys = [
  'MONGODB_URI',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'MONGODB_DATABASE',
  'NODE_ENV',
  'CORS_ORIGIN',
  'EMAIL_HOST',
  'EMAIL_PORT',
  'EMAIL_USER',
  'EMAIL_PASS',
  'CLIENT_URL',
  'FRONTEND_BASE_URL',
]

function restoreEnvironment(snapshot) {
  for (const key of secretKeys) {
    if (snapshot[key] === undefined) delete process.env[key]
    else process.env[key] = snapshot[key]
  }
}

function loadTestEnv() {
  process.env.CORS_ORIGIN = 'http://localhost:5173'
  return loadEnv()
}

test('environment configuration rejects missing JWT secrets', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    delete process.env.JWT_SECRET
    delete process.env.JWT_REFRESH_SECRET
    assert.throws(() => loadTestEnv(), /JWT_SECRET/)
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
    assert.throws(() => loadTestEnv(), /at least 32 characters/)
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
    assert.throws(() => loadTestEnv(), /must be different/)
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
    const env = loadTestEnv()
    assert.equal(env.JWT_SECRET, process.env.JWT_SECRET)
    assert.equal(env.JWT_REFRESH_SECRET, process.env.JWT_REFRESH_SECRET)
  } finally {
    restoreEnvironment(snapshot)
  }
})

test('environment configuration trims surrounding whitespace from the MongoDB URI', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    // A trailing newline / leading space is a common copy-paste artifact when a
    // connection string is pasted into a host's environment settings. Without
    // trimming, the MongoDB driver throws MongoParseError at startup.
    process.env.MONGODB_URI = '  mongodb+srv://user:pass@cluster.example.invalid/jojohub_staging?retryWrites=true&w=majority\n'
    process.env.MONGODB_DATABASE = '  jojohub_staging  '
    process.env.NODE_ENV = 'test'
    process.env.JWT_SECRET = 'access-test-secret-0123456789abcdef'
    process.env.JWT_REFRESH_SECRET = 'refresh-test-secret-fedcba9876543210'
    const env = loadTestEnv()
    assert.equal(
      env.MONGODB_URI,
      'mongodb+srv://user:pass@cluster.example.invalid/jojohub_staging?retryWrites=true&w=majority',
    )
    assert.equal(env.MONGODB_DATABASE, 'jojohub_staging')
  } finally {
    restoreEnvironment(snapshot)
  }
})

test('environment configuration rejects a MongoDB URI that is only whitespace', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = '   \n  '
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    process.env.JWT_SECRET = 'access-test-secret-0123456789abcdef'
    process.env.JWT_REFRESH_SECRET = 'refresh-test-secret-fedcba9876543210'
    assert.throws(() => loadTestEnv(), /MONGODB_URI is required/)
  } finally {
    restoreEnvironment(snapshot)
  }
})

test('environment configuration accepts email credentials and client URL', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    process.env.JWT_SECRET = 'access-test-secret-0123456789abcdef'
    process.env.JWT_REFRESH_SECRET = 'refresh-test-secret-fedcba9876543210'
    process.env.EMAIL_HOST = 'smtp.example.test'
    process.env.EMAIL_PORT = '465'
    process.env.EMAIL_USER = 'noreply@example.test'
    process.env.EMAIL_PASS = 'smtp-test-password'
    process.env.CLIENT_URL = 'https://store.example.test'

    const env = loadTestEnv()
    assert.equal(env.EMAIL_HOST, 'smtp.example.test')
    assert.equal(env.EMAIL_PORT, 465)
    assert.equal(env.EMAIL_USER, 'noreply@example.test')
    assert.equal(env.EMAIL_PASS, 'smtp-test-password')
    assert.equal(env.CLIENT_URL, 'https://store.example.test')
  } finally {
    restoreEnvironment(snapshot)
  }
})

test('environment configuration requires EMAIL_USER and EMAIL_PASS together', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    process.env.JWT_SECRET = 'access-test-secret-0123456789abcdef'
    process.env.JWT_REFRESH_SECRET = 'refresh-test-secret-fedcba9876543210'
    process.env.EMAIL_USER = 'noreply@example.test'
    delete process.env.EMAIL_PASS

    assert.throws(() => loadTestEnv(), /EMAIL_USER and EMAIL_PASS must be configured together/)
  } finally {
    restoreEnvironment(snapshot)
  }
})

test('production environment requires working email-verification settings and an HTTPS frontend origin', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'production'
    process.env.JWT_SECRET = 'access-test-secret-0123456789abcdef'
    process.env.JWT_REFRESH_SECRET = 'refresh-test-secret-fedcba9876543210'
    process.env.CORS_ORIGIN = 'https://store.example.test'
    delete process.env.EMAIL_HOST
    delete process.env.EMAIL_USER
    delete process.env.EMAIL_PASS
    delete process.env.CLIENT_URL
    delete process.env.FRONTEND_BASE_URL

    assert.throws(() => loadEnv(), /EMAIL_HOST is required in production/)

    process.env.EMAIL_HOST = 'smtp.example.test'
    process.env.EMAIL_USER = 'noreply@example.test'
    process.env.EMAIL_PASS = 'smtp-test-password'
    process.env.FRONTEND_BASE_URL = 'http://store.example.test'
    assert.throws(() => loadEnv(), /Production frontend URL must be an HTTPS origin/)

    process.env.FRONTEND_BASE_URL = 'https://store.example.test'
    process.env.CORS_ORIGIN = 'https://other.example.test'
    assert.throws(() => loadEnv(), /CORS_ORIGIN must include the production frontend origin/)

    process.env.CORS_ORIGIN = 'https://store.example.test'
    assert.equal(loadEnv().FRONTEND_BASE_URL, 'https://store.example.test')
  } finally {
    restoreEnvironment(snapshot)
  }
})

test('environment configuration requires an explicit CORS origin', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    process.env.JWT_SECRET = 'access-test-secret-0123456789abcdef'
    process.env.JWT_REFRESH_SECRET = 'refresh-test-secret-fedcba9876543210'
    process.env.CORS_ORIGIN = ''

    assert.throws(() => loadEnv(), /CORS_ORIGIN is required/)
  } finally {
    restoreEnvironment(snapshot)
  }
})

test('environment configuration rejects CORS entries that are not origins', () => {
  const snapshot = Object.fromEntries(secretKeys.map((key) => [key, process.env[key]]))
  try {
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    process.env.JWT_SECRET = 'access-test-secret-0123456789abcdef'
    process.env.JWT_REFRESH_SECRET = 'refresh-test-secret-fedcba9876543210'
    process.env.CORS_ORIGIN = 'https://store.example.test/account'

    assert.throws(() => loadEnv(), /CORS_ORIGIN must contain comma-separated HTTP\(S\) origins/)
  } finally {
    restoreEnvironment(snapshot)
  }
})
