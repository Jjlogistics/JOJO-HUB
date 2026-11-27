import { test } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import { createFirebaseAuthMiddleware, requireFirebaseCatalogAdmin } from '../src/middleware/firebaseAuthMiddleware.js'
import { createAdminCatalogRoutes } from '../src/routes/adminCatalogRoutes.js'

async function withServer(app, run) {
  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer))
  })
  try {
    await run(`http://127.0.0.1:${server.address().port}`)
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  }
}

function mockFirebase({ tokenClaims = {}, userClaims = {} } = {}) {
  const projectId = 'jojo-hub-sandbox'
  const admin = {
    app: () => ({ name: 'test' }),
    auth: () => ({
      async verifyIdToken() {
        return {
          uid: 'user-1',
          aud: projectId,
          iss: `https://securetoken.google.com/${projectId}`,
          email: 'user@example.com',
          email_verified: true,
          ...tokenClaims,
        }
      },
      async getUser() {
        return {
          uid: 'user-1',
          email: 'user@example.com',
          emailVerified: true,
          disabled: false,
          customClaims: { ...userClaims },
        }
      },
    }),
  }
  return { initialize: () => ({ admin, projectId }) }
}

test('requireFirebaseCatalogAdmin rejects missing verified identity', async () => {
  const req = {}
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this }, json(b) { this.body = b; return this } }
  let next = 0
  requireFirebaseCatalogAdmin(req, res, () => { next++ })
  assert.equal(next, 0)
  assert.equal(res.statusCode, 403)
  assert.equal(res.body.error.code, 'CATALOG_ADMIN_REQUIRED')
})

test('authenticated customer without catalogAdmin claim is rejected', async () => {
  let repoCalled = false
  const productRepository = { async findAll() { repoCalled = true; return [] }, collection: { async countDocuments() { return 0 } } }
  const app = express()
  app.use('/api/admin/catalog', createAdminCatalogRoutes(null, {
    authenticate: createFirebaseAuthMiddleware(mockFirebase()),
    productRepository,
  }))
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/api/admin/catalog/products`, {
      headers: { authorization: 'Bearer valid' },
    })
    assert.equal(response.status, 403)
    const body = await response.json()
    assert.equal(body.error.code, 'CATALOG_ADMIN_REQUIRED')
  })
  assert.equal(repoCalled, false)
})

test('customer cannot become admin by supplying role:admin in request data', async () => {
  let repoCalled = false
  const productRepository = { async findAll() { repoCalled = true; return [] }, collection: { async countDocuments() { return 0 } } }
  const app = express()
  app.use('/api/admin/catalog', createAdminCatalogRoutes(null, {
    authenticate: createFirebaseAuthMiddleware(mockFirebase()),
    productRepository,
  }))
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/api/admin/catalog/products?page=1&limit=20&role=admin`, {
      method: 'GET',
      headers: { authorization: 'Bearer valid', 'x-role': 'admin' },
    })
    assert.equal(response.status, 403)
  })
  assert.equal(repoCalled, false)
})

test('valid Firebase catalogAdmin custom claim in token and current user permits access', async () => {
  const productRepository = {
    async findAll() { return [{ id: 'p1', name: 'P' }] },
    collection: { async countDocuments() { return 1 } },
  }
  const app = express()
  app.use('/api/admin/catalog', createAdminCatalogRoutes(null, {
    authenticate: createFirebaseAuthMiddleware(mockFirebase({ tokenClaims: { catalogAdmin: true }, userClaims: { catalogAdmin: true } })),
    productRepository,
  }))
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/api/admin/catalog/products`, {
      headers: { authorization: 'Bearer valid' },
    })
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.pagination.total, 1)
  })
})

test('MongoDB admins records do not grant admin authorization (no admin repo consulted)', async () => {
  const calls = { adminRepo: 0, productRepo: 0 }
  const adminRepository = { async findByEmail() { calls.adminRepo++; return { role: 'admin', active: true } } }
  const productRepository = {
    async findAll() { calls.productRepo++; return [] },
    collection: { async countDocuments() { return 0 } },
  }
  const app = express()
  app.use('/api/admin/catalog', createAdminCatalogRoutes(null, {
    authenticate: createFirebaseAuthMiddleware(mockFirebase()),
    authorize: requireFirebaseCatalogAdmin,
    productRepository,
  }))
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/api/admin/catalog/products`, {
      headers: { authorization: 'Bearer valid' },
    })
    assert.equal(response.status, 403)
  })
  assert.equal(calls.adminRepo, 0)
  assert.equal(calls.productRepo, 0)
  assert.ok(adminRepository)
})

test('unauthenticated admin catalog request is rejected before authorization/repo access', async () => {
  let repoCalled = false
  const productRepository = { async findAll() { repoCalled = true; return [] }, collection: { async countDocuments() { return 0 } } }
  const app = express()
  app.use('/api/admin/catalog', createAdminCatalogRoutes(null, {
    authenticate: createFirebaseAuthMiddleware(mockFirebase()),
    productRepository,
  }))
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/api/admin/catalog/products`)
    assert.equal(response.status, 401)
  })
  assert.equal(repoCalled, false)
})
