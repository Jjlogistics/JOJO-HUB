import { test, expect } from '@playwright/test'

const BACKEND_URL = 'http://localhost:5000'
const TEST_PASSWORD = 'TestPass123!A'
const uniqueEmail = () => `csrf-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
const createdEmails: string[] = []

test.afterEach(async () => {
  if (createdEmails.length > 0) {
    const { connectTestDb, cleanupTestUsers } = await import('../../backend/test/authHarness.js')
    const { client, db } = await connectTestDb()
    try {
      await cleanupTestUsers(db, createdEmails)
    } finally {
      await client.close()
    }
  }
  createdEmails.length = 0
})

test('CSRF: profile update without token is rejected', async ({ request }) => {
  const email = uniqueEmail()
  createdEmails.push(email)

  // Register and login via Express backend API
  const regRes = await request.post(`${BACKEND_URL}/api/auth/register`, {
    data: { email, password: TEST_PASSWORD, name: 'CSRF Test' },
    headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/signup' },
  })
  expect(regRes.ok()).toBe(true)

  const loginRes = await request.post(`${BACKEND_URL}/api/auth/login`, {
    data: { email, password: TEST_PASSWORD },
    headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/login' },
  })
  expect(loginRes.ok()).toBe(true)

  // PATCH /api/auth/me without X-CSRF-Token header → rejected
  const res = await request.patch(`${BACKEND_URL}/api/auth/me`, {
    data: { name: 'Hacked Name' },
    headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/account' },
  })
  expect(res.status()).toBe(403)
})

test('CSRF: profile update with valid token is accepted', async ({ request }) => {
  const email = uniqueEmail()
  createdEmails.push(email)
  const originalName = 'CSRF Test'
  const updatedName = 'Updated Name'

  // Register and login via Express backend API
  await request.post(`${BACKEND_URL}/api/auth/register`, {
    data: { email, password: TEST_PASSWORD, name: originalName },
    headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/signup' },
  })
  await request.post(`${BACKEND_URL}/api/auth/login`, {
    data: { email, password: TEST_PASSWORD },
    headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/login' },
  })

  // Fetch CSRF token (sets csrfToken cookie)
  const csrfRes = await request.get(`${BACKEND_URL}/api/csrf-token`)
  expect(csrfRes.ok()).toBe(true)
  const csrfData = await csrfRes.json()
  const csrfToken = csrfData.csrfToken

  // PATCH /api/auth/me with valid X-CSRF-Token → accepted
  const res = await request.patch(`${BACKEND_URL}/api/auth/me`, {
    data: { name: updatedName },
    headers: {
      'X-CSRF-Token': csrfToken,
      Origin: 'http://localhost:5173',
      Referer: 'http://localhost:5173/account',
    },
  })
  expect(res.ok()).toBe(true)

  // Restore original name
  await request.patch(`${BACKEND_URL}/api/auth/me`, {
    data: { name: originalName },
    headers: {
      'X-CSRF-Token': csrfToken,
      Origin: 'http://localhost:5173',
      Referer: 'http://localhost:5173/account',
    },
  })
})
