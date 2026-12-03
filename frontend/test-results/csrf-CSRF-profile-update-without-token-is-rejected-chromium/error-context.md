# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: csrf.spec.ts >> CSRF: profile update without token is rejected
- Location: e2e\csrf.spec.ts:21:1

# Error details

```
TimeoutError: apiRequestContext.post: Timeout 10000ms exceeded.
Call log:
  - → POST http://localhost:5000/api/auth/register
    - user-agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8078.4 Safari/537.36
    - accept: */*
    - accept-encoding: gzip,deflate,br
    - Origin: http://localhost:5173
    - Referer: http://localhost:5173/signup
    - content-type: application/json
    - content-length: 99

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test'
  2  | 
  3  | const BACKEND_URL = 'http://localhost:5000'
  4  | const TEST_PASSWORD = 'TestPass123!A'
  5  | const uniqueEmail = () => `csrf-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`
  6  | const createdEmails: string[] = []
  7  | 
  8  | test.afterEach(async () => {
  9  |   if (createdEmails.length > 0) {
  10 |     const { connectTestDb, cleanupTestUsers } = await import('../../backend/test/authHarness.js')
  11 |     const { client, db } = await connectTestDb()
  12 |     try {
  13 |       await cleanupTestUsers(db, createdEmails)
  14 |     } finally {
  15 |       await client.close()
  16 |     }
  17 |   }
  18 |   createdEmails.length = 0
  19 | })
  20 | 
  21 | test('CSRF: profile update without token is rejected', async ({ request }) => {
  22 |   const email = uniqueEmail()
  23 |   createdEmails.push(email)
  24 | 
  25 |   // Register and login via Express backend API
> 26 |   const regRes = await request.post(`${BACKEND_URL}/api/auth/register`, {
     |                                ^ TimeoutError: apiRequestContext.post: Timeout 10000ms exceeded.
  27 |     data: { email, password: TEST_PASSWORD, name: 'CSRF Test' },
  28 |     headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/signup' },
  29 |   })
  30 |   expect(regRes.ok()).toBe(true)
  31 | 
  32 |   const loginRes = await request.post(`${BACKEND_URL}/api/auth/login`, {
  33 |     data: { email, password: TEST_PASSWORD },
  34 |     headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/login' },
  35 |   })
  36 |   expect(loginRes.ok()).toBe(true)
  37 | 
  38 |   // PATCH /api/auth/me without X-CSRF-Token header → rejected
  39 |   const res = await request.patch(`${BACKEND_URL}/api/auth/me`, {
  40 |     data: { name: 'Hacked Name' },
  41 |     headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/account' },
  42 |   })
  43 |   expect(res.status()).toBe(403)
  44 | })
  45 | 
  46 | test('CSRF: profile update with valid token is accepted', async ({ request }) => {
  47 |   const email = uniqueEmail()
  48 |   createdEmails.push(email)
  49 |   const originalName = 'CSRF Test'
  50 |   const updatedName = 'Updated Name'
  51 | 
  52 |   // Register and login via Express backend API
  53 |   await request.post(`${BACKEND_URL}/api/auth/register`, {
  54 |     data: { email, password: TEST_PASSWORD, name: originalName },
  55 |     headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/signup' },
  56 |   })
  57 |   await request.post(`${BACKEND_URL}/api/auth/login`, {
  58 |     data: { email, password: TEST_PASSWORD },
  59 |     headers: { Origin: 'http://localhost:5173', Referer: 'http://localhost:5173/login' },
  60 |   })
  61 | 
  62 |   // Fetch CSRF token (sets csrfToken cookie)
  63 |   const csrfRes = await request.get(`${BACKEND_URL}/api/csrf-token`)
  64 |   expect(csrfRes.ok()).toBe(true)
  65 |   const csrfData = await csrfRes.json()
  66 |   const csrfToken = csrfData.csrfToken
  67 | 
  68 |   // PATCH /api/auth/me with valid X-CSRF-Token → accepted
  69 |   const res = await request.patch(`${BACKEND_URL}/api/auth/me`, {
  70 |     data: { name: updatedName },
  71 |     headers: {
  72 |       'X-CSRF-Token': csrfToken,
  73 |       Origin: 'http://localhost:5173',
  74 |       Referer: 'http://localhost:5173/account',
  75 |     },
  76 |   })
  77 |   expect(res.ok()).toBe(true)
  78 | 
  79 |   // Restore original name
  80 |   await request.patch(`${BACKEND_URL}/api/auth/me`, {
  81 |     data: { name: originalName },
  82 |     headers: {
  83 |       'X-CSRF-Token': csrfToken,
  84 |       Origin: 'http://localhost:5173',
  85 |       Referer: 'http://localhost:5173/account',
  86 |     },
  87 |   })
  88 | })
  89 | 
```