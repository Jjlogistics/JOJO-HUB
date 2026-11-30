import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadEnv } from '../src/config/env.js'

const managedKeys = [
  'MONGODB_URI',
  'MONGODB_DATABASE',
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'NODE_ENV',
  'DEPLOYMENT_ENV',
  'CORS_ORIGIN',
]

function snapshot() {
  return Object.fromEntries(managedKeys.map((key) => [key, process.env[key]]))
}

function restore(saved) {
  for (const key of managedKeys) {
    if (saved[key] === undefined) delete process.env[key]
    else process.env[key] = saved[key]
  }
}

function setBaseEnv() {
  process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/db'
  process.env.JWT_SECRET = 'access-test-secret-0123456789abcdef'
  process.env.JWT_REFRESH_SECRET = 'refresh-test-secret-fedcba9876543210'
  process.env.NODE_ENV = 'production'
}

test('MongoDB: staging with jojohub_staging is accepted', () => {
  const saved = snapshot()
  try {
    setBaseEnv()
    process.env.DEPLOYMENT_ENV = 'staging'
    process.env.MONGODB_DATABASE = 'jojohub_staging'
    const env = loadEnv()
    assert.equal(env.DEPLOYMENT_ENV, 'staging')
    assert.equal(env.MONGODB_DATABASE, 'jojohub_staging')
  } finally {
    restore(saved)
  }
})

test('MongoDB: staging with missing database name fails (no fallback to jojohub)', () => {
  const saved = snapshot()
  try {
    setBaseEnv()
    process.env.DEPLOYMENT_ENV = 'staging'
    delete process.env.MONGODB_DATABASE
    assert.throws(() => loadEnv(), /MONGODB_DATABASE must be "jojohub_staging"/)
  } finally {
    restore(saved)
  }
})

test('MongoDB: staging with production database name jojohub fails', () => {
  const saved = snapshot()
  try {
    setBaseEnv()
    process.env.DEPLOYMENT_ENV = 'staging'
    process.env.MONGODB_DATABASE = 'jojohub'
    assert.throws(() => loadEnv(), /MONGODB_DATABASE must be "jojohub_staging"/)
  } finally {
    restore(saved)
  }
})

test('MongoDB: production with jojohub is accepted', () => {
  const saved = snapshot()
  try {
    setBaseEnv()
    process.env.DEPLOYMENT_ENV = 'production'
    process.env.MONGODB_DATABASE = 'jojohub'
    const env = loadEnv()
    assert.equal(env.DEPLOYMENT_ENV, 'production')
    assert.equal(env.MONGODB_DATABASE, 'jojohub')
  } finally {
    restore(saved)
  }
})

test('MongoDB: production with staging database name fails', () => {
  const saved = snapshot()
  try {
    setBaseEnv()
    process.env.DEPLOYMENT_ENV = 'production'
    process.env.MONGODB_DATABASE = 'jojohub_staging'
    assert.throws(() => loadEnv(), /MONGODB_DATABASE must be "jojohub"/)
  } finally {
    restore(saved)
  }
})

test('MongoDB: development with jojohub default is accepted', () => {
  const saved = snapshot()
  try {
    setBaseEnv()
    process.env.NODE_ENV = 'development'
    delete process.env.DEPLOYMENT_ENV
    delete process.env.MONGODB_DATABASE
    const env = loadEnv()
    assert.equal(env.DEPLOYMENT_ENV, 'development')
    assert.equal(env.MONGODB_DATABASE, 'jojohub')
  } finally {
    restore(saved)
  }
})

test('MongoDB: test environment is not subject to staging/production name rules', () => {
  const saved = snapshot()
  try {
    setBaseEnv()
    process.env.NODE_ENV = 'test'
    delete process.env.DEPLOYMENT_ENV
    process.env.MONGODB_DATABASE = 'jojohub_test'
    const env = loadEnv()
    assert.equal(env.MONGODB_DATABASE, 'jojohub_test')
  } finally {
    restore(saved)
  }
})