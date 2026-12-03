import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Router } from 'express'
import jwt from 'jsonwebtoken'
import {
  connectTestDb,
  cleanupTestUsers,
  generateIdentity,
  startBackend,
  createClient,
  verifyTestEmail,
} from './authHarness.js'
import { requireAdmin } from '../src/middleware/authMiddleware.js'
import { notFoundHandler, errorHandler } from '../src/middleware/errorHandler.js'

const emails = []

// Populate req.user from the access token cookie so requireAdmin can authorize.
function populateUser(req, res, next) {
  const token = req.cookies?.accessToken
  if (token) {
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET)
      req.user = { id: payload.sub, role: payload.role }
    } catch {}
  }
  next()
}

async function setup() {
  const { client, db } = await connectTestDb()
  const backend = await startBackend({ port: 0 })
  const clientHttp = createClient(backend.baseUrl)

  // Temporary admin-protected test route (not in production code)
  const adminRouter = Router()
  adminRouter.get('/admin-only', populateUser, requireAdmin, (_req, res) => {
    res.json({ ok: true })
  })

  // Insert the test route before the notFoundHandler so it is reachable.
  const stack = backend.app._router.stack || []
  const nfIdx = stack.findIndex((layer) => layer.handle === notFoundHandler)
  if (nfIdx >= 0) {
    stack.splice(nfIdx, 2) // remove notFoundHandler + errorHandler
    backend.app.use('/api/test', adminRouter)
    backend.app.use(notFoundHandler)
    backend.app.use(errorHandler)
  } else {
    backend.app.use('/api/test', adminRouter)
  }

  return { client, db, backend, clientHttp }
}

test('unauthenticated users receive 403 on admin route', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const res = await clientHttp.request('/api/test/admin-only')
  assert.equal(res.status, 403)
  await backend.close()
  await client.close()
})

test('authenticated customers receive 403 on admin route', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token'); let token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  await verifyTestEmail(backend, clientHttp, id.email)
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password }) })
  const res = await clientHttp.request('/api/test/admin-only')
  assert.equal(res.status, 403)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('authenticated administrators are allowed access', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token'); let token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  await verifyTestEmail(backend, clientHttp, id.email)
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password }) })

  // Promote to admin directly in the database, then re-login to get an admin JWT
  await db.collection('users').updateOne({ email: id.email }, { $set: { role: 'admin' } })
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password }) })

  const res = await clientHttp.request('/api/test/admin-only')
  assert.equal(res.status, 200)

  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})
