import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createServer } from 'node:http'
import http from 'node:http'
import { createFirebaseAdminIdentityMiddleware } from '../src/middleware/firebaseAuthMiddleware.js'
import { createAliExpressRoutes } from '../src/routes/aliExpressRoutes.js'

function makeAdminRepository(admin) {
  return {
    collection: {
      findOne: async (filter) => {
        if (filter.email === admin?.email) return admin
        return null
      },
    },
  }
}

function makeApp({ admin, firebaseIdentity, service }) {
  const db = { collection: () => makeAdminRepository(admin).collection }
  const auth = (req, res, next) => {
    if (firebaseIdentity) req.firebaseIdentity = firebaseIdentity
    next()
  }
  const router = createAliExpressRoutes(db, { firebaseAuth: auth, aliExpressService: service })
  const app = express()
  app.use(express.json())
  app.use('/api/admin/aliexpress', router)
  return app
}

async function start(app) {
  return new Promise((resolve) => {
    const server = createServer(app)
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

async function fetchJson(server, method, path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const address = server.address()
    const url = `http://127.0.0.1:${address.port}${path}`
    const req = http.request(url, { method, headers }, (res) => {
      let data = ''
      res.on('data', (chunk) => { data += chunk })
      res.on('end', () => {
        let parsed = {}
        try { parsed = data.length > 0 ? JSON.parse(data) : {} } catch { parsed = { _raw: data } }
        resolve({ status: res.statusCode, headers: res.headers, body: parsed })
      })
    })
    req.on('error', reject)
    if (body) req.write(JSON.stringify(body))
    req.end()
  })
}

test('firebase admin identity middleware populates req.admin from the MongoDB admin directory', async () => {
  const admin = { _id: { toString: () => 'admin-1' }, email: 'admin@example.com', role: 'SUPER_ADMIN' }
  const repository = makeAdminRepository(admin)
  const middleware = createFirebaseAdminIdentityMiddleware({ adminRepository: repository })

  const req = { firebaseIdentity: { uid: 'firebase-uid', email: 'admin@example.com' } }
  const res = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this }, json(body) { this.body = body } }
  let nextCalled = false
  await middleware(req, res, () => { nextCalled = true })
  assert.equal(nextCalled, true)
  assert.equal(req.admin.id, 'admin-1')
  assert.equal(req.admin.email, 'admin@example.com')
  assert.equal(req.admin.role, 'SUPER_ADMIN')
  assert.ok(req.admin.permissions.includes('aliexpress:read'))
  assert.ok(req.admin.permissions.includes('aliexpress:write'))
  assert.ok(req.admin.permissions.includes('aliexpress:authorize'))
  assert.ok(req.admin.permissions.includes('aliexpress:manage'))
})

test('firebase admin identity middleware rejects an unenrolled Firebase identity', async () => {
  const repository = makeAdminRepository(null)
  const middleware = createFirebaseAdminIdentityMiddleware({ adminRepository: repository })
  const req = { firebaseIdentity: { uid: 'firebase-uid', email: 'customer@example.com' } }
  const res = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this }, json(body) { this.body = body } }
  let nextCalled = false
  await middleware(req, res, () => { nextCalled = true })
  assert.equal(nextCalled, false)
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.error.code, 'ADMIN_NOT_ENROLLED')
})

test('firebase admin identity middleware rejects a missing Firebase identity', async () => {
  const repository = makeAdminRepository({ email: 'admin@example.com' })
  const middleware = createFirebaseAdminIdentityMiddleware({ adminRepository: repository })
  const req = {}
  const res = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this }, json(body) { this.body = body } }
  let nextCalled = false
  await middleware(req, res, () => { nextCalled = true })
  assert.equal(nextCalled, false)
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.error.code, 'AUTHENTICATION_REQUIRED')
})

test('super administrator can read AliExpress status', async () => {
  const service = { getConnectionStatus: async () => ({ status: 'connected', aliexpressAccountId: 'acc_1' }) }
  const superAdmin = { _id: { toString: () => 'admin-1' }, email: 'admin@example.com', role: 'SUPER_ADMIN' }
  const app = makeApp({ admin: superAdmin, firebaseIdentity: { uid: 'u-1', email: 'admin@example.com' }, service })
  const server = await start(app)
  try {
    const res = await fetchJson(server, 'GET', '/api/admin/aliexpress/status')
    assert.equal(res.status, 200)
    assert.equal(res.body.data.status, 'connected')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('administrator without aliexpress:read is denied', async () => {
  const service = { getConnectionStatus: async () => ({ status: 'connected' }) }
  const orderManager = { _id: { toString: () => 'admin-2' }, email: 'manager@example.com', role: 'ORDER_MANAGER' }
  const app = makeApp({ admin: orderManager, firebaseIdentity: { uid: 'u-2', email: 'manager@example.com' }, service })
  const server = await start(app)
  try {
    const res = await fetchJson(server, 'GET', '/api/admin/aliexpress/status')
    assert.equal(res.status, 403)
    assert.equal(res.body.error.code, 'INSUFFICIENT_PERMISSIONS')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('ordinary customer cannot access administrator AliExpress endpoints', async () => {
  const service = { getConnectionStatus: async () => ({ status: 'connected' }) }
  const app = makeApp({ admin: null, firebaseIdentity: { uid: 'customer-uid', email: 'customer@example.com' }, service })
  const server = await start(app)
  try {
    const res = await fetchJson(server, 'GET', '/api/admin/aliexpress/status')
    assert.equal(res.status, 403)
    assert.equal(res.body.error.code, 'ADMIN_NOT_ENROLLED')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
