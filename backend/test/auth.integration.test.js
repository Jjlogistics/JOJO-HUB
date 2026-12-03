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

test('registration success', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  const csrfRes = await clientHttp.request('/api/csrf-token')
  const token = csrfRes.body.csrfToken
  const res = await clientHttp.request('/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-token': token },
    body: JSON.stringify({ email: id.email, password: id.password, name: id.name }),
  })
  assert.equal(res.status, 201)
  assert.ok(res.body.user)
  assert.ok(!res.body.user.passwordHash)
  assert.equal(res.body.verificationRequired, true)
  assert.equal(clientHttp.jar.get('accessToken'), undefined)
  const unverifiedLogin = await clientHttp.request('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-token': token },
    body: JSON.stringify({ email: id.email, password: id.password }),
  })
  assert.equal(unverifiedLogin.status, 403)
  assert.equal(unverifiedLogin.body.error.code, 'EMAIL_NOT_VERIFIED')
  await verifyTestEmail(backend, clientHttp, id.email)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('duplicate email rejection', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token'); let token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  const res = await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  assert.equal(res.status, 409)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('login success and me', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  let csrfRes = await clientHttp.request('/api/csrf-token'); let token = csrfRes.body.csrfToken
  await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  await verifyTestEmail(backend, clientHttp, id.email)
  csrfRes = await clientHttp.request('/api/csrf-token'); token = csrfRes.body.csrfToken
  const loginRes = await clientHttp.request('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', 'x-csrf-token': token }, body: JSON.stringify({ email: id.email, password: id.password }) })
  assert.equal(loginRes.status, 200)
  assert.ok(loginRes.body.accessToken)
  const meRes = await clientHttp.request('/api/auth/me')
  assert.equal(meRes.status, 200)
  assert.equal(meRes.body.user.email, id.email)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('me without auth', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const res = await clientHttp.request('/api/auth/me')
  assert.equal(res.status, 401)
  await backend.close()
  await cleanupTestUsers(db, [])
  await client.close()
})

test('csrf missing header', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  const res = await clientHttp.request('/api/auth/register', { method: 'POST', headers: { 'content-type': 'application/json' }, browserMetadata: false, body: JSON.stringify({ email: id.email, password: id.password, name: id.name }) })
  assert.equal(res.status, 403)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('logout clears', async () => {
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
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})
