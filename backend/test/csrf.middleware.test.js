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

const VALID_ORIGIN = 'http://localhost:5173'
const INVALID_ORIGIN = 'http://evil.com'
const emails = []

async function setup() {
  const { client, db } = await connectTestDb()
  const backend = await startBackend({ port: 0 })
  const clientHttp = createClient(backend.baseUrl)
  clientHttp.backend = backend
  return { client, db, backend, clientHttp }
}

async function register(clientHttp, id, origin) {
  const headers = { 'content-type': 'application/json' }
  if (origin) headers.origin = origin
  return await clientHttp.request('/api/auth/register', {
    method: 'POST', headers,
    browserMetadata: origin ? undefined : false,
    body: JSON.stringify({ email: id.email, password: id.password, name: id.name }),
  })
}

async function login(clientHttp, id, origin) {
  await verifyTestEmail(clientHttp.backend, clientHttp, id.email)
  const headers = { 'content-type': 'application/json' }
  if (origin) headers.origin = origin
  return await clientHttp.request('/api/auth/login', {
    method: 'POST', headers,
    browserMetadata: origin ? undefined : false,
    body: JSON.stringify({ email: id.email, password: id.password }),
  })
}

async function getCsrfToken(clientHttp) {
  const res = await clientHttp.request('/api/csrf-token')
  assert.equal(res.status, 200)
  return res.body.csrfToken
}

test('CSRF: valid Origin on registration is allowed', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  const res = await register(clientHttp, id, VALID_ORIGIN)
  assert.equal(res.status, 201)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: invalid Origin on registration is rejected', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  const res = await register(clientHttp, id, INVALID_ORIGIN)
  assert.equal(res.status, 403)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: valid Origin on login is allowed', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  await register(clientHttp, id, VALID_ORIGIN)
  const res = await login(clientHttp, id, VALID_ORIGIN)
  assert.equal(res.status, 200)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: invalid Origin on login is rejected', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  await register(clientHttp, id, VALID_ORIGIN)
  const res = await login(clientHttp, id, INVALID_ORIGIN)
  assert.equal(res.status, 403)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: missing Origin and Referer is rejected', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  const res = await register(clientHttp, id)
  assert.equal(res.status, 403)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: cross-origin logout without valid Origin is rejected', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  await register(clientHttp, id, VALID_ORIGIN)
  await login(clientHttp, id, VALID_ORIGIN)
  const res = await clientHttp.request('/api/auth/logout', {
    method: 'POST', headers: { origin: INVALID_ORIGIN },
  })
  assert.equal(res.status, 403)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: logout with valid Origin and valid CSRF token is allowed', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  await register(clientHttp, id, VALID_ORIGIN)
  await login(clientHttp, id, VALID_ORIGIN)
  const csrfToken = await getCsrfToken(clientHttp)
  const res = await clientHttp.request('/api/auth/logout', {
    method: 'POST',
    headers: { origin: VALID_ORIGIN, 'x-csrf-token': csrfToken },
  })
  assert.equal(res.status, 200)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: logout with valid Origin but missing CSRF token is rejected', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  await register(clientHttp, id, VALID_ORIGIN)
  await login(clientHttp, id, VALID_ORIGIN)
  const res = await clientHttp.request('/api/auth/logout', {
    method: 'POST', headers: { origin: VALID_ORIGIN },
    csrfToken: false,
  })
  assert.equal(res.status, 403)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: refresh endpoint requires valid CSRF token', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  await register(clientHttp, id, VALID_ORIGIN)
  await login(clientHttp, id, VALID_ORIGIN)
  const csrfToken = await getCsrfToken(clientHttp)
  // Invalid Origin → 403 even with CSRF token
  const resInvalid = await clientHttp.request('/api/auth/refresh', {
    method: 'POST', headers: { origin: INVALID_ORIGIN, 'x-csrf-token': csrfToken },
  })
  assert.equal(resInvalid.status, 403)
  // Valid Origin but missing CSRF token → 403
  const resMissingToken = await clientHttp.request('/api/auth/refresh', {
    method: 'POST', headers: { origin: VALID_ORIGIN },
    csrfToken: false,
  })
  assert.equal(resMissingToken.status, 403)
  // Valid Origin + valid CSRF token → 200
  const resValid = await clientHttp.request('/api/auth/refresh', {
    method: 'POST', headers: { origin: VALID_ORIGIN, 'x-csrf-token': csrfToken },
  })
  assert.equal(resValid.status, 200)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: missing CSRF token on protected PATCH /api/auth/me is rejected', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  await register(clientHttp, id, VALID_ORIGIN)
  await login(clientHttp, id, VALID_ORIGIN)
  const res = await clientHttp.request('/api/auth/me', {
    method: 'PATCH',
    headers: { origin: VALID_ORIGIN, 'content-type': 'application/json' },
    csrfToken: false,
    body: JSON.stringify({ name: 'Hacked' }),
  })
  assert.equal(res.status, 403)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: invalid CSRF token on protected PATCH /api/auth/me is rejected', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  await register(clientHttp, id, VALID_ORIGIN)
  await login(clientHttp, id, VALID_ORIGIN)
  const res = await clientHttp.request('/api/auth/me', {
    method: 'PATCH',
    headers: { origin: VALID_ORIGIN, 'content-type': 'application/json', 'x-csrf-token': 'badtoken' },
    body: JSON.stringify({ name: 'Hacked' }),
  })
  assert.equal(res.status, 403)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: valid CSRF token on protected PATCH /api/auth/me is allowed', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  await register(clientHttp, id, VALID_ORIGIN)
  await login(clientHttp, id, VALID_ORIGIN)
  const csrfToken = await getCsrfToken(clientHttp)
  const res = await clientHttp.request('/api/auth/me', {
    method: 'PATCH',
    headers: { origin: VALID_ORIGIN, 'content-type': 'application/json', 'x-csrf-token': csrfToken },
    body: JSON.stringify({ name: 'Updated Name' }),
  })
  assert.equal(res.status, 200)
  const restoreToken = await getCsrfToken(clientHttp)
  const resRestore = await clientHttp.request('/api/auth/me', {
    method: 'PATCH',
    headers: { origin: VALID_ORIGIN, 'content-type': 'application/json', 'x-csrf-token': restoreToken },
    body: JSON.stringify({ name: id.name }),
  })
  assert.equal(resRestore.status, 200)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})

test('CSRF: missing CSRF token on protected POST /api/auth/change-password is rejected', async () => {
  const { client, db, backend, clientHttp } = await setup()
  const id = generateIdentity()
  emails.push(id.email)
  await register(clientHttp, id, VALID_ORIGIN)
  await login(clientHttp, id, VALID_ORIGIN)
  const res = await clientHttp.request('/api/auth/change-password', {
    method: 'POST',
    headers: { origin: VALID_ORIGIN, 'content-type': 'application/json' },
    csrfToken: false,
    body: JSON.stringify({ currentPassword: id.password, newPassword: 'NewPass123!A' }),
  })
  assert.equal(res.status, 403)
  await backend.close()
  await cleanupTestUsers(db, emails.splice(0))
  await client.close()
})
