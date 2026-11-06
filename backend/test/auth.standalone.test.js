import { test } from 'node:test'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  signRefreshToken,
  verifyToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
  generateSecureToken,
} from '../src/utils/authTokens.js'

const TEST_SECRET = 'test-access-secret-min-16-chars'
const TEST_REFRESH_SECRET = 'test-refresh-secret-min-16-chars'

// ---------- Password hashing and verification ----------

test('authTokens: correct password verifies against its hash', async () => {
  const hash = await hashPassword('TestPass123!A')
  assert.equal(await verifyPassword('TestPass123!A', hash), true)
})

test('authTokens: incorrect password fails verification', async () => {
  const hash = await hashPassword('TestPass123!A')
  assert.equal(await verifyPassword('WrongPass123!A', hash), false)
})

test('authTokens: two hashes of the same password differ (unique salts)', async () => {
  const hash1 = await hashPassword('TestPass123!A')
  const hash2 = await hashPassword('TestPass123!A')
  assert.notEqual(hash1, hash2)
})

test('authTokens: hashToken produces deterministic SHA256 output', () => {
  const token = 'some-token-value'
  const h1 = hashToken(token)
  const h2 = hashToken(token)
  assert.equal(h1, h2)
  assert.equal(h1.length, 64) // SHA256 hex = 64 chars
})

test('authTokens: generateSecureToken produces unique values', () => {
  const t1 = generateSecureToken()
  const t2 = generateSecureToken()
  assert.notEqual(t1, t2)
  assert.equal(t1.length, 64) // 32 bytes hex = 64 chars
})

// ---------- Access tokens ----------

test('authTokens: valid access token verifies with correct secret', () => {
  const user = { _id: { toString: () => 'user-123' }, role: 'customer' }
  const token = signAccessToken(user, TEST_SECRET)
  const payload = verifyToken(token, TEST_SECRET)
  assert.equal(payload.sub, 'user-123')
  assert.equal(payload.role, 'customer')
  assert.equal(payload.type, 'access')
})

test('authTokens: access token is rejected by refresh-token verification', () => {
  const user = { _id: { toString: () => 'user-123' }, role: 'customer' }
  const token = signAccessToken(user, TEST_SECRET)
  assert.throws(() => verifyRefreshToken(token, TEST_SECRET), /Invalid refresh token/)
})

test('authTokens: access-token verification accepts only access type', () => {
  const token = jwt.sign({ sub: 'user-123', type: 'refresh', jti: 'test-jti' }, TEST_SECRET)
  assert.throws(() => verifyAccessToken(token, TEST_SECRET), /Invalid access token/)
})

test('authTokens: invalid access token is rejected', () => {
  assert.throws(() => verifyToken('not-a-valid-token', TEST_SECRET))
})

test('authTokens: access token signed with wrong secret is rejected', () => {
  const user = { _id: { toString: () => 'user-123' }, role: 'customer' }
  const token = signAccessToken(user, TEST_SECRET)
  assert.throws(() => verifyToken(token, 'wrong-secret-12345678'))
})

test('authTokens: expired access token is rejected', () => {
  const user = { _id: { toString: () => 'user-123' }, role: 'customer' }
  const token = jwtSignExpired(user, TEST_SECRET)
  assert.throws(() => verifyToken(token, TEST_SECRET))
})

test('authTokens: access token contains required claims', () => {
  const user = { _id: { toString: () => 'user-456' }, role: 'admin' }
  const token = signAccessToken(user, TEST_SECRET)
  const payload = verifyToken(token, TEST_SECRET)
  assert.equal(payload.sub, 'user-456')
  assert.equal(payload.role, 'admin')
  assert.ok(payload.exp, 'exp claim should be present')
  assert.ok(payload.iat, 'iat claim should be present')
})

// ---------- Refresh tokens ----------

test('authTokens: valid refresh token verifies', () => {
  const user = { _id: { toString: () => 'user-789' }, role: 'customer' }
  const token = signRefreshToken(user, TEST_REFRESH_SECRET)
  const payload = verifyToken(token, TEST_REFRESH_SECRET)
  assert.equal(payload.sub, 'user-789')
  assert.equal(payload.type, 'refresh')
  assert.ok(payload.jti, 'jti claim should be present')
})

test('authTokens: valid refresh token is accepted by refresh-token verification', () => {
  const user = { _id: { toString: () => 'user-789' }, role: 'customer' }
  const token = signRefreshToken(user, TEST_REFRESH_SECRET)
  const payload = verifyRefreshToken(token, TEST_REFRESH_SECRET)
  assert.equal(payload.type, 'refresh')
  assert.equal(payload.sub, 'user-789')
})

test('authTokens: refresh-token verification rejects missing, incorrect, and malformed type claims', () => {
  const missingType = jwt.sign({ sub: 'user-789', jti: 'test-jti' }, TEST_REFRESH_SECRET, { expiresIn: '7d' })
  const incorrectType = jwt.sign({ sub: 'user-789', type: 'access', jti: 'test-jti' }, TEST_REFRESH_SECRET, { expiresIn: '7d' })
  const missingJti = jwt.sign({ sub: 'user-789', type: 'refresh' }, TEST_REFRESH_SECRET, { expiresIn: '7d' })
  assert.throws(() => verifyRefreshToken(missingType, TEST_REFRESH_SECRET), /Invalid refresh token/)
  assert.throws(() => verifyRefreshToken(incorrectType, TEST_REFRESH_SECRET), /Invalid refresh token/)
  assert.throws(() => verifyRefreshToken(missingJti, TEST_REFRESH_SECRET), /Invalid refresh token/)
})

test('authTokens: expired refresh token is rejected', () => {
  const token = jwt.sign(
    { sub: 'user-789', type: 'refresh', jti: 'expired-jti', exp: Math.floor(Date.now() / 1000) - 60 },
    TEST_REFRESH_SECRET,
  )
  assert.throws(() => verifyRefreshToken(token, TEST_REFRESH_SECRET))
})

test('authTokens: invalid refresh token is rejected', () => {
  assert.throws(() => verifyToken('not-a-refresh-token', TEST_REFRESH_SECRET))
})

test('authTokens: refresh token signed with wrong secret is rejected', () => {
  const user = { _id: { toString: () => 'user-789' }, role: 'customer' }
  const token = signRefreshToken(user, TEST_REFRESH_SECRET)
  assert.throws(() => verifyToken(token, 'wrong-secret-12345678'))
})

test('authTokens: two refresh tokens have unique jti values', () => {
  const user = { _id: { toString: () => 'user-789' }, role: 'customer' }
  const token1 = signRefreshToken(user, TEST_REFRESH_SECRET)
  const token2 = signRefreshToken(user, TEST_REFRESH_SECRET)
  const p1 = verifyToken(token1, TEST_REFRESH_SECRET)
  const p2 = verifyToken(token2, TEST_REFRESH_SECRET)
  assert.notEqual(p1.jti, p2.jti)
})

// Helper to create an expired JWT
function jwtSignExpired(user, secret) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role || 'customer', exp: Math.floor(Date.now() / 1000) - 60 },
    secret,
  )
}

// ---------- Authentication middleware ----------

function makeMiddlewareRequest(method, path, headers = {}, cookies = {}) {
  const headerObj = { ...headers }
  if (Object.keys(cookies).length > 0) {
    headerObj.cookie = Object.entries(cookies)
      .map(([name, value]) => `${name}=${value}`)
      .join('; ')
  }
  return { method, path, headers: headerObj, cookies }
}

function makeMockResponse() {
  let statusCode = 200
  let body = null
  return {
    status(code) {
      statusCode = code
      return this
    },
    json(data) {
      body = data
      return this
    },
    get statusCode() { return statusCode },
    get body() { return body },
  }
}

async function runAuthMiddleware(jwtSecret, req) {
  const { createAuthMiddleware } = await import('../src/middleware/authMiddleware.js')
  const middleware = createAuthMiddleware(jwtSecret)
  const res = makeMockResponse()
  let calledNext = false
  middleware(req, res, () => { calledNext = true })
  return { res, calledNext }
}

test('authMiddleware: missing access token is rejected', async () => {
  const req = makeMiddlewareRequest('POST', '/api/auth/me', {}, {})
  const { res, calledNext } = await runAuthMiddleware(TEST_SECRET, req)
  assert.equal(res.statusCode, 401)
  assert.equal(calledNext, false)
})

test('authMiddleware: invalid access token is rejected', async () => {
  const req = makeMiddlewareRequest('POST', '/api/auth/me', {}, { accessToken: 'invalid.token.here' })
  const { res, calledNext } = await runAuthMiddleware(TEST_SECRET, req)
  assert.equal(res.statusCode, 401)
  assert.equal(calledNext, false)
})

test('authMiddleware: valid access token attaches user identity', async () => {
  const token = jwt.sign({ sub: 'user-abc', role: 'customer', type: 'access' }, TEST_SECRET, { expiresIn: '15m' })
  const req = makeMiddlewareRequest('POST', '/api/auth/me', {}, { accessToken: token })
  const { res, calledNext } = await runAuthMiddleware(TEST_SECRET, req)
  assert.equal(res.statusCode, 200)
  assert.equal(calledNext, true)
})

test('authMiddleware: expired access token is rejected', async () => {
  const token = jwt.sign({ sub: 'user-abc', role: 'customer', type: 'access', exp: Math.floor(Date.now() / 1000) - 60 }, TEST_SECRET)
  const req = makeMiddlewareRequest('POST', '/api/auth/me', {}, { accessToken: token })
  const { res, calledNext } = await runAuthMiddleware(TEST_SECRET, req)
  assert.equal(res.statusCode, 401)
  assert.equal(calledNext, false)
})

test('authMiddleware: token from Authorization header Bearer works', async () => {
  const token = jwt.sign({ sub: 'user-xyz', role: 'admin', type: 'access' }, TEST_SECRET, { expiresIn: '15m' })
  const req = makeMiddlewareRequest('GET', '/api/auth/me', { authorization: `Bearer ${token}` }, {})
  const { res, calledNext } = await runAuthMiddleware(TEST_SECRET, req)
  assert.equal(res.statusCode, 200)
  assert.equal(calledNext, true)
})

// ---------- Admin authorization ----------

function makeAdminMockResponse() {
  let statusCode = 200
  let body = null
  return {
    status(code) {
      statusCode = code
      return this
    },
    json(data) {
      body = data
      return this
    },
    get statusCode() { return statusCode },
    get body() { return body },
  }
}

async function runRequireAdmin(req) {
  const { requireAdmin } = await import('../src/middleware/authMiddleware.js')
  const res = makeAdminMockResponse()
  let calledNext = false
  requireAdmin(req, res, () => { calledNext = true })
  return { res, calledNext }
}

test('authMiddleware: requireAdmin rejects unauthenticated request', async () => {
  const req = { user: undefined }
  const { res, calledNext } = await runRequireAdmin(req)
  assert.equal(res.statusCode, 403)
  assert.equal(calledNext, false)
})

test('authMiddleware: requireAdmin rejects ordinary customer', async () => {
  const req = { user: { id: 'user-1', role: 'customer' } }
  const { res, calledNext } = await runRequireAdmin(req)
  assert.equal(res.statusCode, 403)
  assert.equal(calledNext, false)
})

test('authMiddleware: requireAdmin accepts admin', async () => {
  const req = { user: { id: 'user-1', role: 'admin' } }
  const { res, calledNext } = await runRequireAdmin(req)
  assert.equal(res.statusCode, 200)
  assert.equal(calledNext, true)
})

test('authMiddleware: requireAdmin accepts catalogAdmin', async () => {
  const req = { user: { id: 'user-1', role: 'catalogAdmin' } }
  const { res, calledNext } = await runRequireAdmin(req)
  assert.equal(res.statusCode, 200)
  assert.equal(calledNext, true)
})
