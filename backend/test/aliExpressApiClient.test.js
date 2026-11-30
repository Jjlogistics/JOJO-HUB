import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAliExpressApiClient, generateSignature, classifyError } from '../src/services/aliExpressApiClient.js'

test('apiClient GET request normalizes response', async () => {
  const captured = {}
  globalThis.fetch = async (url, opts) => {
    captured.url = url
    captured.opts = opts
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        aliexpress_ds_text_search_response: {
          products: [{ itemId: '1', title: 'Test' }],
        },
      }),
    }
  }
  const client = createAliExpressApiClient({
    baseUrl: 'https://api-sg.aliexpress.com',
    appKey: 'key',
    appSecret: 'secret',
    accessToken: 'token',
  })
  const result = await client.request({
    method: 'GET',
    apiName: 'aliexpress.ds.text.search',
    params: { keyWord: 'widget' },
  })
  assert.ok(captured.url.includes('/gw'))
  assert.ok(captured.url.includes('sign='))
  assert.equal(result.data[0].itemId, '1')
})

test('apiClient POST request sends form body', async () => {
  const captured = {}
  globalThis.fetch = async (url, opts) => {
    captured.url = url
    captured.opts = opts
    captured.body = opts.body
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ auth_token_create_response: { access_token: 'tok' } }),
    }
  }
  const client = createAliExpressApiClient({
    baseUrl: 'https://api-sg.aliexpress.com',
    appKey: 'key',
    appSecret: 'secret',
  })
  await client.request({
    method: 'POST',
    apiName: 'aliexpress.ds.text.search',
    params: { keyWord: 'widget' },
    requiresToken: false,
  })
  assert.equal(captured.opts.method, 'POST')
  assert.ok(captured.body.includes('sign='))
})

test('apiClient throws on invalid JSON', async () => {
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    text: async () => 'not json',
  })
  const client = createAliExpressApiClient({
    baseUrl: 'https://api-sg.aliexpress.com',
    appKey: 'key',
    appSecret: 'secret',
  })
  await assert.rejects(
    client.request({ method: 'GET', apiName: 'aliexpress.ds.text.search', params: {} }),
    /invalid JSON/
  )
})

test('apiClient throws on API error response', async () => {
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({
      error_response: { code: '400', msg: 'Invalid parameter' },
    }),
  })
  const client = createAliExpressApiClient({
    baseUrl: 'https://api-sg.aliexpress.com',
    appKey: 'key',
    appSecret: 'secret',
  })
  await assert.rejects(
    client.request({ method: 'GET', apiName: 'aliexpress.ds.text.search', params: {} }),
    /Invalid parameter/
  )
})

test('classifyError identifies rate-limited errors', () => {
  const err = { status: 429 }
  const classified = classifyError(err)
  assert.equal(classified.retryable, true)
})

test('classifyError identifies timeout errors', () => {
  const err = { name: 'AbortError' }
  const classified = classifyError(err)
  assert.equal(classified.code, 'ALIEXPRESS_TIMEOUT')
  assert.equal(classified.retryable, true)
})

test('generateSignature output is uppercase hex', () => {
  const sig = generateSignature('secret', { a: '1', b: '2' })
  assert.equal(/^[0-9A-F]{64}$/.test(sig), true)
})
