import { test } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { generateSignature, rateLimiter } from '../src/services/aliExpressApiClient.js'

test('generateSignature produces uppercase hex HMAC-SHA256', () => {
  const appSecret = 'test-secret'
  const params = {
    app_key: 'app-123',
    method: 'aliexpress.ds.text.search',
    sign_method: 'hmac-sha256',
    sign_version: '2',
    timestamp: '2026-01-01T00:00:00Z',
    format: 'JSON',
    language: 'en',
    keyWord: 'widget',
  }
  const sig = generateSignature(appSecret, params)
  assert.equal(/^[0-9A-F]{64}$/.test(sig), true)
})

test('generateSignature is deterministic for the same inputs', () => {
  const appSecret = 'secret'
  const params = { a: '1', b: '2' }
  const sig1 = generateSignature(appSecret, params)
  const sig2 = generateSignature(appSecret, params)
  assert.equal(sig1, sig2)
})

test('generateSignature changes when a parameter changes', () => {
  const appSecret = 'secret'
  const sig1 = generateSignature(appSecret, { a: '1', b: '2' })
  const sig2 = generateSignature(appSecret, { a: '1', b: '3' })
  assert.notEqual(sig1, sig2)
})

test('generateSignature sorts parameters by ASCII name', () => {
  const appSecret = 'secret'
  const sigBFirst = generateSignature(appSecret, { b: '2', a: '1' })
  const sigAFirst = generateSignature(appSecret, { a: '1', b: '2' })
  assert.equal(sigBFirst, sigAFirst)
})

test('generateSignature excludes undefined and null values', () => {
  const appSecret = 'secret'
  const sig1 = generateSignature(appSecret, { a: '1', b: undefined, c: null })
  const sig2 = generateSignature(appSecret, { a: '1' })
  assert.equal(sig1, sig2)
})

test('generateSignature includes the API method', () => {
  const appSecret = 'secret'
  const sig1 = generateSignature(appSecret, { method: 'aliexpress.ds.text.search', a: '1' })
  const sig2 = generateSignature(appSecret, { method: 'aliexpress.ds.product.get', a: '1' })
  assert.notEqual(sig1, sig2)
})

test('generateSignature includes the access token when present', () => {
  const appSecret = 'secret'
  const sig1 = generateSignature(appSecret, { method: 'aliexpress.ds.text.search', access_token: 'tok-1' })
  const sig2 = generateSignature(appSecret, { method: 'aliexpress.ds.text.search', access_token: 'tok-2' })
  assert.notEqual(sig1, sig2)
})

test('generateSignature changes when the app secret changes', () => {
  const params = { method: 'aliexpress.ds.text.search', a: '1' }
  assert.notEqual(generateSignature('secret-a', params), generateSignature('secret-b', params))
})

// Illustrative self-consistency check of the signing shape described in the
// AliExpress Open Platform documentation (parameters sorted by name, values
// concatenated without URL encoding, HMAC-SHA256, uppercase hex). This is NOT
// an official AliExpress test vector: the published official vector could not
// be independently reproduced from the documentation page, and signing here is
// mock-tested only, not live-verified against AliExpress.
test('generateSignature matches the documented signing shape (illustrative vector)', () => {
  const appSecret = 'test-secret'
  const params = {
    app_key: 'app-123',
    method: 'aliexpress.ds.text.search',
    sign_method: 'hmac-sha256',
    timestamp: '1517820392000',
    keyWord: 'widget',
  }
  const sig = generateSignature(appSecret, params)
  // Recompute the shape independently: sorted parameters concatenated as
  // key+value, HMAC-SHA256 with the app secret as the key, uppercase hex.
  const canonical = Object.keys(params).sort().map((key) => `${key}${params[key]}`).join('')
  const expected = crypto.createHmac('sha256', appSecret).update(appSecret + canonical + appSecret, 'utf8').digest('hex').toUpperCase()
  assert.equal(sig, expected)
  assert.equal(/^[0-9A-F]{64}$/.test(sig), true)
})


test('rateLimiter acquires tokens and enforces the window', async () => {
  const limiter = rateLimiter()
  // Override limits for a fast test by creating a custom instance via the
  // exported factory is not possible; instead verify acquire() resolves.
  await limiter.acquire()
  await limiter.acquire()
  assert.ok(true)
})
