import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createAdminAuthMiddleware } from '../src/middleware/rbacMiddleware.js'
import { createAdminAuthController } from '../src/controllers/adminAuthController.js'
import { hashToken, signAccessToken, signRefreshToken } from '../src/utils/authTokens.js'

const SECRET = 'admin-cookie-isolation-test-secret'

test('admin middleware authenticates only the separate admin access cookie', () => {
  const token = signAccessToken({
    _id: 'admin-1',
    role: 'ADMIN',
    email: 'admin@example.com',
    permissions: ['products:read'],
  }, SECRET)
  const middleware = createAdminAuthMiddleware(SECRET)
  const req = { headers: {}, cookies: { accessToken: 'customer-token', adminAccessToken: token } }
  let nextCalled = false

  middleware(req, { status() { return this }, json() {} }, () => { nextCalled = true })

  assert.equal(nextCalled, true)
  assert.deepEqual(req.admin.permissions, ['products:read'])
})

test('admin middleware does not accept a customer access cookie', () => {
  const token = signAccessToken({ _id: 'admin-1', role: 'ADMIN' }, SECRET)
  const middleware = createAdminAuthMiddleware(SECRET)
  const req = { headers: {}, cookies: { accessToken: token } }
  let statusCode
  let nextCalled = false
  const res = {
    status(code) { statusCode = code; return this },
    json() {},
  }

  middleware(req, res, () => { nextCalled = true })

  assert.equal(statusCode, 401)
  assert.equal(nextCalled, false)
})

test('admin refresh rotates the admin refresh cookie without replacing customer cookies', async () => {
  const refreshSecret = `${SECRET}-refresh`
  const refreshToken = signRefreshToken({ _id: 'admin-1' }, refreshSecret)
  const admin = {
    _id: { toString: () => 'admin-1' },
    email: 'admin@example.com',
    role: 'ADMIN',
    refreshTokens: [hashToken(refreshToken)],
  }
  const cookieNames = []
  const controller = createAdminAuthController({
    jwtSecret: SECRET,
    jwtRefreshSecret: refreshSecret,
    adminRepository: {
      collection: { updateOne: async () => ({ modifiedCount: 1 }) },
      findById: async () => admin,
    },
  })
  const req = { cookies: { adminRefreshToken: refreshToken } }
  const res = {
    cookie(name, value, options) {
      cookieNames.push({ name, value, options })
      return this
    },
    status() { return this },
    json(body) { this.body = body; return this },
  }

  await controller.refresh(req, res)

  assert.deepEqual(cookieNames.map(({ name }) => name), ['adminAccessToken', 'adminRefreshToken'])
  assert.equal(cookieNames[0].options.httpOnly, true)
  assert.equal(cookieNames[1].options.httpOnly, true)
  assert.equal(res.body.accessToken, cookieNames[0].value)
})
