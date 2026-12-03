import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  connectTestDb,
  cleanupTestUsers,
  generateIdentity,
  startBackend,
  createClient,
  verifyTestEmail,
} from './authHarness.js'

const emails = []

async function setup() {
  const { client, db } = await connectTestDb()
  const backend = await startBackend({ port: 0 })
  const clientHttp = createClient(backend.baseUrl)
  return { client, db, backend, clientHttp }
}

test('access token is rejected by the refresh endpoint', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token')
  await clientHttp.request('/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-token': csrfRes.body.csrfToken },
    body: JSON.stringify({ email: id.email, password: id.password, name: id.name }),
  })
  await verifyTestEmail(backend, clientHttp, id.email)
  csrfRes = await clientHttp.request('/api/csrf-token')
  const loginRes = await clientHttp.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-token': csrfRes.body.csrfToken },
    body: JSON.stringify({ email: id.email, password: id.password }),
  })
  assert.equal(loginRes.status, 200)
  clientHttp.jar.remove('refreshToken')
  clientHttp.jar.setCookie(`refreshToken=${loginRes.body.accessToken}`)
  const refreshCsrf = await clientHttp.request('/api/csrf-token')
  const refreshRes = await clientHttp.request('/api/auth/refresh', {
    method: 'POST',
    headers: { 'x-csrf-token': refreshCsrf.body.csrfToken },
  })
  assert.equal(refreshRes.status, 401)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('refresh token rotation', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token'); let token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  await verifyTestEmail(backend, clientHttp, id.email)
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password }) })
  const refreshToken1 = clientHttp.jar.get('refreshToken')
  assert.ok(refreshToken1)
  const csrfR = await clientHttp.request('/api/csrf-token')
  const res = await clientHttp.request('/api/auth/refresh', { method: 'POST', headers: { 'x-csrf-token': csrfR.body.csrfToken } })
  assert.equal(res.status, 200)
  assert.ok(res.body.accessToken)
  const refreshToken2 = clientHttp.jar.get('refreshToken')
  assert.ok(refreshToken2)
  assert.notEqual(refreshToken1, refreshToken2)
  clientHttp.jar.remove('refreshToken')
  clientHttp.jar.setCookie('refreshToken=' + refreshToken1)
  const csrfR2 = await clientHttp.request('/api/csrf-token')
  const resOld = await clientHttp.request('/api/auth/refresh', { method: 'POST', headers: { 'x-csrf-token': csrfR2.body.csrfToken } })
  assert.equal(resOld.status, 401)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('refresh token reuse detection', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token'); let token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  await verifyTestEmail(backend, clientHttp, id.email)
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password }) })
  const oldRefresh = clientHttp.jar.get('refreshToken')
  const csrfR = await clientHttp.request('/api/csrf-token')
  const res1 = await clientHttp.request('/api/auth/refresh', { method: 'POST', headers: { 'x-csrf-token': csrfR.body.csrfToken } })
  assert.equal(res1.status, 200)
  clientHttp.jar.remove('refreshToken')
  clientHttp.jar.setCookie('refreshToken=' + oldRefresh)
  const csrfR2 = await clientHttp.request('/api/csrf-token')
  const res2 = await clientHttp.request('/api/auth/refresh', { method: 'POST', headers: { 'x-csrf-token': csrfR2.body.csrfToken } })
  assert.equal(res2.status, 401)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('logout invalidation', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token'); let token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  await verifyTestEmail(backend, clientHttp, id.email)
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password }) })
  const logoutToken = (await clientHttp.request('/api/csrf-token')).body.csrfToken
  const logoutRes = await clientHttp.request('/api/auth/logout', { method: 'POST', headers: { 'x-csrf-token': logoutToken } })
  assert.equal(logoutRes.status, 200)
  const csrfR = await clientHttp.request('/api/csrf-token')
  const res = await clientHttp.request('/api/auth/refresh', { method: 'POST', headers: { 'x-csrf-token': csrfR.body.csrfToken } })
  assert.equal(res.status, 401)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('password change', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token'); let token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  await verifyTestEmail(backend, clientHttp, id.email)
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password }) })
  const csrfP = await clientHttp.request('/api/csrf-token')
  const bad = await clientHttp.request('/api/auth/change-password', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': csrfP.body.csrfToken }, body: JSON.stringify({ currentPassword: 'wrong', newPassword: 'NewPass123!A' }) })
  assert.equal(bad.status, 400)
  const csrfP2 = await clientHttp.request('/api/csrf-token')
  const ok = await clientHttp.request('/api/auth/change-password', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': csrfP2.body.csrfToken }, body: JSON.stringify({ currentPassword: id.password, newPassword: 'NewPass123!A' }) })
  assert.equal(ok.status, 200)
  const csrfL1 = await clientHttp.request('/api/csrf-token')
  const oldLogin = await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': csrfL1.body.csrfToken }, body: JSON.stringify({ email: id.email, password: id.password }) })
  assert.equal(oldLogin.status, 401)
  const csrfL2 = await clientHttp.request('/api/csrf-token')
  const newLogin = await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': csrfL2.body.csrfToken }, body: JSON.stringify({ email: id.email, password: 'NewPass123!A' }) })
  assert.equal(newLogin.status, 200)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('rate limiting', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token'); let token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  await verifyTestEmail(backend, clientHttp, id.email)
  for (let i = 0; i < 21; i++) {
    csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
    await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: 'badpass' }) })
  }
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  const res = await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: 'badpass' }) })
  assert.equal(res.status, 429)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('protected route authorization', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const res = await clientHttp.request('/api/auth/me')
  assert.equal(res.status, 401)
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token'); let token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  await verifyTestEmail(backend, clientHttp, id.email)
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password }) })
  const me = await clientHttp.request('/api/auth/me')
  assert.equal(me.status, 200)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('csrf validation', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  // Register is CSRF-token-exempt but requires valid Origin/Referer.
  // Missing both headers → 403.
  const resMissingOrigin = await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, browserMetadata: false, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  assert.equal(resMissingOrigin.status, 403)
  // Valid Origin, no CSRF token → 201 (register is CSRF-token-exempt)
  const resNoToken = await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' }, body: JSON.stringify({ email: id.email + '2', password: id.password, name: id.name }) })
  assert.equal(resNoToken.status, 201)
  const csrfRes = await clientHttp.request('/api/csrf-token')
  const token = csrfRes.body.csrfToken
  // Valid Origin + valid CSRF token → 201
  const resValid = await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token, origin: 'http://localhost:5173' }, body: JSON.stringify({ email: id.email + '3', password: id.password, name: id.name }) })
  assert.equal(resValid.status, 201)
  await cleanupTestUsers(db, [id.email, id.email+'2', id.email+'3'])
  await backend.close()
  await client.close()
})
