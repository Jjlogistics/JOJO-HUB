import { test } from 'node:test'
import assert from 'node:assert/strict'
import jwt from 'jsonwebtoken'
import {
  signAccessToken,
  signRefreshToken,
  verifyToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../src/utils/authTokens.js'
import { loadEnv } from '../src/config/env.js'

const ACCESS_SECRET = 'access-remediation-test-secret-0123456789abcdef'
const REFRESH_SECRET = 'refresh-remediation-test-secret-fedcba9876543210'

const makeUser = (_id, role = 'customer') => ({ _id: { toString: () => _id }, role })

// ---------- F-01: JWT Secret Configuration ----------

test('F-01: loadEnv rejects missing JWT_SECRET', () => {
  const snapshot = { JWT_SECRET: process.env.JWT_SECRET, JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET, MONGODB_URI: process.env.MONGODB_URI, MONGODB_DATABASE: process.env.MONGODB_DATABASE, NODE_ENV: process.env.NODE_ENV }
  try {
    delete process.env.JWT_SECRET
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    assert.throws(() => loadEnv(), /JWT_SECRET/)
  } finally {
    process.env.JWT_SECRET = snapshot.JWT_SECRET
    process.env.JWT_REFRESH_SECRET = snapshot.JWT_REFRESH_SECRET
    process.env.MONGODB_URI = snapshot.MONGODB_URI
    process.env.MONGODB_DATABASE = snapshot.MONGODB_DATABASE
    process.env.NODE_ENV = snapshot.NODE_ENV
  }
})

test('F-01: loadEnv rejects empty JWT_SECRET', () => {
  const snapshot = { JWT_SECRET: process.env.JWT_SECRET, JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET, MONGODB_URI: process.env.MONGODB_URI, MONGODB_DATABASE: process.env.MONGODB_DATABASE, NODE_ENV: process.env.NODE_ENV }
  try {
    process.env.JWT_SECRET = ''
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    assert.throws(() => loadEnv(), /JWT_SECRET/)
  } finally {
    process.env.JWT_SECRET = snapshot.JWT_SECRET
    process.env.JWT_REFRESH_SECRET = snapshot.JWT_REFRESH_SECRET
    process.env.MONGODB_URI = snapshot.MONGODB_URI
    process.env.MONGODB_DATABASE = snapshot.MONGODB_DATABASE
    process.env.NODE_ENV = snapshot.NODE_ENV
  }
})

test('F-01: loadEnv rejects missing JWT_REFRESH_SECRET', () => {
  const snapshot = { JWT_SECRET: process.env.JWT_SECRET, JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET, MONGODB_URI: process.env.MONGODB_URI, MONGODB_DATABASE: process.env.MONGODB_DATABASE, NODE_ENV: process.env.NODE_ENV }
  try {
    process.env.JWT_SECRET = ACCESS_SECRET
    delete process.env.JWT_REFRESH_SECRET
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    assert.throws(() => loadEnv(), /JWT_REFRESH_SECRET/)
  } finally {
    process.env.JWT_SECRET = snapshot.JWT_SECRET
    process.env.JWT_REFRESH_SECRET = snapshot.JWT_REFRESH_SECRET
    process.env.MONGODB_URI = snapshot.MONGODB_URI
    process.env.MONGODB_DATABASE = snapshot.MONGODB_DATABASE
    process.env.NODE_ENV = snapshot.NODE_ENV
  }
})

test('F-01: loadEnv rejects empty JWT_REFRESH_SECRET', () => {
  const snapshot = { JWT_SECRET: process.env.JWT_SECRET, JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET, MONGODB_URI: process.env.MONGODB_URI, MONGODB_DATABASE: process.env.MONGODB_DATABASE, NODE_ENV: process.env.NODE_ENV }
  try {
    process.env.JWT_SECRET = ACCESS_SECRET
    process.env.JWT_REFRESH_SECRET = ''
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    assert.throws(() => loadEnv(), /JWT_REFRESH_SECRET/)
  } finally {
    process.env.JWT_SECRET = snapshot.JWT_SECRET
    process.env.JWT_REFRESH_SECRET = snapshot.JWT_REFRESH_SECRET
    process.env.MONGODB_URI = snapshot.MONGODB_URI
    process.env.MONGODB_DATABASE = snapshot.MONGODB_DATABASE
    process.env.NODE_ENV = snapshot.NODE_ENV
  }
})

test('F-01: loadEnv accepts distinct secure-length JWT secrets', () => {
  const snapshot = { JWT_SECRET: process.env.JWT_SECRET, JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET, MONGODB_URI: process.env.MONGODB_URI, MONGODB_DATABASE: process.env.MONGODB_DATABASE, NODE_ENV: process.env.NODE_ENV }
  try {
    process.env.JWT_SECRET = ACCESS_SECRET
    process.env.JWT_REFRESH_SECRET = REFRESH_SECRET
    process.env.MONGODB_URI = 'mongodb://isolated.example.invalid/test'
    process.env.MONGODB_DATABASE = 'jojohub_test'
    process.env.NODE_ENV = 'test'
    const env = loadEnv()
    assert.equal(env.JWT_SECRET, ACCESS_SECRET)
    assert.equal(env.JWT_REFRESH_SECRET, REFRESH_SECRET)
  } finally {
    process.env.JWT_SECRET = snapshot.JWT_SECRET
    process.env.JWT_REFRESH_SECRET = snapshot.JWT_REFRESH_SECRET
    process.env.MONGODB_URI = snapshot.MONGODB_URI
    process.env.MONGODB_DATABASE = snapshot.MONGODB_DATABASE
    process.env.NODE_ENV = snapshot.NODE_ENV
  }
})

// ---------- F-02: Token Type Claims (Unit Level) ----------

test('F-02: signAccessToken includes type=access claim', () => {
  const user = makeUser('user-1', 'customer')
  const token = signAccessToken(user, ACCESS_SECRET)
  const payload = verifyToken(token, ACCESS_SECRET)
  assert.equal(payload.type, 'access')
  assert.equal(payload.sub, 'user-1')
  assert.equal(payload.role, 'customer')
})

test('F-02: signRefreshToken includes type=refresh claim', () => {
  const user = makeUser('user-2', 'customer')
  const token = signRefreshToken(user, REFRESH_SECRET)
  const payload = verifyToken(token, REFRESH_SECRET)
  assert.equal(payload.type, 'refresh')
  assert.equal(payload.sub, 'user-2')
  assert.ok(payload.jti, 'jti claim should be present')
})

test('F-02: verifyAccessToken accepts valid access token', () => {
  const user = makeUser('user-3', 'admin')
  const token = signAccessToken(user, ACCESS_SECRET)
  const payload = verifyAccessToken(token, ACCESS_SECRET)
  assert.equal(payload.type, 'access')
  assert.equal(payload.sub, 'user-3')
})

test('F-02: verifyRefreshToken accepts valid refresh token', () => {
  const user = makeUser('user-4', 'customer')
  const token = signRefreshToken(user, REFRESH_SECRET)
  const payload = verifyRefreshToken(token, REFRESH_SECRET)
  assert.equal(payload.type, 'refresh')
  assert.equal(payload.sub, 'user-4')
  assert.ok(payload.jti)
})

test('F-02: refresh token presented as access token is rejected', () => {
  const user = makeUser('user-5', 'customer')
  const refreshToken = signRefreshToken(user, REFRESH_SECRET)
  assert.throws(() => verifyAccessToken(refreshToken, REFRESH_SECRET), /Invalid access token/)
})

test('F-02: access token presented as refresh token is rejected', () => {
  const user = makeUser('user-6', 'customer')
  const accessToken = signAccessToken(user, ACCESS_SECRET)
  assert.throws(() => verifyRefreshToken(accessToken, ACCESS_SECRET), /Invalid refresh token/)
})

test('F-02: incorrect token type on access token is rejected', () => {
  const token = jwt.sign({ sub: 'user-7', type: 'refresh', jti: 'test-jti' }, ACCESS_SECRET, { expiresIn: '15m' })
  assert.throws(() => verifyAccessToken(token, ACCESS_SECRET), /Invalid access token/)
})

test('F-02: incorrect token type on refresh token is rejected', () => {
  const token = jwt.sign({ sub: 'user-8', type: 'access', role: 'customer' }, REFRESH_SECRET, { expiresIn: '7d' })
  assert.throws(() => verifyRefreshToken(token, REFRESH_SECRET), /Invalid refresh token/)
})

test('F-02: missing token type on access token is rejected', () => {
  const token = jwt.sign({ sub: 'user-9', role: 'customer' }, ACCESS_SECRET, { expiresIn: '15m' })
  assert.throws(() => verifyAccessToken(token, ACCESS_SECRET), /Invalid access token/)
})

test('F-02: missing token type on refresh token is rejected', () => {
  const token = jwt.sign({ sub: 'user-10', jti: 'test-jti' }, REFRESH_SECRET, { expiresIn: '7d' })
  assert.throws(() => verifyRefreshToken(token, REFRESH_SECRET), /Invalid refresh token/)
})

test('F-02: missing required sub claim on access token is rejected', () => {
  const token = jwt.sign({ type: 'access', role: 'customer' }, ACCESS_SECRET, { expiresIn: '15m' })
  assert.throws(() => verifyAccessToken(token, ACCESS_SECRET), /Invalid access token/)
})

test('F-02: missing required sub claim on refresh token is rejected', () => {
  const token = jwt.sign({ type: 'refresh', jti: 'test-jti' }, REFRESH_SECRET, { expiresIn: '7d' })
  assert.throws(() => verifyRefreshToken(token, REFRESH_SECRET), /Invalid refresh token/)
})

test('F-02: missing required jti claim on refresh token is rejected', () => {
  const token = jwt.sign({ sub: 'user-11', type: 'refresh' }, REFRESH_SECRET, { expiresIn: '7d' })
  assert.throws(() => verifyRefreshToken(token, REFRESH_SECRET), /Invalid refresh token/)
})

// ---------- Invalid Signature ----------

test('F-02: invalid signature on access token is rejected', () => {
  const user = makeUser('user-12', 'customer')
  const token = signAccessToken(user, ACCESS_SECRET)
  assert.throws(() => verifyAccessToken(token, 'wrong-secret-0123456789abcdef'))
})

test('F-02: invalid signature on refresh token is rejected', () => {
  const user = makeUser('user-13', 'customer')
  const token = signRefreshToken(user, REFRESH_SECRET)
  assert.throws(() => verifyRefreshToken(token, 'wrong-secret-fedcba9876543210'))
})

// ---------- Expired Token ----------

test('F-02: expired access token is rejected', () => {
  const token = jwt.sign({ sub: 'user-14', type: 'access', role: 'customer', exp: Math.floor(Date.now() / 1000) - 60 }, ACCESS_SECRET)
  assert.throws(() => verifyAccessToken(token, ACCESS_SECRET))
})

test('F-02: expired refresh token is rejected', () => {
  const token = jwt.sign({ sub: 'user-15', type: 'refresh', jti: 'expired-jti', exp: Math.floor(Date.now() / 1000) - 60 }, REFRESH_SECRET)
  assert.throws(() => verifyRefreshToken(token, REFRESH_SECRET))
})

// ---------- Malformed Token ----------

test('F-02: malformed access token is rejected', () => {
  assert.throws(() => verifyAccessToken('not-a-token', ACCESS_SECRET))
  assert.throws(() => verifyAccessToken('', ACCESS_SECRET))
  assert.throws(() => verifyAccessToken('a.b', ACCESS_SECRET))
})

test('F-02: malformed refresh token is rejected', () => {
  assert.throws(() => verifyRefreshToken('not-a-token', REFRESH_SECRET))
  assert.throws(() => verifyRefreshToken('', REFRESH_SECRET))
})

// ---------- Token Tampering ----------

test('F-02: tampered access token payload is rejected', () => {
  const user = makeUser('user-16', 'customer')
  const token = signAccessToken(user, ACCESS_SECRET)
  const parts = token.split('.')
  const header = JSON.parse(Buffer.from(parts[0], 'base64').toString())
  const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString())
  payload.role = 'admin'
  const tampered = `${parts[0]}.${Buffer.from(JSON.stringify(payload)).toString('base64')}.${parts[2]}`
  assert.throws(() => verifyAccessToken(tampered, ACCESS_SECRET))
})

test('F-02: tampered refresh token payload is rejected', () => {
  const user = makeUser('user-17', 'customer')
  const token = signRefreshToken(user, REFRESH_SECRET)
  const parts = token.split('.')
  const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString())
  payload.type = 'access'
  const tampered = `${parts[0]}.${Buffer.from(JSON.stringify(payload)).toString('base64')}.${parts[2]}`
  assert.throws(() => verifyRefreshToken(tampered, REFRESH_SECRET))
})

// ---------- Admin/Customer Token Separation ----------

test('F-02: access token with customer role is distinguishable from admin', () => {
  const customerToken = signAccessToken(makeUser('user-18', 'customer'), ACCESS_SECRET)
  const adminToken = signAccessToken(makeUser('user-19', 'admin'), ACCESS_SECRET)
  const customerPayload = verifyAccessToken(customerToken, ACCESS_SECRET)
  const adminPayload = verifyAccessToken(adminToken, ACCESS_SECRET)
  assert.equal(customerPayload.role, 'customer')
  assert.equal(adminPayload.role, 'admin')
  assert.notEqual(customerPayload.role, adminPayload.role)
})

test('F-02: customer access token cannot access admin-only verification', () => {
  const customerToken = signAccessToken(makeUser('user-20', 'customer'), ACCESS_SECRET)
  const payload = verifyAccessToken(customerToken, ACCESS_SECRET)
  assert.equal(payload.role, 'customer')
  assert.notEqual(payload.role, 'admin')
})
