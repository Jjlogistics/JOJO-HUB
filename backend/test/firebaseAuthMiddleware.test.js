import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createFirebaseAuthMiddleware } from '../src/middleware/firebaseAuthMiddleware.js'
import jwt from 'jsonwebtoken'

function createMock(reqOverrides = {}) {
  let verifyCalls = 0
  let getUserCalls = 0
  let verifyToken
  let userRecord

  const auth = {
    async verifyIdToken(token, checkRevoked) {
      verifyCalls++
      verifyToken(token, checkRevoked)
      if (verifyToken.error) throw verifyToken.error
      return verifyToken.result
    },
    async getUser(uid) {
      getUserCalls++
      if (verifyToken.userError) throw verifyToken.userError
      return userRecord
    },
  }
  const app = { name: 'mock-app' }
  const admin = {
    app() {
      return app
    },
    auth() {
      return auth
    },
  }
  verifyToken = () => {}
  verifyToken.result = {
    uid: 'firebase-user-1',
    aud: 'jojo-hub-sandbox',
    iss: 'https://securetoken.google.com/jojo-hub-sandbox',
    email: 'User@Example.com',
    email_verified: true,
  }
  userRecord = {
    uid: 'firebase-user-1',
    email: 'User@Example.com',
    emailVerified: true,
    disabled: false,
  }

  const req = {
    headers: { authorization: 'Bearer valid-token' },
    ...reqOverrides,
  }
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      return this
    },
  }

  return {
    req,
    res,
    auth,
    admin,
    verifyState: () => ({ verifyCalls, getUserCalls }),
    setVerify(fn) { verifyToken = fn },
    setVerifyResult(result) { verifyToken.result = result },
    setVerifyError(error) { verifyToken.error = error },
    setUserError(error) { verifyToken.userError = error },
    setUserRecord(record) { userRecord = record },
  }
}

function middleware(mock, initializeOverride) {
  return createFirebaseAuthMiddleware({
    initialize: initializeOverride || (() => ({
      admin: mock.admin,
      projectId: 'jojo-hub-sandbox',
    })),
  })
}

async function invoke(mock, initializeOverride) {
  let nextCalls = 0
  await middleware(mock, initializeOverride)(mock.req, mock.res, () => { nextCalls++ })
  return nextCalls
}

test('Firebase middleware rejects missing Authorization header', async () => {
  const mock = createMock()
  delete mock.req.headers.authorization
  const nextCalls = await invoke(mock)
  assert.equal(nextCalls, 0)
  assert.equal(mock.res.statusCode, 401)
  assert.equal(mock.res.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('Firebase middleware rejects malformed Bearer header', async () => {
  const mock = createMock()
  mock.req.headers.authorization = 'Basic abc'
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'AUTH_HEADER_MALFORMED')
})

test('Firebase middleware rejects empty token', async () => {
  const mock = createMock()
  mock.req.headers.authorization = 'Bearer '
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'AUTH_HEADER_MALFORMED')
})

test('Firebase middleware rejects invalid token', async () => {
  const mock = createMock()
  mock.setVerify(() => {})
  mock.setVerifyError({ code: 'auth/id-token-invalid', message: 'invalid' })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_TOKEN_INVALID')
})

test('Firebase middleware rejects expired token', async () => {
  const mock = createMock()
  mock.setVerifyError({ code: 'auth/id-token-expired', message: 'expired' })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_TOKEN_EXPIRED')
})

test('Firebase middleware rejects revoked token', async () => {
  const mock = createMock()
  mock.setVerifyError({ code: 'auth/id-token-revoked', message: 'revoked' })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_TOKEN_REVOKED')
})

test('Firebase middleware rejects missing UID', async () => {
  const mock = createMock()
  mock.setVerifyResult({ ...mock.verifyToken?.result, uid: '' })
  mock.setVerify(() => {})
  mock.setVerifyResult({
    uid: '',
    aud: 'jojo-hub-sandbox',
    iss: 'https://securetoken.google.com/jojo-hub-sandbox',
    email: 'User@Example.com',
    email_verified: true,
  })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_UID_MISSING')
})

test('Firebase middleware rejects missing email', async () => {
  const mock = createMock()
  mock.setVerify(() => {})
  mock.setVerifyResult({
    uid: 'firebase-user-1',
    aud: 'jojo-hub-sandbox',
    iss: 'https://securetoken.google.com/jojo-hub-sandbox',
    email: '',
    email_verified: true,
  })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_EMAIL_MISSING')
})

test('Firebase middleware rejects invalid email', async () => {
  const mock = createMock()
  mock.setVerify(() => {})
  mock.setVerifyResult({
    uid: 'firebase-user-1',
    aud: 'jojo-hub-sandbox',
    iss: 'https://securetoken.google.com/jojo-hub-sandbox',
    email: 'bad',
    email_verified: true,
  })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_EMAIL_INVALID')
})

test('Firebase middleware rejects unverified email', async () => {
  const mock = createMock()
  mock.setVerify(() => {})
  mock.setVerifyResult({
    uid: 'firebase-user-1',
    aud: 'jojo-hub-sandbox',
    iss: 'https://securetoken.google.com/jojo-hub-sandbox',
    email: 'User@Example.com',
    email_verified: false,
  })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_EMAIL_UNVERIFIED')
})

test('Firebase middleware rejects Firebase user not found', async () => {
  const mock = createMock()
  mock.setVerifyError(null)
  mock.setUserError({ code: 'auth/user-not-found' })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_USER_NOT_FOUND')
})

test('Firebase middleware rejects disabled Firebase user', async () => {
  const mock = createMock()
  mock.setUserRecord({
    uid: 'firebase-user-1',
    email: 'User@Example.com',
    emailVerified: true,
    disabled: true,
  })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_USER_DISABLED')
})

test('Firebase middleware rejects email mismatch between token and current Firebase user', async () => {
  const mock = createMock()
  mock.setUserRecord({
    uid: 'firebase-user-1',
    email: 'different@example.com',
    emailVerified: true,
    disabled: false,
  })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_EMAIL_MISMATCH')
})

test('Firebase middleware succeeds and establishes isolated Firebase identity context', async () => {
  const mock = createMock()
  const nextCalls = await invoke(mock)
  assert.equal(nextCalls, 1)
  assert.equal(mock.req.auth.type, 'firebase')
  assert.equal(mock.req.auth.subjectId, 'firebase-user-1')
  assert.equal(mock.req.firebaseIdentity.emailNormalized, 'user@example.com')
  assert.equal(mock.req.firebaseIdentity.emailVerified, true)
  assert.equal(Object.hasOwn(mock.req, 'user'), false)
})

test('Firebase catalog admin access requires both the verified token claim and current Firebase claim', async () => {
  const mock = createMock()
  mock.setVerifyResult({
    uid: 'firebase-user-1',
    aud: 'jojo-hub-sandbox',
    iss: 'https://securetoken.google.com/jojo-hub-sandbox',
    email: 'User@Example.com',
    email_verified: true,
    catalogAdmin: true,
  })
  mock.setUserRecord({
    uid: 'firebase-user-1',
    email: 'User@Example.com',
    emailVerified: true,
    disabled: false,
    customClaims: { catalogAdmin: true },
  })
  await invoke(mock)
  assert.equal(mock.req.firebaseIdentity.catalogAdmin, true)

  const staleClaim = createMock()
  staleClaim.setVerifyResult({
    uid: 'firebase-user-1',
    aud: 'jojo-hub-sandbox',
    iss: 'https://securetoken.google.com/jojo-hub-sandbox',
    email: 'User@Example.com',
    email_verified: true,
    catalogAdmin: true,
  })
  await invoke(staleClaim)
  assert.equal(staleClaim.req.firebaseIdentity.catalogAdmin, false)
})

test('Firebase middleware rejects invalid audience and issuer claims', async () => {
  const mock = createMock()
  mock.setVerify(() => {})
  mock.setVerifyResult({
    uid: 'firebase-user-1',
    aud: 'wrong-project',
    iss: 'https://securetoken.google.com/jojo-hub-sandbox',
    email: 'User@Example.com',
    email_verified: true,
  })
  await invoke(mock)
  assert.equal(mock.res.body.error.code, 'FIREBASE_AUDIENCE_INVALID')

  const issuerMock = createMock()
  issuerMock.setVerify(() => {})
  issuerMock.setVerifyResult({
    uid: 'firebase-user-1',
    aud: 'jojo-hub-sandbox',
    iss: 'https://securetoken.google.com/wrong-project',
    email: 'User@Example.com',
    email_verified: true,
  })
  await invoke(issuerMock)
  assert.equal(issuerMock.res.body.error.code, 'FIREBASE_ISSUER_INVALID')
})

test('Firebase middleware fails closed when Firebase Admin is unavailable', async () => {
  const mock = createMock()
  await invoke(mock, () => { throw new Error('unavailable') })
  assert.equal(mock.res.statusCode, 503)
  assert.equal(mock.res.body.error.code, 'FIREBASE_ADMIN_UNAVAILABLE')
})

test('Firebase middleware does not overwrite an existing identity context', async () => {
  const mock = createMock({ auth: { type: 'legacy', subjectId: 'legacy-user' }, user: { id: 'legacy-user' } })
  await invoke(mock)
  assert.equal(mock.res.statusCode, 409)
  assert.equal(mock.res.body.error.code, 'AUTHENTICATION_CONTEXT_EXISTS')
  assert.equal(mock.req.user.id, 'legacy-user')
})

test('Firebase middleware performs no Express JWT verification or fallback', async () => {
  const mock = createMock()
  mock.req.headers.authorization = 'Bearer eyJhbGciOiJIUzI1NiJ9.legacy.signature'
  mock.setVerifyError({ code: 'auth/id-token-invalid', message: 'invalid' })
  const legacyVerify = jwt.verify
  let jwtVerifyCalled = false
  jwt.verify = () => { jwtVerifyCalled = true; return { sub: 'legacy' } }
  try {
    await invoke(mock)
  } finally {
    jwt.verify = legacyVerify
  }
  assert.equal(jwtVerifyCalled, false)
  assert.equal(mock.res.body.error.code, 'FIREBASE_TOKEN_INVALID')
})

test('Firebase middleware verification has no MongoDB or provisioning dependency', async () => {
  const mock = createMock()
  const nextCalls = await invoke(mock)
  assert.equal(nextCalls, 1)
  assert.equal(Object.hasOwn(mock.req.firebaseIdentity, 'mongoUserId'), false)
})
