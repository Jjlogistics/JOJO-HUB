import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveCorsOptions, parseCorsOrigins, CorsConfigurationError } from '../src/config/corsConfig.js'

const STAGING_ORIGIN = 'https://jojo-hub-git-staging-jojo-fc98.vercel.app'

test('CORS: missing origin in production fails closed', () => {
  assert.throws(
    () => resolveCorsOptions({ NODE_ENV: 'production', DEPLOYMENT_ENV: 'production' }),
    (error) => error instanceof CorsConfigurationError && error.code === 'CORS_ORIGIN_REQUIRED',
  )
})

test('CORS: missing origin with NODE_ENV=production but no DEPLOYMENT_ENV fails closed', () => {
  assert.throws(
    () => resolveCorsOptions({ NODE_ENV: 'production' }),
    (error) => error instanceof CorsConfigurationError && error.code === 'CORS_ORIGIN_REQUIRED',
  )
})

test('CORS: empty origin in production fails closed', () => {
  assert.throws(
    () => resolveCorsOptions({ NODE_ENV: 'production', DEPLOYMENT_ENV: 'production', CORS_ORIGIN: '   ' }),
    (error) => error instanceof CorsConfigurationError && error.code === 'CORS_ORIGIN_REQUIRED',
  )
})

test('CORS: valid single origin is accepted', () => {
  const options = resolveCorsOptions({ NODE_ENV: 'production', DEPLOYMENT_ENV: 'staging', CORS_ORIGIN: STAGING_ORIGIN })
  assert.deepEqual(options, { origin: [STAGING_ORIGIN], credentials: true })
})

test('CORS: multiple valid origins are preserved', () => {
  const second = 'https://admin.example.com'
  const options = resolveCorsOptions({ NODE_ENV: 'production', DEPLOYMENT_ENV: 'production', CORS_ORIGIN: `${STAGING_ORIGIN},${second}` })
  assert.deepEqual(options, { origin: [STAGING_ORIGIN, second], credentials: true })
})

test('CORS: whitespace around origins is trimmed', () => {
  const raw = `  ${STAGING_ORIGIN} ,   https://admin.example.com   `
  assert.deepEqual(parseCorsOrigins({ CORS_ORIGIN: raw }), [STAGING_ORIGIN, 'https://admin.example.com'])
  const options = resolveCorsOptions({ NODE_ENV: 'production', DEPLOYMENT_ENV: 'staging', CORS_ORIGIN: raw })
  assert.deepEqual(options.origin, [STAGING_ORIGIN, 'https://admin.example.com'])
})

test('CORS: invalid origin is rejected', () => {
  assert.throws(
    () => resolveCorsOptions({ NODE_ENV: 'production', DEPLOYMENT_ENV: 'staging', CORS_ORIGIN: 'not-a-url' }),
    (error) => error instanceof CorsConfigurationError && error.code === 'CORS_ORIGIN_INVALID',
  )
})

test('CORS: non-http(s) scheme is rejected', () => {
  assert.throws(
    () => resolveCorsOptions({ NODE_ENV: 'production', DEPLOYMENT_ENV: 'staging', CORS_ORIGIN: 'ftp://example.com' }),
    (error) => error instanceof CorsConfigurationError && error.code === 'CORS_ORIGIN_INVALID',
  )
})

test('CORS: development with no origin keeps permissive fallback', () => {
  assert.deepEqual(
    resolveCorsOptions({ NODE_ENV: 'development', DEPLOYMENT_ENV: 'development' }),
    { origin: true, credentials: true },
  )
})

test('CORS: test environment with no origin keeps permissive fallback', () => {
  assert.deepEqual(
    resolveCorsOptions({ NODE_ENV: 'test' }),
    { origin: true, credentials: true },
  )
})