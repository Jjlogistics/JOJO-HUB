import { test } from 'node:test'
import assert from 'node:assert/strict'
import { csrfMiddleware } from '../src/middleware/csrf.js'

const VALID_ORIGIN = 'http://localhost:5173'
const INVALID_ORIGIN = 'http://evil.com'
const MALICIOUS_REFERER = 'https://jojo-hub.vercel.app.evil.com'

function makeRequest(method, path, headers = {}, cookies = {}) {
  const headerObj = { ...headers }
  if (Object.keys(cookies).length > 0) {
    headerObj.cookie = Object.entries(cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join('; ')
  }
  return {
    method,
    path,
    headers: headerObj,
    cookies,
  }
}

function makeResponse() {
  const chunks = []
  let statusCode = 200
  return {
    status(code) {
      statusCode = code
      return this
    },
    json(body) {
      chunks.push(JSON.stringify(body))
      return this
    },
    get statusCode() { return statusCode },
    get body() { return JSON.parse(chunks.join('')) },
  }
}

async function runMiddleware(env, req) {
  const origEnv = process.env.CORS_ORIGIN
  if (env === undefined) {
    delete process.env.CORS_ORIGIN
  } else {
    process.env.CORS_ORIGIN = env
  }
  const res = makeResponse()
  csrfMiddleware(req, res, () => {})
  process.env.CORS_ORIGIN = origEnv
  return res
}

test('CSRF: valid Origin accepted on protected route', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { origin: VALID_ORIGIN, 'x-csrf-token': 'abc123' }, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 200)
})

test('CSRF: invalid Origin rejected on protected route', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { origin: INVALID_ORIGIN }, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: valid Referer accepted on protected route (no Origin)', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { referer: VALID_ORIGIN, 'x-csrf-token': 'abc123' }, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 200)
})

test('CSRF: malicious prefix Referer rejected', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { referer: MALICIOUS_REFERER }, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: missing Origin and Referer rejected', async () => {
  const req = makeRequest('POST', '/api/auth/logout', {}, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: missing CSRF token cookie rejected on protected route', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { origin: VALID_ORIGIN, 'x-csrf-token': 'abc123' }, {})
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: missing CSRF token header rejected on protected route', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { origin: VALID_ORIGIN }, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: invalid CSRF token rejected (cookie/header mismatch)', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { origin: VALID_ORIGIN, 'x-csrf-token': 'badtoken' }, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: valid CSRF token accepted on protected route', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { origin: VALID_ORIGIN, 'x-csrf-token': 'abc123' }, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 200)
})

test('CSRF: register remains CSRF-token-exempt but requires valid origin', async () => {
  const req = makeRequest('POST', '/api/auth/register', { origin: VALID_ORIGIN }, {})
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 200)
})

test('CSRF: register rejected with invalid origin', async () => {
  const req = makeRequest('POST', '/api/auth/register', { origin: INVALID_ORIGIN }, {})
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: login remains CSRF-token-exempt but requires valid origin', async () => {
  const req = makeRequest('POST', '/api/auth/login', { origin: VALID_ORIGIN }, {})
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 200)
})

test('CSRF: administrator login is token-exempt but requires a valid origin', () => {
  const previousOrigin = process.env.CORS_ORIGIN
  process.env.CORS_ORIGIN = VALID_ORIGIN
  const req = makeRequest('POST', '/api/admin/auth/login', { origin: VALID_ORIGIN }, {})
  const res = makeResponse()
  let passed = false
  try {
    csrfMiddleware(req, res, () => { passed = true })
  } finally {
    if (previousOrigin === undefined) delete process.env.CORS_ORIGIN
    else process.env.CORS_ORIGIN = previousOrigin
  }
  assert.equal(passed, true)
  assert.equal(res.statusCode, 200)
})

test('CSRF: refresh requires valid CSRF token', async () => {
  const req = makeRequest('POST', '/api/auth/refresh', { origin: VALID_ORIGIN, 'x-csrf-token': 'abc123' }, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 200)
})

test('CSRF: refresh rejected without CSRF token', async () => {
  const req = makeRequest('POST', '/api/auth/refresh', { origin: VALID_ORIGIN }, {})
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: multiple allowed origins work correctly', async () => {
  const multiOrigin = 'http://localhost:5173,https://app.example.com'
  const req1 = makeRequest('POST', '/api/auth/logout', { origin: 'http://localhost:5173', 'x-csrf-token': 'abc123' }, { csrfToken: 'abc123' })
  const res1 = await runMiddleware(multiOrigin, req1)
  assert.equal(res1.statusCode, 200)

  const req2 = makeRequest('POST', '/api/auth/logout', { origin: 'https://app.example.com', 'x-csrf-token': 'abc123' }, { csrfToken: 'abc123' })
  const res2 = await runMiddleware(multiOrigin, req2)
  assert.equal(res2.statusCode, 200)

  const req3 = makeRequest('POST', '/api/auth/logout', { origin: INVALID_ORIGIN }, { csrfToken: 'abc123' })
  const res3 = await runMiddleware(multiOrigin, req3)
  assert.equal(res3.statusCode, 403)
})

test('CSRF: empty CORS_ORIGIN fails closed', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { origin: VALID_ORIGIN }, { csrfToken: 'abc123' })
  const res = await runMiddleware('', req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: missing CORS_ORIGIN fails closed', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { origin: VALID_ORIGIN }, { csrfToken: 'abc123' })
  const res = await runMiddleware(undefined, req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: malformed Referer rejected', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { referer: 'not-a-valid-url' }, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 403)
})

test('CSRF: case normalization works correctly', async () => {
  const req = makeRequest('POST', '/api/auth/logout', { origin: 'HTTP://LOCALHOST:5173', 'x-csrf-token': 'abc123' }, { csrfToken: 'abc123' })
  const res = await runMiddleware(VALID_ORIGIN, req)
  assert.equal(res.statusCode, 200)
})

test('CSRF: safe methods pass through without Origin/Referer', async () => {
  for (const method of ['GET', 'HEAD', 'OPTIONS']) {
    const req = makeRequest(method, '/api/auth/me', {}, {})
    const res = await runMiddleware(VALID_ORIGIN, req)
    assert.equal(res.statusCode, 200)
  }
})
