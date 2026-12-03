import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import {
  cleanupTestUsers,
  connectTestDb,
  createClient,
  generateIdentity,
  startBackend,
  verifyTestEmail,
} from '../authHarness.js'

const createdEmails = []
const TEST_PASSWORD = 'TestPass123!A'
let testDbClient
let testDb

async function setup() {
  if (!testDbClient) {
    const connection = await connectTestDb()
    testDbClient = connection.client
    testDb = connection.db
  }
  const backend = await startBackend({ port: 0 })
  const client = createClient(backend.baseUrl)
  return { backend, client }
}

after(async () => {
  if (testDb && createdEmails.length > 0) {
    await cleanupTestUsers(testDb, createdEmails)
  }
  await testDbClient?.close()
})

test('Express HTTP: health endpoint reports a live test database connection', async () => {
  const { backend, client } = await setup()
  try {
    const response = await client.request('/api/health')
    assert.equal(response.status, 200)
    assert.equal(response.body.status, 'ok')
  } finally {
    await backend.close()
  }
})

test('Express HTTP: registration and login issue cookies and protected profile access', async () => {
  const { backend, client } = await setup()
  const identity = generateIdentity('express-http')
  createdEmails.push(identity.email)
  try {
    const registration = await client.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: identity.email, password: TEST_PASSWORD, name: identity.name }),
    })
    assert.equal(registration.status, 201, `registration failed: ${JSON.stringify(registration.body)}`)
    assert.equal(registration.body.user.email, identity.email)
    await verifyTestEmail(backend, client, identity.email)

    const login = await client.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: identity.email, password: TEST_PASSWORD }),
    })
    assert.equal(login.status, 200)
    assert.ok(client.jar.get('accessToken'))
    assert.ok(client.jar.get('refreshToken'))

    await client.request('/api/csrf-token')
    const profile = await client.request('/api/auth/me')
    assert.equal(profile.status, 200)
    assert.equal(profile.body.user.email, identity.email)

    const missingCsrf = await client.request('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'Should Be Rejected' }),
      csrfToken: false,
      headers: { origin: 'http://localhost:5173', referer: 'http://localhost:5173/' },
    })
    assert.equal(missingCsrf.status, 403)
    assert.match(String(missingCsrf.body.error), /CSRF/i)
  } finally {
    await backend.close()
  }
})

test('Express HTTP: missing Origin and invalid CSRF token are rejected', async () => {
  const { backend, client } = await setup()
  const identity = generateIdentity('express-http-negative')
  createdEmails.push(identity.email)
  try {
    const registration = await client.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: identity.email, password: TEST_PASSWORD, name: identity.name }),
      browserMetadata: false,
    })
    assert.equal(registration.status, 403)
    assert.match(String(registration.body.error), /Origin or Referer/i)

    const validRegistration = await client.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email: identity.email, password: TEST_PASSWORD, name: identity.name }),
    })
    assert.equal(validRegistration.status, 201, `registration failed: ${JSON.stringify(validRegistration.body)}`)
    await verifyTestEmail(backend, client, identity.email)

    const login = await client.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: identity.email, password: TEST_PASSWORD }),
    })
    assert.equal(login.status, 200)
    await client.request('/api/csrf-token')

    const invalidCsrf = await client.request('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ name: 'Invalid Token' }),
      headers: { 'X-CSRF-Token': 'definitely-invalid-token' },
    })
    assert.equal(invalidCsrf.status, 403)
    assert.match(String(invalidCsrf.body.error), /CSRF/i)
  } finally {
    await backend.close()
  }
})
